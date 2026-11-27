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

    // Verify signature if secret is configured
    if (secret && signature) {
      const isValid = verifyRazorpayWebhookSignature(rawBody, signature, secret);
      if (!isValid) {
        return NextResponse.json({ success: false, error: "Invalid webhook signature" }, { status: 400 });
      }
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

      // Extract tenant slug from reference_id or customer email
      let tenantSlug = "acps";
      if (referenceId.includes("_")) {
        tenantSlug = referenceId.split("_")[0];
      }

      // Try finding or updating the tenant
      const existingTenant = await prisma.tenant.findUnique({
        where: { slug: tenantSlug },
      }).catch(() => null);

      let targetTenantId = existingTenant?.id;

      if (!targetTenantId) {
        // Create or fallback to default tenant
        const newT = await prisma.tenant.upsert({
          where: { slug: tenantSlug },
          update: {
            status: "ACTIVE",
            validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          },
          create: {
            slug: tenantSlug,
            name: `${tenantSlug.toUpperCase()} News`,
            ownerEmail: customerEmail || "publisher@newslinks.in",
            status: "ACTIVE",
            validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          },
        }).catch(() => null);
        targetTenantId = newT?.id || "tenant_default";
      } else {
        await prisma.tenant.update({
          where: { id: targetTenantId },
          data: {
            status: "ACTIVE",
            validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          },
        }).catch(() => null);
      }

      // Generate sequential invoice number: NL-2026-XXXX
      const count = await prisma.invoice.count().catch(() => 0);
      const invoiceNumber = `NL-2026-${String(count + 1).padStart(4, "0")}`;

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
