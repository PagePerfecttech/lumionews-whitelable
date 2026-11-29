import crypto from "crypto";

export interface CreatePaymentLinkParams {
  amountInRupees: number;
  description: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  referenceId?: string;
  callbackUrl?: string;
}

export interface PaymentLinkResult {
  success: boolean;
  paymentLinkId?: string;
  shortUrl?: string;
  error?: string;
}

export function calculateInclusiveGst(totalAmountInr: number, ratePercent = 18) {
  const total = Math.max(0, Math.round(totalAmountInr));
  const baseAmount = Math.round(total / (1 + ratePercent / 100));
  const gstAmount = total - baseAmount;
  const cgst = Math.round(gstAmount / 2);
  const sgst = gstAmount - cgst;
  return { totalAmount: total, baseAmount, gstAmount, cgst, sgst };
}

/**
 * Creates an instant Razorpay Payment Link using Razorpay REST API
 */
export async function createRazorpayPaymentLink(
  params: CreatePaymentLinkParams
): Promise<PaymentLinkResult> {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

  if (!keyId || !keySecret) {
    if (process.env.NODE_ENV === "production") {
      return {
        success: false,
        error: "Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured.",
      };
    }
    const mockId = `plink_test_${Date.now()}`;
    return {
      success: true,
      paymentLinkId: mockId,
      shortUrl: `https://rzp.io/i/test-${mockId}`,
    };
  }

  try {
    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const amountInPaise = Math.round(params.amountInRupees * 100);

    const payload = {
      amount: amountInPaise,
      currency: "INR",
      accept_partial: false,
      description: params.description,
      customer: {
        name: params.customerName,
        email: params.customerEmail,
        contact: params.customerPhone || "+919440012345",
      },
      notify: {
        sms: Boolean(params.customerPhone),
        email: true,
        whatsapp: Boolean(params.customerPhone),
      },
      reminder_enable: true,
      reference_id: params.referenceId || `ref_${Date.now()}`,
      callback_url: params.callbackUrl || `${process.env.SITE_URL || "https://newslinks.in"}/admin/subscription?payment=success`,
      callback_method: "get",
    };

    const res = await fetch("https://api.razorpay.com/v1/payment_links", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${authHeader}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      return {
        success: false,
        error: data?.error?.description || "Failed to create Razorpay payment link.",
      };
    }

    return {
      success: true,
      paymentLinkId: data.id,
      shortUrl: data.short_url,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Razorpay network connection error.",
    };
  }
}

/**
 * Validates Razorpay Webhook HMAC-SHA256 signature
 */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signature: string | null,
  secret: string
): boolean {
  if (!signature || !secret) return false;
  try {
    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(rawBody)
      .digest("hex");

    return crypto.timingSafeEqual(
      Buffer.from(signature, "hex"),
      Buffer.from(expectedSignature, "hex")
    );
  } catch {
    return false;
  }
}
