import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";

export const dynamic = "force-dynamic";

/**
 * POST /api/webhooks/razorpay
 * Receives payment confirmations, auto-extends tenant subscription, and generates GST invoice.
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature");
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET || "";

    if (!secret) {
      return NextResponse.json(
        { success: false, error: "Webhook secret is not configured." },
        { status: 500 },
      );
    }

    if (!signature || !verifyRazorpayWebhookSignature(rawBody, signature, secret)) {
      return NextResponse.json({ success: false, error: "Invalid webhook signature" }, { status: 401 });
    }

    const event = JSON.parse(rawBody);
    const eventType = event.event;

    // Handle payment_link.paid or payment.captured
    if (eventType === "payment_link.paid" || eventType === "payment.captured") {
      const paymentLink = event.payload?.payment_link?.entity || event.payload?.payment?.entity;
      const customerEmail = paymentLink?.customer?.email || event.payload?.payment?.entity?.email;
      const amountPaise = paymentLink?.amount || event.payload?.payment?.entity?.amount || 149900;
      const amountRupees = Math.round(amountPaise / 100);
      const paymentId = event.payload?.payment?.entity?.id || paymentLink?.id || `pay_${Date.now()}`;
      const referenceId = paymentLink?.reference_id || "";

      // Calculate GST (18% inclusive)
      // Base = Total / 1.18, GST = Total - Base
      const baseAmount = Math.round(amountRupees / 1.18);
      const gstAmount = amountRupees - baseAmount;

      // Resolve tenant by reference_id (<slug>_...) or customer email — never fall back to a hardcoded tenant
      let tenantSlug: string | null = null;
      if (referenceId.includes("_")) {
        tenantSlug = referenceId.split("_")[0].trim().toLowerCase();
      }

      const existingTenant = tenantSlug
        ? await prisma.tenant.findUnique({ where: { slug: tenantSlug } }).catch(() => null)
        : customerEmail
          ? await prisma.tenant.findFirst({ where: { ownerEmail: String(customerEmail).toLowerCase() } }).catch(() => null)
          : null;

      if (!existingTenant) {
        return NextResponse.json(
          { success: false, error: "Matching tenant not found for payment webhook." },
          { status: 404 },
        );
      }

      const targetTenantId = existingTenant.id;
      const baseDate = existingTenant.validUntil && existingTenant.validUntil > new Date()
        ? existingTenant.validUntil.getTime()
        : Date.now();

      await prisma.tenant.update({
        where: { id: targetTenantId },
        data: {
          status: "ACTIVE",
          validUntil: new Date(baseDate + 30 * 24 * 60 * 60 * 1000),
        },
      });

      const invoiceNumber = `NL-2026-${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 90)}`;

      // Create Invoice record in DB
      await prisma.invoice.create({
        data: {
          invoiceNumber,
          tenantId: targetTenantId,
          amount: amountRupees,
          gstAmount,
          currency: "INR",
          status: "PAID",
          planName: amountRupees >= 2500 ? "Mobile Bundle Plan" : amountRupees >= 1000 ? "Pro Publisher Plan" : "Basic Portal Plan",
          billingPeriod: "Monthly (30 Days)",
          paymentMethod: "RAZORPAY_UPI",
          razorpayPaymentId: paymentId,
        },
      }).catch((e) => console.warn("[Razorpay Webhook] Invoice creation warning:", e.message));

      return NextResponse.json({
        success: true,
        message: "Payment confirmed, subscription extended +30 days, invoice generated.",
        invoiceNumber,
      });
    }

    return NextResponse.json({ success: true, received: true });
  } catch (err: any) {
    console.error("[Razorpay Webhook Error]:", err?.message);
    return NextResponse.json({ success: false, error: err?.message }, { status: 500 });
  }
}
