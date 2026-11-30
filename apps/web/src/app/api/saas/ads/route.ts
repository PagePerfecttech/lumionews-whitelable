import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/api-utils";
import {
  getSaaSAdsConfig,
  saveSaaSAdsConfig,
  calculateSaaSRevenue,
  type SaaSNetworkAd,
  type SaaSAdsConfig,
} from "@/lib/saas-ads";
import { sanitizeHubUrl, verifyHubSignature } from "@/lib/saas-license";
import { isSuperAdminAuthenticated } from "@/lib/superadmin-guard";

export const dynamic = "force-dynamic";

/**
 * Validates whether the caller is either an authenticated local ADMIN
 * or the central SaaS Super Admin presenting valid credentials/signatures.
 */
async function authorizeSaaSAdmin(req: NextRequest) {
  // Check SaaS Hub signature if present
  const signature = req.headers.get("x-signature");
  const timestamp = req.headers.get("x-timestamp");
  const saasKey = req.headers.get("x-saas-key") || req.headers.get("x-license-key");

  if (signature && timestamp) {
    const rawBody = await req.clone().text().catch(() => "");
    if (verifyHubSignature(rawBody, signature, timestamp)) {
      return { authorized: true, source: "HUB_HMAC" };
    }
  }

  // Check direct matching secret
  const configuredSecret = process.env.SAAS_CLIENT_SECRET?.trim();
  const incomingSecret = req.headers.get("x-saas-secret")?.trim();
  if (configuredSecret && incomingSecret && configuredSecret === incomingSecret) {
    return { authorized: true, source: "SECRET_KEY" };
  }

  // Verify signed Super Admin session cookie (never trust Referer header)
  if (await isSuperAdminAuthenticated(req)) {
    return { authorized: true, source: "SUPERADMIN_SESSION" };
  }

  // Fallback to local session check (ADMIN role)
  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) {
    return { authorized: false, response: session };
  }

  return { authorized: true, source: "SESSION_ADMIN", user: session.user };
}

/**
 * GET /api/saas/ads
 * Returns current SaaS network ads, smart fallback status, and revenue metrics.
 */
