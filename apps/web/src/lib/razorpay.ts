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

export interface CreateOrderResult {
  success: boolean;
  orderId?: string;
  amountPaise?: number;
  currency?: string;
  keyId?: string;
  error?: string;
}

/**
 * Creates a Razorpay Order for in-page Checkout modal.
 */
export async function createRazorpayOrder(params: {
  amountInRupees: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<CreateOrderResult> {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

  if (!keyId || !keySecret) {
    return {
      success: false,
      error: "Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured.",
    };
  }

  try {
    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const amountPaise = Math.round(params.amountInRupees * 100);
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${authHeader}`,
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt: params.receipt.slice(0, 40),
        notes: params.notes || {},
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.id) {
      return {
        success: false,
        error: data?.error?.description || "Failed to create Razorpay order.",
      };
    }
    return {
      success: true,
      orderId: data.id,
      amountPaise: data.amount,
      currency: data.currency || "INR",
      keyId,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Razorpay order connection error.",
    };
  }
}

/**
 * Verifies Razorpay Standard Checkout HMAC-SHA256 signature (`order_id|payment_id`).
 */
export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string | null | undefined;
  secret: string;
}): boolean {
  if (!params.orderId || !params.paymentId || !params.signature || !params.secret) {
    return false;
  }
  try {
    const payload = `${params.orderId}|${params.paymentId}`;
    const expected = crypto
      .createHmac("sha256", params.secret)
      .update(payload)
      .digest("hex");
    return crypto.timingSafeEqual(
      Buffer.from(params.signature, "hex"),
      Buffer.from(expected, "hex")
    );
  } catch {
    return false;
  }
}

/**
 * Verifies Razorpay Payment Link callback HMAC-SHA256 signature.
 */
export function verifyRazorpayPaymentLinkSignature(params: {
  paymentLinkId: string;
  referenceId: string;
  status: string;
  paymentId: string;
  signature: string | null | undefined;
  secret: string;
}): boolean {
  if (!params.paymentLinkId || !params.paymentId || !params.signature || !params.secret) {
    return false;
  }
  try {
    const payload = `${params.paymentLinkId}|${params.referenceId}|${params.status}|${params.paymentId}`;
    const expected = crypto
      .createHmac("sha256", params.secret)
      .update(payload)
      .digest("hex");
    return crypto.timingSafeEqual(
      Buffer.from(params.signature, "hex"),
      Buffer.from(expected, "hex")
    );
  } catch {
    return false;
  }
}

/**
 * Fetches authoritative Payment Link status directly from Razorpay REST API.
 */
export async function fetchRazorpayPaymentLinkStatus(paymentLinkId: string): Promise<{
  success: boolean;
  status?: string;
  amountRupees?: number;
  referenceId?: string;
  paymentId?: string | null;
  error?: string;
}> {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    return { success: false, error: "Razorpay keys not configured." };
  }
  try {
    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const res = await fetch(`https://api.razorpay.com/v1/payment_links/${encodeURIComponent(paymentLinkId)}`, {
      headers: { Authorization: `Basic ${authHeader}` },
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, error: data?.error?.description || "Could not verify payment link." };
    }
    const lastPayment = Array.isArray(data.payments) && data.payments.length > 0
      ? data.payments[data.payments.length - 1]
      : null;
    return {
      success: true,
      status: data.status,
      amountRupees: data.amount ? Math.round(Number(data.amount) / 100) : undefined,
      referenceId: data.reference_id,
      paymentId: lastPayment?.payment_id || null,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Razorpay status check failed." };
  }
}

const rzpPlanCache = new Map<string, string>();

export async function getOrCreateRazorpayPlan(params: {
  planId: string;
  planName: string;
  amountInRupees: number;
  billingCycle: "monthly" | "annual";
}): Promise<string | null> {
  const envKey = `RAZORPAY_PLAN_${params.planId.toUpperCase()}_${params.billingCycle.toUpperCase()}`;
  const envPlan = process.env[envKey]?.trim();
  if (envPlan) return envPlan;

  const cacheKey = `${params.planId}:${params.billingCycle}`;
  if (rzpPlanCache.has(cacheKey)) return rzpPlanCache.get(cacheKey)!;

  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) return null;

  try {
    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const res = await fetch("https://api.razorpay.com/v1/plans", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${authHeader}`,
      },
      body: JSON.stringify({
        period: params.billingCycle === "annual" ? "yearly" : "monthly",
        interval: 1,
        item: {
          name: `NewsLinks ${params.planName} (${params.billingCycle})`,
          amount: Math.round(params.amountInRupees * 100),
          currency: "INR",
        },
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.id) {
      rzpPlanCache.set(cacheKey, data.id);
      return data.id as string;
    }
  } catch {}
  return null;
}

export async function createRazorpaySubscription(params: {
  planId: string;
  planName: string;
  amountInRupees: number;
  billingCycle: "monthly" | "annual";
  trialDays?: number;
  notes?: Record<string, string>;
}): Promise<{
  success: boolean;
  subscriptionId?: string;
  shortUrl?: string;
  keyId?: string;
  error?: string;
}> {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    return { success: false, error: "Razorpay credentials not configured." };
  }

  const rzpPlanId = await getOrCreateRazorpayPlan({
    planId: params.planId,
    planName: params.planName,
    amountInRupees: params.amountInRupees,
    billingCycle: params.billingCycle,
  });
  if (!rzpPlanId) {
    return { success: false, error: "Could not resolve or create Razorpay subscription plan." };
  }

  try {
    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const trialDays = params.trialDays ?? 14;
    const startAt = Math.floor(Date.now() / 1000) + trialDays * 86400;

    const res = await fetch("https://api.razorpay.com/v1/subscriptions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${authHeader}`,
      },
      body: JSON.stringify({
        plan_id: rzpPlanId,
        total_count: params.billingCycle === "annual" ? 10 : 120,
        quantity: 1,
        customer_notify: 1,
        start_at: startAt,
        notes: params.notes || {},
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.id) {
      return {
        success: false,
        error: data?.error?.description || "Failed to create Razorpay AutoPay subscription.",
      };
    }
    return {
      success: true,
      subscriptionId: data.id,
      shortUrl: data.short_url,
      keyId,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Razorpay subscription request failed." };
  }
}
