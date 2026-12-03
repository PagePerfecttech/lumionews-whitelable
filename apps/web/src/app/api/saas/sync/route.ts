
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import {
  getLicenseStatus,
  saveLicenseCache,
  verifyHubSignature,
  type LicenseInfo,
  type LicenseStatus,
  type LockScope,
} from "@/lib/saas-license";

export const dynamic = "force-dynamic";

/**
 * POST /api/saas/sync
 * Webhook invoked by Central Super Admin Hub to instantly update license status,
 * toggle remote suspension / unlock, or apply plan feature changes.
 */
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-signature");
    const timestamp = req.headers.get("x-timestamp");

    // In local development or testing with an explicit test secret, allow validation
    const isSignatureValid = verifyHubSignature(rawBody, signature, timestamp);

    if (!isSignatureValid) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: "Unauthorized: Invalid HMAC signature or expired timestamp" },
        { status: 401 }
      )), req, psProtection);
    }

    const data = JSON.parse(rawBody);

    const updatedLicense: LicenseInfo = {
      isManaged: true,
      status: (data.status as LicenseStatus) || "ACTIVE",
      planId: data.planId || "website_standard",
      planName: data.planName || "Monthly Subscription",
      amount: data.amount || 49900,
      currency: data.currency || "INR",
      validUntil: data.validUntil || null,
      gracePeriodEnd: data.gracePeriodEnd || null,
      lockScope: (data.lockScope as LockScope) || "ADMIN_ONLY",
      paymentUrl: data.paymentUrl || null,
      suspensionReason: data.suspensionReason || null,
      features: data.features || {},
      lastSyncedAt: new Date().toISOString(),
      hubUrl: process.env.SAAS_HUB_URL?.trim() || "",
    };

    await saveLicenseCache(updatedLicense);

    // If payload contains SaaS Network Ads or global monetization configuration, sync it
    if (data.networkAds || data.globalAdSense || data.saasAdsConfig) {
      try {
        const { saveSaaSAdsConfig } = await import("@/lib/saas-ads");
        await saveSaaSAdsConfig({
          ...(data.saasAdsConfig || {}),
          ...(data.networkAds ? { ads: data.networkAds } : {}),
          ...(data.globalAdSense ? { globalAdSense: data.globalAdSense } : {}),
          ...(data.fallbackEnabled !== undefined ? { fallbackEnabled: Boolean(data.fallbackEnabled) } : {}),
        });
      } catch (adSyncErr) {
        console.warn("[SaaS Sync] Network Ads sync warning:", adSyncErr);
      }
    }

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      message: "License and network monetization synchronized successfully",
      status: updatedLicense.status,
      lockScope: updatedLicense.lockScope,
      validUntil: updatedLicense.validUntil,
    })), req, psProtection);
  } catch (err: any) {
    console.error("[SaaS Sync Webhook Error]:", err?.message);
    return screenPatchstackResponse((NextResponse.json(
      { success: false, error: err?.message || "Internal server error" },
      { status: 500 }
    )), req, psProtection);
  }
}

/**
 * GET /api/saas/sync
 * Allows the admin panel or "Refresh Status" button to retrieve the current license state.
 */
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const { requireAuth, isAuthError } = await import("@/lib/api-utils");
  const { isSuperAdminAuthenticated } = await import("@/lib/superadmin-guard");
  const isSuper = await isSuperAdminAuthenticated(req);
  if (!isSuper) {
    const session = await requireAuth(["ADMIN"], { allowSuspendedTenant: true });
    if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  }

  try {
    const force = req.nextUrl.searchParams.get("force") === "true";
    const license = await getLicenseStatus(force);

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      license: {
        isManaged: license.isManaged,
        status: license.status,
        planId: license.planId,
        planName: license.planName,
        amount: license.amount,
        currency: license.currency,
        validUntil: license.validUntil,
        gracePeriodEnd: license.gracePeriodEnd,
        lockScope: license.lockScope,
        paymentUrl: license.paymentUrl,
        suspensionReason: license.suspensionReason,
        features: license.features,
        lastSyncedAt: license.lastSyncedAt,
        hubUrl: license.hubUrl,
      },
    })), req, psProtection);
  } catch (err: any) {
    return screenPatchstackResponse((NextResponse.json(
      { success: false, error: err?.message || "Failed to retrieve license status" },
      { status: 500 }
    )), req, psProtection);
  }
}