export async function GET(req: NextRequest) {
  const auth = await authorizeSaaSAdmin(req);
  if (!auth.authorized) return auth.response;

  try {
    const force = req.nextUrl.searchParams.get("force") === "true";
    const config = await getSaaSAdsConfig(force);
    const metrics = calculateSaaSRevenue(config);

    return NextResponse.json({
      success: true,
      config,
      metrics,
      hubUrl: sanitizeHubUrl(process.env.SAAS_HUB_URL),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load SaaS ads" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/saas/ads
 * Allows creating, editing, toggling, or syncing SaaS Network Ads & Revenue settings.
 */
export async function POST(req: NextRequest) {
  const auth = await authorizeSaaSAdmin(req);
  if (!auth.authorized) return auth.response;

  try {
    const body = await req.json();
    const action = body?.action as string;

    const currentConfig = await getSaaSAdsConfig(true);

    if (action === "update_config") {
      const updated = await saveSaaSAdsConfig({
        enabled: body.enabled !== undefined ? Boolean(body.enabled) : currentConfig.enabled,
        fallbackEnabled: body.fallbackEnabled !== undefined ? Boolean(body.fallbackEnabled) : currentConfig.fallbackEnabled,
        defaultCpm: typeof body.defaultCpm === "number" ? body.defaultCpm : currentConfig.defaultCpm,
        defaultCpc: typeof body.defaultCpc === "number" ? body.defaultCpc : currentConfig.defaultCpc,
        revenueCurrency: body.revenueCurrency || currentConfig.revenueCurrency,
        globalAdSense: body.globalAdSense || currentConfig.globalAdSense,
      });

      return NextResponse.json({
        success: true,
        message: "SaaS ads configuration updated",
        config: updated,
        metrics: calculateSaaSRevenue(updated),
      });
    }

    if (action === "add_ad" || action === "create") {
      const adData = body?.ad as Partial<SaaSNetworkAd>;
      if (!adData || !adData.name || !adData.position) {
        return NextResponse.json({ success: false, error: "Name and position are required" }, { status: 400 });
      }

      const newAd: SaaSNetworkAd = {
        id: `saas-net-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        name: adData.name.trim(),
        position: adData.position.trim(),
        imageUrl: adData.imageUrl?.trim() || null,
        linkUrl: adData.linkUrl?.trim() || null,
        htmlContent: adData.htmlContent || null,
        bgColor: adData.bgColor || null,
        textColor: adData.textColor || null,
        active: adData.active !== undefined ? Boolean(adData.active) : true,
        cpmRate: typeof adData.cpmRate === "number" ? adData.cpmRate : currentConfig.defaultCpm,
        cpcRate: typeof adData.cpcRate === "number" ? adData.cpcRate : currentConfig.defaultCpc,
        revenueSharePct: typeof adData.revenueSharePct === "number" ? adData.revenueSharePct : 60,
        marketplaceEnabled: adData.marketplaceEnabled !== undefined ? Boolean(adData.marketplaceEnabled) : true,
        priority: typeof adData.priority === "number" ? adData.priority : 1,
        impressions: 0,
        clicks: 0,
        startDate: adData.startDate || null,
        endDate: adData.endDate || null,
        networkProvider: adData.networkProvider || "SaaS Direct",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const updated = await saveSaaSAdsConfig({
        ads: [newAd, ...currentConfig.ads],
      });

      return NextResponse.json({
        success: true,
        message: "SaaS Network Ad added successfully",
        ad: newAd,
        config: updated,
        metrics: calculateSaaSRevenue(updated),
      });
    }

    if (action === "edit_ad") {
      const adId = body?.adId as string;
      const adData = body?.ad as Partial<SaaSNetworkAd>;
      if (!adId || !adData) {
        return NextResponse.json({ success: false, error: "adId and ad updates are required" }, { status: 400 });
      }

      const updatedAds = currentConfig.ads.map((ad) => {
        if (ad.id === adId) {
          return {
            ...ad,
            ...adData,
            updatedAt: new Date().toISOString(),
          };
        }
        return ad;
      });

      const updated = await saveSaaSAdsConfig({ ads: updatedAds });

      return NextResponse.json({
        success: true,
        message: "SaaS Network Ad updated",
        config: updated,
        metrics: calculateSaaSRevenue(updated),
      });
    }

    if (action === "toggle_active") {
      const adId = body?.adId as string;
      const active = Boolean(body?.active);
      if (!adId) {
        return NextResponse.json({ success: false, error: "adId required" }, { status: 400 });
      }

      const updatedAds = currentConfig.ads.map((ad) => {
        if (ad.id === adId) {
          return { ...ad, active, updatedAt: new Date().toISOString() };
        }
        return ad;
      });

      const updated = await saveSaaSAdsConfig({ ads: updatedAds });
      return NextResponse.json({
        success: true,
        message: `Ad ${active ? "activated" : "deactivated"}`,
        config: updated,
        metrics: calculateSaaSRevenue(updated),
      });
    }

    if (action === "delete_ad") {
      const adId = body?.adId as string;
      if (!adId) {
        return NextResponse.json({ success: false, error: "adId required" }, { status: 400 });
      }

      const updatedAds = currentConfig.ads.filter((ad) => ad.id !== adId);
      const updated = await saveSaaSAdsConfig({ ads: updatedAds });

      return NextResponse.json({
        success: true,
        message: "SaaS Network Ad removed",
        config: updated,
        metrics: calculateSaaSRevenue(updated),
      });
    }

    if (action === "sync_hub") {
      const hubUrl = sanitizeHubUrl(process.env.SAAS_HUB_URL);
      const licenseKey = process.env.SAAS_LICENSE_KEY?.trim() || "";

      // Attempt to pull latest network ads campaign from the SaaS Hub
      try {
        const res = await fetch(`${hubUrl}/api/v1/network/ads`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "X-License-Key": licenseKey,
          },
          cache: "no-store",
        });

        if (res.ok) {
          const hubData = await res.json().catch(() => ({}));
          if (Array.isArray(hubData.ads)) {
            const updated = await saveSaaSAdsConfig({
              ads: hubData.ads,
              lastSyncedAt: new Date().toISOString(),
            });
            return NextResponse.json({
              success: true,
              message: `Synchronized ${hubData.ads.length} network ads from Central Hub`,
              config: updated,
              metrics: calculateSaaSRevenue(updated),
            });
          }
        }
      } catch (err: any) {
        console.warn("[SaaS Hub Ads Sync Error]:", err?.message);
      }

      // If hub is offline, return current config with note
      return NextResponse.json({
        success: true,
        message: "Hub sync checked (cached network ads remain active)",
        config: currentConfig,
        metrics: calculateSaaSRevenue(currentConfig),
      });
    }

    return NextResponse.json({ success: false, error: "Unknown action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to process request" },
      { status: 500 }
    );
  }
}
