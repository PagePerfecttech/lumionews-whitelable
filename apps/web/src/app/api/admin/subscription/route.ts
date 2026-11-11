import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  getLicenseStatus,
  fetchRenewalPaymentUrl,
  SAAS_CATALOG_PLANS,
  syncLicenseWithHub,
  sanitizePaymentUrl,
} from "@/lib/saas-license";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/subscription
 * Returns the client newspaper's current plan, payment details,
 * module feature gates, and the available SaaS tiers for comparison.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const forceSync = req.nextUrl.searchParams.get("sync") === "true";
    const license = forceSync ? await syncLicenseWithHub() : await getLicenseStatus();

    // Mask license key for UI display (e.g., LN-LIVE-A1B2-****-****-9F0E)
    const rawKey = process.env.SAAS_LICENSE_KEY || "";
    const maskedKey = rawKey.length > 12
      ? `${rawKey.slice(0, 12)}-****-****-${rawKey.slice(-4)}`
      : rawKey || "Not configured";

    return NextResponse.json({
      success: true,
      license: {
        ...license,
        maskedKey,
        amountFormatted: `₹${((license.amount || 49900) / 100).toLocaleString("en-IN")}`,
      },
      availablePlans: SAAS_CATALOG_PLANS,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message }, { status: 500 });
  }
}

/**
 * POST /api/admin/subscription
 * Generates or retrieves an active Razorpay payment link for renewing the subscription.
 */
export async function POST() {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const renewal = await fetchRenewalPaymentUrl();
    const rawHub = process.env.SAAS_HUB_URL || "https://app.smsinfotek.in";
    const cleanHub = rawHub.replace("saasnews.vercel.app", "app.smsinfotek.in").replace(/\/+$/, "");

    const hostDomain = (
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.NEXTAUTH_URL ||
      process.env.VERCEL_PROJECT_PRODUCTION_URL ||
      process.env.VERCEL_URL ||
      ""
    )
      .replace(/^https?:\/\//i, "")
      .replace(/\/.*$/, "")
      .trim();

    const fallbackHub = hostDomain
      ? `${cleanHub}/billing?d=${encodeURIComponent(hostDomain)}`
      : `${cleanHub}/billing`;

    const cleanPaymentUrl = sanitizePaymentUrl(renewal.paymentUrl || fallbackHub);

    return NextResponse.json({
      success: true,
      paymentUrl: cleanPaymentUrl,
      amount: renewal.amount,
      planName: renewal.planName,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message }, { status: 500 });
  }
}

