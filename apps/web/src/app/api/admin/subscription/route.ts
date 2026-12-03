
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { getExternalOrigin } from "@/lib/request-origin";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError } from "@/lib/api-utils";
import {
  getLicenseStatus,
  getPlanMeta,
  getTenantLicenseStatus,
  normalizePlanId,
  SAAS_CATALOG_PLANS,
} from "@/lib/saas-license";
import {
  calculateInclusiveGst,
  createRazorpayOrder,
  createRazorpayPaymentLink,
  createRazorpaySubscription,
} from "@/lib/razorpay";

export const dynamic = "force-dynamic";

function computePlanCharge(planId: string, billingCycle: "monthly" | "annual") {
  const meta = getPlanMeta(planId);
  const amountInr = billingCycle === "annual" ? meta.amountInr * 10 : meta.amountInr;
  const gst = calculateInclusiveGst(amountInr);
  return {
    meta,
    amountInr,
    amountPaise: amountInr * 100,
    gstAmount: gst.gstAmount,
    billingPeriod: billingCycle === "annual" ? "Annual (365 Days · 2 Months Free)" : "Monthly (30 Days)",
  };
}

/**
 * GET /api/admin/subscription
 * Returns the authenticated tenant's native PostgreSQL subscription state,
 * verified GST invoices, custom domain verification status, and SaaS tiers.
 */
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"], { allowSuspendedTenant: true });
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);

  try {
    const tenantId = (session.user as any)?.tenantId as string | null | undefined;
    const headerSlug = req.headers.get("x-tenant-slug");

    let tenant: {
      id: string;
      slug: string;
      name: string;
      customDomain: string | null;
      customDomainVerified: boolean;
      planId: string;
    } | null = null;

    if (tenantId) {
      tenant = await prisma.tenant
        .findUnique({
          where: { id: tenantId },
          select: {
            id: true,
            slug: true,
            name: true,
            customDomain: true,
            customDomainVerified: true,
            planId: true,
          },
        })
        .catch(() => null);
    } else if (headerSlug) {
      tenant = await prisma.tenant
        .findUnique({
          where: { slug: headerSlug },
          select: {
            id: true,
            slug: true,
            name: true,
            customDomain: true,
            customDomainVerified: true,
            planId: true,
          },
        })
        .catch(() => null);
    }

    const license = tenant
      ? (await getTenantLicenseStatus(tenant.id, "id")) || (await getLicenseStatus())
      : await getLicenseStatus();

    const invoices = tenant
      ? await prisma.invoice
          .findMany({
            where: { tenantId: tenant.id },
            orderBy: { createdAt: "desc" },
            take: 25,
          })
          .catch(() => [])
      : [];

    const maskedKey = tenant ? `NL-${tenant.slug.toUpperCase()}` : "NL-PLATFORM-ADMIN";
    const razorpayConfigured = Boolean(
      process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim(),
    );

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      license: {
        ...license,
        maskedKey,
        amountFormatted: `₹${Math.round((license.amount || 49900) / 100).toLocaleString("en-IN")}`,
        tenantSlug: tenant?.slug || null,
        tenantName: tenant?.name || null,
        customDomain: tenant?.customDomain || null,
        customDomainVerified: Boolean(tenant?.customDomainVerified),
      },
      invoices: invoices.map((inv) => ({
        ...inv,
        createdAt: inv.createdAt.toISOString(),
      })),
      availablePlans: SAAS_CATALOG_PLANS,
      razorpayConfigured,
    })), req, psProtection);
  } catch (err: any) {
    return screenPatchstackResponse((NextResponse.json({ success: false, error: err?.message }, { status: 500 })), req, psProtection);
  }
}

