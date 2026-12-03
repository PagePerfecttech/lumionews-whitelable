
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";
import { getDefaultFeaturesForPlan, getPlanMeta, normalizePlanId } from "@/lib/saas-license";

export const dynamic = "force-dynamic";

/**
 * POST /api/webhooks/razorpay
 * Receives payment confirmations, auto-extends tenant subscription, and generates GST invoice.
 */
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature");
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET || "";

    if (!secret) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: "Webhook secret is not configured." },
        { status: 500 },
      )), req, psProtection);
    }

    if (!signature || !verifyRazorpayWebhookSignature(rawBody, signature, secret)) {
      return screenPatchstackResponse((NextResponse.json({ success: false, error: "Invalid webhook signature" }, { status: 401 })), req, psProtection);
    }

    const event = JSON.parse(rawBody);
    const eventType = event.event;

    // Handle payment_link.paid or payment.captured
    if (eventType === "payment_link.paid" || eventType === "payment.captured") {
      const paymentEntity = event.payload?.payment?.entity;
      const paymentLink = event.payload?.payment_link?.entity || paymentEntity;
      const notes = (paymentEntity?.notes || paymentLink?.notes || {}) as Record<string, string>;
      const customerEmail = paymentLink?.customer?.email || paymentEntity?.email;
      const amountPaise = paymentLink?.amount || paymentEntity?.amount || 149900;
      const amountRupees = Math.round(amountPaise / 100);
      const paymentId = paymentEntity?.id || paymentLink?.id || `pay_${Date.now()}`;
      const referenceId = paymentLink?.reference_id || paymentEntity?.order_id || "";

      // Calculate GST (18% inclusive)
      // Base = Total / 1.18, GST = Total - Base
      const baseAmount = Math.round(amountRupees / 1.18);
      const gstAmount = amountRupees - baseAmount;

      // Resolve tenant by notes.tenantSlug, reference_id (<slug>_...), or customer email
      let tenantSlug: string | null = notes.tenantSlug ? String(notes.tenantSlug).trim().toLowerCase() : null;
      if (!tenantSlug && referenceId.includes("_") && !referenceId.startsWith("order_")) {
        tenantSlug = referenceId.split("_")[0].trim().toLowerCase();
      }

      const existingTenant = tenantSlug
        ? await prisma.tenant.findUnique({ where: { slug: tenantSlug } }).catch(() => null)
        : customerEmail
          ? await prisma.tenant.findFirst({ where: { ownerEmail: String(customerEmail).toLowerCase() } }).catch(() => null)
          : null;

      if (!existingTenant) {
        return screenPatchstackResponse((NextResponse.json(
          { success: false, error: "Matching tenant not found for payment webhook." },
          { status: 404 },
        )), req, psProtection);
      }

      // Idempotency check: prevent duplicate invoice & +30d extension on webhook retries
      if (paymentId) {
        const existingInv = await prisma.invoice.findFirst({
          where: { razorpayPaymentId: paymentId },
          select: { invoiceNumber: true },
        });
        if (existingInv) {
          return screenPatchstackResponse((NextResponse.json({
            success: true,
            duplicate: true,
            invoiceNumber: existingInv.invoiceNumber,
            message: "Webhook already processed.",
          })), req, psProtection);
        }
      }

      const targetTenantId = existingTenant.id;
      const refParts = referenceId && !referenceId.startsWith("order_") ? referenceId.split("_") : [];
      const refPlan =
        (notes.planId && ["basic", "pro", "bundle"].includes(notes.planId) ? notes.planId : null) ||
        (refParts.length >= 2 && ["basic", "pro", "bundle"].includes(refParts[1]) ? refParts[1] : null);
      const isAnnual =
        notes.billingCycle === "yearly" ||
        notes.billingCycle === "annual" ||
        (refParts.length >= 3 && refParts[2] === "yr");
      const planId = normalizePlanId(
        refPlan ||
          (amountRupees >= 2500 && amountRupees < 4500 ? "bundle" : amountRupees >= 1000 && amountRupees < 2500 ? "pro" : existingTenant.planId),
      );
      const planMeta = getPlanMeta(planId);
      const durationDays = isAnnual ? 365 : 30;
      const baseDate = existingTenant.validUntil && existingTenant.validUntil > new Date()
        ? existingTenant.validUntil.getTime()
        : Date.now();

      const invoiceNumber = `NL-2026-${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 90)}`;

      await prisma.$transaction([
        prisma.tenant.update({
          where: { id: targetTenantId },
          data: {
            status: "ACTIVE",
            planId,
            features: getDefaultFeaturesForPlan(planId) as any,
            validUntil: new Date(baseDate + durationDays * 24 * 60 * 60 * 1000),
          },
        }),
        prisma.invoice.create({
          data: {
            invoiceNumber,
            tenantId: targetTenantId,
            amount: amountRupees,
            gstAmount,
            currency: "INR",
            status: "PAID",
            planName: planMeta.name,
            billingPeriod: isAnnual ? "Annual (365 Days)" : "Monthly (30 Days)",
            paymentMethod: "RAZORPAY_UPI",
            razorpayPaymentId: paymentId || null,
          },
        }),
      ]);

      return screenPatchstackResponse((NextResponse.json({
        success: true,
        message: "Payment confirmed, subscription extended +30 days, invoice generated.",
        invoiceNumber,
      })), req, psProtection);
    }

    if (eventType === "payment.failed" || eventType === "payment_link.expired") {
      const payment = event.payload?.payment?.entity || event.payload?.payment_link?.entity;
      const paymentId = payment?.id ? String(payment.id) : null;
      const amountPaise = Number(payment?.amount || 0);
      const amountRupees = Math.round(amountPaise / 100);
      const customerEmail = payment?.email || payment?.customer?.email || null;
      const referenceId = payment?.reference_id || "";
      const refSlug = referenceId.includes("_") ? referenceId.split("_")[0] : null;

      const existingTenant = refSlug
        ? await prisma.tenant.findUnique({ where: { slug: refSlug }, select: { id: true } })
        : customerEmail
          ? await prisma.tenant.findFirst({ where: { ownerEmail: customerEmail }, select: { id: true } })
          : null;

      if (existingTenant && (!paymentId || !(await prisma.invoice.findFirst({ where: { razorpayPaymentId: paymentId }, select: { id: true } })))) {
        const gstAmount = amountRupees - Math.round(amountRupees / 1.18);
        await prisma.invoice.create({
          data: {
            invoiceNumber: `NL-FAIL-${Date.now().toString().slice(-6)}`,
            tenantId: existingTenant.id,
            amount: amountRupees,
            gstAmount,
            currency: "INR",
            status: "FAILED",
            planName: amountRupees >= 2500 ? "Mobile Bundle Plan" : amountRupees >= 1000 ? "Pro Publisher Plan" : "Basic Portal Plan",
            billingPeriod: "Failed Payment Attempt",
            paymentMethod: "RAZORPAY",
            razorpayPaymentId: paymentId,
          },
        }).catch(() => {});
      }
      return screenPatchstackResponse((NextResponse.json({ success: true, recordedFailure: true })), req, psProtection);
    }

    if (eventType === "subscription.charged") {
      const sub = event.payload?.subscription?.entity;
      const pay = event.payload?.payment?.entity;
      const notes = (sub?.notes || pay?.notes || {}) as Record<string, string>;
      const tenantSlug = notes.tenantSlug ? String(notes.tenantSlug).trim().toLowerCase() : null;
      const tenant = tenantSlug
        ? await prisma.tenant.findUnique({ where: { slug: tenantSlug } }).catch(() => null)
        : null;
      if (tenant) {
        const paymentId = pay?.id || `sub_pay_${Date.now()}`;
        const dup = await prisma.invoice.findFirst({ where: { razorpayPaymentId: paymentId }, select: { id: true } });
        if (!dup) {
          const amountRupees = Math.round((pay?.amount || 149900) / 100);
          const gstAmount = amountRupees - Math.round(amountRupees / 1.18);
          const planId = normalizePlanId(notes.planId || tenant.planId);
          const planMeta = getPlanMeta(planId);
          const isAnnual = notes.billingCycle === "annual" || notes.billingCycle === "yearly";
          const nextValid = new Date(Date.now() + (isAnnual ? 365 : 30) * 86400_000);
          await prisma.$transaction([
            prisma.tenant.update({
              where: { id: tenant.id },
              data: {
                status: "ACTIVE",
                planId,
                validUntil: nextValid,
                features: getDefaultFeaturesForPlan(planId) as any,
              },
            }),
            prisma.invoice.create({
              data: {
                invoiceNumber: `NL-SUB-${Date.now().toString().slice(-6)}`,
                tenantId: tenant.id,
                amount: amountRupees,
                gstAmount,
                currency: "INR",
                status: "PAID",
                planName: planMeta.name,
                billingPeriod: isAnnual ? "AutoPay Annual (365 Days)" : "AutoPay Monthly (30 Days)",
                paymentMethod: "RAZORPAY_AUTOPAY",
                razorpayPaymentId: paymentId,
              },
            }),
          ]);
        }
      }
      return screenPatchstackResponse((NextResponse.json({ success: true, eventType })), req, psProtection);
    }

    if (eventType === "subscription.halted" || eventType === "subscription.cancelled") {
      const sub = event.payload?.subscription?.entity;
      const tenantSlug = sub?.notes?.tenantSlug ? String(sub.notes.tenantSlug).trim().toLowerCase() : null;
      if (tenantSlug) {
        await prisma.tenant.updateMany({
          where: { slug: tenantSlug },
          data: { status: eventType === "subscription.halted" ? "PAST_DUE" : "CANCELLED" },
        });
      }
      return screenPatchstackResponse((NextResponse.json({ success: true, eventType })), req, psProtection);
    }

    return screenPatchstackResponse((NextResponse.json({ success: true, received: true })), req, psProtection);
  } catch (err: any) {
    console.error("[Razorpay Webhook Error]:", err?.message);
    return screenPatchstackResponse((NextResponse.json({ success: false, error: err?.message }, { status: 500 })), req, psProtection);
  }
}
