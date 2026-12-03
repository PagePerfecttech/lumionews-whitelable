
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError } from "@/lib/api-utils";
import {
  getDefaultFeaturesForPlan,
  getPlanMeta,
  getTenantLicenseStatus,
  normalizePlanId,
} from "@/lib/saas-license";
import {
  calculateInclusiveGst,
  fetchRazorpayPaymentLinkStatus,
  verifyRazorpayPaymentLinkSignature,
  verifyRazorpayPaymentSignature,
} from "@/lib/razorpay";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/subscription/verify
 * Authoritatively verifies Razorpay Standard Checkout or Payment Link callbacks,
 * activates/upgrades the tenant subscription in PostgreSQL, and issues a PAID GST invoice.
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
    const tenantId = (session.user as any)?.tenantId as string | null | undefined;
    if (!tenantId) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: "Tenant context missing on session." },
        { status: 400 },
      )), req, psProtection);
    }

    const secret = process.env.RAZORPAY_KEY_SECRET?.trim() || "";
    if (!secret) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: "Razorpay key secret is not configured on the server." },
        { status: 500 },
      )), req, psProtection);
    }

    const body = await req.json().catch(() => ({}));
    const orderId = String(body.razorpay_order_id || "").trim();
    const paymentId = String(body.razorpay_payment_id || "").trim();
    const paymentLinkId = String(body.razorpay_payment_link_id || "").trim();
    const linkRef = String(body.razorpay_payment_link_reference_id || "").trim();
    const linkStatus = String(body.razorpay_payment_link_status || "").trim();
    const signature = String(body.razorpay_signature || "").trim();

    let verified = false;
    let resolvedPaymentId = paymentId;
    let resolvedOrderOrLinkId = orderId || paymentLinkId;
    let parsedRef = linkRef;
    let verifiedAmountInr: number | undefined;

    if (orderId && paymentId && signature) {
      verified = verifyRazorpayPaymentSignature({
        orderId,
        paymentId,
        signature,
        secret,
      });
    } else if (paymentLinkId) {
      if (signature && paymentId && linkStatus) {
        verified = verifyRazorpayPaymentLinkSignature({
          paymentLinkId,
          referenceId: linkRef,
          status: linkStatus,
          paymentId,
          signature,
          secret,
        });
      }
      // Always confirm or fall back to live Razorpay Payment Link API verification
      const apiCheck = await fetchRazorpayPaymentLinkStatus(paymentLinkId);
      if (apiCheck.success && apiCheck.status === "paid") {
        verified = true;
        resolvedPaymentId = apiCheck.paymentId || resolvedPaymentId || paymentLinkId;
        parsedRef = apiCheck.referenceId || parsedRef;
        verifiedAmountInr = apiCheck.amountRupees;
      } else if (!verified) {
        return screenPatchstackResponse((NextResponse.json(
          {
            success: false,
            error: apiCheck.error || `Payment link is not marked paid (status: ${apiCheck.status || linkStatus || "unknown"}).`,
          },
          { status: 400 },
        )), req, psProtection);
      }
    }

    if (!verified || !resolvedPaymentId) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: "Payment signature verification failed." },
        { status: 401 },
      )), req, psProtection);
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, slug: true, planId: true, validUntil: true },
    });
    if (!tenant) {
      return screenPatchstackResponse((NextResponse.json({ success: false, error: "Tenant not found." }, { status: 404 })), req, psProtection);
    }

    // Idempotency guard: if this payment ID already settled an invoice, return current license without re-extending
    const existingPaid = await prisma.invoice.findFirst({
      where: { razorpayPaymentId: resolvedPaymentId, status: "PAID" },
    });
    if (existingPaid) {
      const license = await getTenantLicenseStatus(tenant.id, "id");
      return screenPatchstackResponse((NextResponse.json({
        success: true,
        duplicate: true,
        invoiceNumber: existingPaid.invoiceNumber,
        license,
        message: "Payment already verified and active.",
      })), req, psProtection);
    }

    // Load the authoritative pending invoice created by checkout before trusting any body parameters
    const pendingMatch = resolvedOrderOrLinkId
      ? await prisma.invoice.findFirst({
          where: { tenantId: tenant.id, razorpayOrderId: resolvedOrderOrLinkId, status: "PENDING" },
        })
      : null;

    // Determine target plan & cycle from authoritative pending invoice or signed referenceId (<slug>_<plan>_<yr|mo>_<ts>)
    const refParts = parsedRef ? parsedRef.split("_") : [];
    const refSlug = refParts.length >= 1 ? refParts[0].toLowerCase() : null;
    if (refSlug && refSlug !== tenant.slug.toLowerCase()) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: "Payment reference does not belong to this publisher." },
        { status: 403 },
      )), req, psProtection);
    }

    const refPlan = refParts.length >= 2 && ["basic", "pro", "bundle"].includes(refParts[1]) ? refParts[1] : null;
    const refCycle = refParts.length >= 3 && refParts[2] === "yr" ? "annual" : refParts.length >= 3 && refParts[2] === "mo" ? "monthly" : null;

    const pendingPlanNorm = pendingMatch?.planName
      ? normalizePlanId(pendingMatch.planName.split(/[\s(]+/)[0])
      : null;
    const authoritativePlan = pendingPlanNorm || refPlan;
    const targetPlanId = normalizePlanId(authoritativePlan || tenant.planId);
    const pendingIsAnnual = pendingMatch?.billingPeriod?.toLowerCase().includes("annual");
    const billingCycle: "monthly" | "annual" =
      pendingIsAnnual || refCycle === "annual"
        ? "annual"
        : refCycle === "monthly" || (pendingMatch && !pendingIsAnnual)
          ? "monthly"
          : body.billingCycle === "annual" && !authoritativePlan
            ? "annual"
            : "monthly";

    const meta = getPlanMeta(targetPlanId);
    const expectedAmountInr =
      pendingMatch?.amount ?? (billingCycle === "annual" ? meta.amountInr * 10 : meta.amountInr);
    if (
      typeof verifiedAmountInr === "number" &&
      verifiedAmountInr + 1 < expectedAmountInr
    ) {
      return screenPatchstackResponse((NextResponse.json(
        {
          success: false,
          error: `Paid amount (₹${verifiedAmountInr}) is less than required plan amount (₹${expectedAmountInr}).`,
        },
        { status: 400 },
      )), req, psProtection);
    }

    const amountInr = verifiedAmountInr ?? expectedAmountInr;
    const gst = calculateInclusiveGst(amountInr);
    const durationDays = billingCycle === "annual" ? 365 : 30;
    const baseMs = tenant.validUntil && tenant.validUntil.getTime() > Date.now()
      ? tenant.validUntil.getTime()
      : Date.now();
    const newValidUntil = new Date(baseMs + durationDays * 24 * 60 * 60 * 1000);
    const billingPeriod = billingCycle === "annual"
      ? "Annual (365 Days · 2 Months Free)"
      : "Monthly (30 Days)";

    const invoiceNumber =
      pendingMatch?.invoiceNumber ||
      `NL-2026-${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 90)}`;

    await prisma.$transaction(async (tx) => {
      await tx.tenant.update({
        where: { id: tenant.id },
        data: {
          status: "ACTIVE",
          planId: targetPlanId,
          features: getDefaultFeaturesForPlan(targetPlanId) as any,
          validUntil: newValidUntil,
        },
      });

      if (pendingMatch) {
        await tx.invoice.update({
          where: { id: pendingMatch.id },
          data: {
            status: "PAID",
            amount: amountInr,
            gstAmount: gst.gstAmount,
            planName: meta.name,
            billingPeriod,
            razorpayPaymentId: resolvedPaymentId,
          },
        });
      } else {
        await tx.invoice.create({
          data: {
            invoiceNumber,
            tenantId: tenant.id,
            amount: amountInr,
            gstAmount: gst.gstAmount,
            currency: "INR",
            status: "PAID",
            planName: meta.name,
            billingPeriod,
            paymentMethod: paymentLinkId ? "RAZORPAY_LINK" : "RAZORPAY_CHECKOUT",
            razorpayOrderId: resolvedOrderOrLinkId || null,
            razorpayPaymentId: resolvedPaymentId,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: (session.user as any)?.id ?? null,
          actorEmail: (session.user as any)?.email ?? null,
          actorRole: "ADMIN",
          tenantId: tenant.id,
          action: "subscription.verified",
          resource: "subscription",
          resourceId: invoiceNumber,
          meta: {
            planId: targetPlanId,
            billingCycle,
            amountInr,
            razorpayPaymentId: resolvedPaymentId,
          } as any,
        },
      });
    });

    const license = await getTenantLicenseStatus(tenant.id, "id");
    return screenPatchstackResponse((NextResponse.json({
      success: true,
      invoiceNumber,
      license,
      message: `Subscription verified & activated on ${meta.name} (${durationDays} days).`,
    })), req, psProtection);
  } catch (err: any) {
    console.error("[Subscription Verify Error]:", err?.message);
    return screenPatchstackResponse((NextResponse.json({ success: false, error: err?.message || "Verification failed." }, { status: 500 })), req, psProtection);
  }
}