/**
 * POST /api/admin/subscription
 * Creates a Razorpay Order (for in-page checkout + instant signature verification)
 * or a Razorpay Payment Link, linked to the tenant's PostgreSQL Invoice ledger.
 */
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"], { allowSuspendedTenant: true });
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);

  try {
    const body = await req.json().catch(() => ({}));
    const tenantId = (session.user as any)?.tenantId as string | null | undefined;
    if (!tenantId) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: "Platform administrators manage tenant billing from /superadmin." },
        { status: 400 },
      )), req, psProtection);
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        slug: true,
        name: true,
        planId: true,
        ownerName: true,
        ownerEmail: true,
        ownerPhone: true,
      },
    });

    if (!tenant) {
      return screenPatchstackResponse((NextResponse.json({ success: false, error: "Tenant account not found." }, { status: 404 })), req, psProtection);
    }

    const targetPlanId = normalizePlanId(typeof body.planId === "string" ? body.planId : tenant.planId);
    const billingCycle: "monthly" | "annual" = body.billingCycle === "annual" ? "annual" : "monthly";
    const preferredMode: "checkout" | "link" | "autopay" =
      body.mode === "autopay" || body.autopay === true
        ? "autopay"
        : body.mode === "link"
          ? "link"
          : "checkout";

    const charge = computePlanCharge(targetPlanId, billingCycle);
    const cycleTag = billingCycle === "annual" ? "yr" : "mo";
    const origin = getExternalOrigin(req);
    const invoiceNumber = `NL-INV-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 90)}`;

    if (preferredMode === "autopay") {
      const sub = await createRazorpaySubscription({
        planId: targetPlanId,
        planName: charge.meta.name,
        amountInRupees: charge.amountInr,
        billingCycle,
        trialDays: typeof body.trialDays === "number" ? body.trialDays : 14,
        notes: {
          tenantId: tenant.id,
          tenantSlug: tenant.slug,
          planId: targetPlanId,
          billingCycle,
        },
      });
      if (!sub.success || !sub.subscriptionId) {
        return screenPatchstackResponse((NextResponse.json({ success: false, error: sub.error || "AutoPay setup failed." }, { status: 400 })), req, psProtection);
      }
      return screenPatchstackResponse((NextResponse.json({
        success: true,
        mode: "autopay",
        keyId: sub.keyId,
        subscriptionId: sub.subscriptionId,
        shortUrl: sub.shortUrl,
        planId: targetPlanId,
        planName: charge.meta.name,
        billingCycle,
        trialDays: typeof body.trialDays === "number" ? body.trialDays : 14,
      })), req, psProtection);
    }

    if (preferredMode === "checkout") {
      const order = await createRazorpayOrder({
        amountInRupees: charge.amountInr,
        receipt: `${tenant.slug}_${targetPlanId}_${Date.now()}`.slice(0, 40),
        notes: {
          tenantId: tenant.id,
          tenantSlug: tenant.slug,
          planId: targetPlanId,
          billingCycle,
        },
      });

      if (order.success && order.orderId) {
        const pendingInvoice = await prisma.invoice.create({
          data: {
            invoiceNumber,
            tenantId: tenant.id,
            amount: charge.amountInr,
            gstAmount: charge.gstAmount,
            currency: "INR",
            status: "PENDING",
            planName: charge.meta.name,
            billingPeriod: charge.billingPeriod,
            paymentMethod: "RAZORPAY_CHECKOUT",
            razorpayOrderId: order.orderId,
          },
        });

        return screenPatchstackResponse((NextResponse.json({
          success: true,
          mode: "checkout",
          keyId: order.keyId,
          orderId: order.orderId,
          amountPaise: order.amountPaise,
          amountInr: charge.amountInr,
          currency: order.currency || "INR",
          planId: targetPlanId,
          planName: charge.meta.name,
          billingCycle,
          invoiceId: pendingInvoice.id,
          customer: {
            name: tenant.ownerName || tenant.name,
            email: tenant.ownerEmail || (session.user as any)?.email || "",
            contact: tenant.ownerPhone || "",
          },
        })), req, psProtection);
      }
    }

    const link = await createRazorpayPaymentLink({
      amountInRupees: charge.amountInr,
      description: `${charge.meta.name} (${charge.billingPeriod}) - ${tenant.name}`,
      customerName: tenant.ownerName || tenant.name,
      customerEmail: tenant.ownerEmail || (session.user as any)?.email || `billing@${tenant.slug}.newslinks.in`,
      customerPhone: tenant.ownerPhone || undefined,
      referenceId: `${tenant.slug}_${targetPlanId}_${cycleTag}_${Date.now()}`,
      callbackUrl: `${origin}/${tenant.slug}/admin/subscription?verify_plan=${targetPlanId}&cycle=${billingCycle}`,
    });

    if (!link.success || !link.shortUrl) {
      return screenPatchstackResponse((NextResponse.json(
        {
          success: false,
          error:
            link.error ||
            "Razorpay payment gateway is not yet configured. Contact NewsLinks support or renew via Super Admin billing.",
        },
        { status: 400 },
      )), req, psProtection);
    }

    await prisma.invoice.create({
      data: {
        invoiceNumber,
        tenantId: tenant.id,
        amount: charge.amountInr,
        gstAmount: charge.gstAmount,
        currency: "INR",
        status: "PENDING",
        planName: charge.meta.name,
        billingPeriod: charge.billingPeriod,
        paymentMethod: "RAZORPAY_LINK",
        razorpayOrderId: link.paymentLinkId || null,
      },
    });

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      mode: "link",
      paymentUrl: link.shortUrl,
      paymentLinkId: link.paymentLinkId,
      amountInr: charge.amountInr,
      planId: targetPlanId,
      planName: charge.meta.name,
      billingCycle,
    })), req, psProtection);
  } catch (err: any) {
    return screenPatchstackResponse((NextResponse.json({ success: false, error: err?.message }, { status: 500 })), req, psProtection);
  }
}
