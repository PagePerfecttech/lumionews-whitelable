
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { createRazorpayPaymentLink } from "@/lib/razorpay";
import { requireSuperAdmin } from "@/lib/superadmin-guard";

export const dynamic = "force-dynamic";

/**
 * POST /api/superadmin/billing/create-payment-link
 * Generates an instant Razorpay renewal payment link for any client publication.
 */
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const denied = await requireSuperAdmin(req);
  if (denied) return screenPatchstackResponse((denied), req, psProtection);

  try {
    const { tenantSlug, customerName, customerEmail, customerPhone, amount, planName } =
      await req.json();

    if (!customerEmail || !amount) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: "Customer email and amount are required." },
        { status: 400 }
      )), req, psProtection);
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
      return screenPatchstackResponse((NextResponse.json({ success: false, error: res.error }, { status: 400 })), req, psProtection);
    }

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      paymentUrl: res.shortUrl,
      paymentLinkId: res.paymentLinkId,
      message: "Razorpay payment link generated successfully.",
    })), req, psProtection);
  } catch (err: any) {
    console.error("[Create Payment Link Error]:", err?.message);
    return screenPatchstackResponse((NextResponse.json({ success: false, error: err?.message }, { status: 500 })), req, psProtection);
  }
}
