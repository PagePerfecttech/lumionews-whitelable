import { NextRequest, NextResponse } from "next/server";
import { createRazorpayPaymentLink } from "@/lib/razorpay";
import { requireSuperAdmin } from "@/lib/superadmin-guard";

export const dynamic = "force-dynamic";

/**
 * POST /api/superadmin/billing/create-payment-link
 * Generates an instant Razorpay renewal payment link for any client publication.
 */
export async function POST(req: NextRequest) {
  const denied = await requireSuperAdmin(req);
  if (denied) return denied;

  try {
    const { tenantSlug, customerName, customerEmail, customerPhone, amount, planName } =
      await req.json();

    if (!customerEmail || !amount) {
      return NextResponse.json(
        { success: false, error: "Customer email and amount are required." },
        { status: 400 }
      );
    }

    const res = await createRazorpayPaymentLink({
      amountInRupees: Number(amount),
      description: `${planName || "Pro Publisher Plan"} - Monthly Subscription for ${tenantSlug}`,
      customerName: customerName || `${tenantSlug} Publisher`,
      customerEmail,
      customerPhone,
      referenceId: `${tenantSlug}_${Date.now()}`,
    });

    if (!res.success) {
      return NextResponse.json({ success: false, error: res.error }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      paymentUrl: res.shortUrl,
      paymentLinkId: res.paymentLinkId,
      message: "Razorpay payment link generated successfully.",
    });
  } catch (err: any) {
    console.error("[Create Payment Link Error]:", err?.message);
    return NextResponse.json({ success: false, error: err?.message }, { status: 500 });
  }
}
