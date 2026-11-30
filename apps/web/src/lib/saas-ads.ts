import { prisma } from "@rayalaseema/db";

export interface SaaSNetworkAd {
  id: string;
  name: string;
  position: string; // LEADERBOARD, MOBILE_ANCHOR, BANNER_MID, SIDEBAR_SQUARE, SIDEBAR_TALL, IN_FEED, HEADER_LEADERBOARD
  imageUrl?: string | null;
  linkUrl?: string | null;
  htmlContent?: string | null;
  bgColor?: string | null;
  textColor?: string | null;
  active: boolean;
  cpmRate?: number; // In INR (e.g. 25.0 = ₹25 per 1,000 impressions)
  cpcRate?: number; // In INR (e.g. 2.0 = ₹2 per click)
  revenueSharePct?: number; // Publisher revenue share % (e.g. 60 = 60% to tenant, 40% to platform)
  marketplaceEnabled?: boolean; // Available in Tenant Central Ads Marketplace for 1-click import
  priority?: number;
  impressions: number;
  clicks: number;
  startDate?: string | null;
  endDate?: string | null;
  networkProvider?: string; // "SaaS Direct", "Google AdSense", "Affiliate Network"
  createdAt?: string;
  updatedAt?: string;
}

export interface SaaSGlobalAdSense {
  enabled: boolean;
  publisherId: string; // e.g. "ca-pub-9876543210123456"
  autoAds: boolean;
  headerSlotId?: string;
  mobileSlotId?: string;
}

export interface SaaSAdsConfig {
  enabled: boolean;
  fallbackEnabled: boolean; // When true, displays SaaS Network ad if tenant publisher hasn't filled slot
  revenueCurrency: string; // "INR" | "USD"
  defaultCpm: number; // ₹20
  defaultCpc: number; // ₹1.5
  globalAdSense: SaaSGlobalAdSense;
  ads: SaaSNetworkAd[];
  lastSyncedAt?: string;
}

export interface SaaSRevenueMetrics {
  totalImpressions: number;
  totalClicks: number;
  ctr: number; // percentage
  estimatedRevenue: number; // in currency units
  currency: string;
  activeAdsCount: number;
  breakdownByPosition: Record<string, { impressions: number; clicks: number; revenue: number }>;
}

const SAAS_ADS_KEY = "saas_network_ads_config";

// Default pre-configured sponsor campaigns to get started immediately
const DEFAULT_CONFIG: SaaSAdsConfig = {
  enabled: true,
  fallbackEnabled: true,
  revenueCurrency: "INR",
  defaultCpm: 25.0,
  defaultCpc: 2.0,
  globalAdSense: {
    enabled: false,
    publisherId: "",
    autoAds: false,
  },
  ads: [
    {
      id: "saas-net-lb-1",
      name: "SaaS Network Premium Leaderboard",
      position: "LEADERBOARD",
      imageUrl: "https://images.unsplash.com/photo-1557804506-669a67965ba0?w=1200&auto=format&fit=crop&q=80",
      linkUrl: "https://lumionews.in?ref=saas_network_masthead",
      htmlContent: null,
      active: true,
      cpmRate: 30.0,
      cpcRate: 2.5,
      impressions: 0,
      clicks: 0,
      networkProvider: "SaaS Direct",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: "saas-net-anchor-1",
      name: "SaaS Network Mobile Sticky Anchor",
      position: "MOBILE_ANCHOR",
      imageUrl: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=640&auto=format&fit=crop&q=80",
      linkUrl: "https://lumionews.in?ref=saas_network_mobile",
      htmlContent: null,
      active: true,
      cpmRate: 40.0,
      cpcRate: 3.0,
      impressions: 0,
      clicks: 0,
      networkProvider: "SaaS Direct",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ],
};

let memoryCache: { config: SaaSAdsConfig; ts: number } | null = null;
const CACHE_TTL_MS = 60 * 1000; // 1 minute in-memory cache

/**
 * Retrieves the SaaS Network Ads and revenue configuration.
 */
export async function getSaaSAdsConfig(force = false): Promise<SaaSAdsConfig> {
  if (!force && memoryCache && Date.now() - memoryCache.ts < CACHE_TTL_MS) {
    return memoryCache.config;
  }

  try {
    const record = await prisma.siteConfig.findFirst({
      where: { tenantId: null, key: SAAS_ADS_KEY },
    });

    if (record?.value) {
      const parsed = JSON.parse(record.value) as Partial<SaaSAdsConfig>;
      const merged: SaaSAdsConfig = {
        enabled: parsed.enabled ?? DEFAULT_CONFIG.enabled,
        fallbackEnabled: parsed.fallbackEnabled ?? DEFAULT_CONFIG.fallbackEnabled,
        revenueCurrency: parsed.revenueCurrency || DEFAULT_CONFIG.revenueCurrency,
        defaultCpm: parsed.defaultCpm ?? DEFAULT_CONFIG.defaultCpm,
        defaultCpc: parsed.defaultCpc ?? DEFAULT_CONFIG.defaultCpc,
        globalAdSense: {
          ...DEFAULT_CONFIG.globalAdSense,
          ...(parsed.globalAdSense || {}),
        },
        ads: Array.isArray(parsed.ads) ? parsed.ads : DEFAULT_CONFIG.ads,
        lastSyncedAt: parsed.lastSyncedAt,
      };
      memoryCache = { config: merged, ts: Date.now() };
      return merged;
    }
  } catch (err: any) {
    console.warn("[SaaS Ads] Failed to read config from SiteConfig:", err?.message);
  }

  memoryCache = { config: DEFAULT_CONFIG, ts: Date.now() };
  return DEFAULT_CONFIG;
}

/**
 * Saves or updates the SaaS Network Ads configuration.
 */
export async function saveSaaSAdsConfig(update: Partial<SaaSAdsConfig>): Promise<SaaSAdsConfig> {
  const current = await getSaaSAdsConfig(true);
  const updated: SaaSAdsConfig = {
    ...current,
    ...update,
    globalAdSense: {
      ...current.globalAdSense,
      ...(update.globalAdSense || {}),
    },
    ads: update.ads ? update.ads : current.ads,
    lastSyncedAt: new Date().toISOString(),
  };

  try {
    const existing = await prisma.siteConfig.findFirst({
      where: { tenantId: null, key: SAAS_ADS_KEY },
      select: { id: true },
    });
    if (existing) {
      await prisma.siteConfig.update({
        where: { id: existing.id },
        data: { value: JSON.stringify(updated) },
      });
    } else {
      await prisma.siteConfig.create({
        data: { tenantId: null, key: SAAS_ADS_KEY, value: JSON.stringify(updated) },
      });
    }
    memoryCache = { config: updated, ts: Date.now() };
  } catch (err: any) {
    console.error("[SaaS Ads] Failed to save config to SiteConfig:", err?.message);
    throw err;
  }

  return updated;
}

/**
 * Returns an active SaaS Network Ad for the given slot position.
 * Respects overall enabled status, fallbackEnabled flag, and date validity.
 */
export async function getSaaSAdForPosition(position: string): Promise<SaaSNetworkAd | null> {
  const config = await getSaaSAdsConfig();
  if (!config.enabled || !config.fallbackEnabled) {
    return null;
  }

  const now = new Date();
  const candidates = config.ads.filter((ad) => {
    if (!ad.active || ad.position !== position) return false;
    if (ad.startDate && new Date(ad.startDate) > now) return false;
    if (ad.endDate && new Date(ad.endDate) < now) return false;
    return true;
  });

  if (candidates.length === 0) {
    // If Google AdSense is enabled globally, generate an AdSense unit for this slot
    if (config.globalAdSense?.enabled && config.globalAdSense.publisherId) {
      const pubId = config.globalAdSense.publisherId.trim();
      const slotHtml = `
        <div class="saas-adsense-wrap" style="text-align:center;overflow:hidden;min-height:90px;display:flex;align-items:center;justify-content:center;">
          <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${pubId}" crossorigin="anonymous"></script>
          <ins class="adsbygoogle"
               style="display:block"
               data-ad-client="${pubId}"
               data-ad-slot="${position === "MOBILE_ANCHOR" ? (config.globalAdSense.mobileSlotId || "1234567890") : (config.globalAdSense.headerSlotId || "9876543210")}"
               data-ad-format="auto"
               data-full-width-responsive="true"></ins>
          <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
        </div>
      `;
      return {
        id: `saas-adsense-${position.toLowerCase()}`,
        name: `SaaS Google AdSense (${position})`,
        position,
        htmlContent: slotHtml,
        active: true,
        impressions: 0,
        clicks: 0,
        networkProvider: "Google AdSense",
      };
    }
    return null;
  }

  // If multiple candidates exist, pick one (round-robin / random for variety)
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  return chosen;
}

/**
 * Tracks an ad impression or click event for SaaS network ads.
 */
export async function trackSaaSAdEvent(adId: string, type: "impression" | "click"): Promise<void> {
  const config = await getSaaSAdsConfig(true);
  let changed = false;

  const updatedAds = config.ads.map((ad) => {
    if (ad.id === adId) {
      changed = true;
      return {
        ...ad,
        impressions: type === "impression" ? ad.impressions + 1 : ad.impressions,
        clicks: type === "click" ? ad.clicks + 1 : ad.clicks,
        updatedAt: new Date().toISOString(),
      };
    }
    return ad;
  });

  if (changed) {
    await saveSaaSAdsConfig({ ads: updatedAds });
  }
}

/**
 * Calculates revenue metrics across all SaaS network ads.
 */
export function calculateSaaSRevenue(config: SaaSAdsConfig): SaaSRevenueMetrics {
  let totalImpressions = 0;
  let totalClicks = 0;
  let estimatedRevenue = 0;
  const breakdown: Record<string, { impressions: number; clicks: number; revenue: number }> = {};

  for (const ad of config.ads) {
    const imp = ad.impressions || 0;
    const clk = ad.clicks || 0;
    const cpm = typeof ad.cpmRate === "number" ? ad.cpmRate : config.defaultCpm;
    const cpc = typeof ad.cpcRate === "number" ? ad.cpcRate : config.defaultCpc;

    const adRevenue = (imp / 1000) * cpm + clk * cpc;

    totalImpressions += imp;
    totalClicks += clk;
    estimatedRevenue += adRevenue;

    const pos = ad.position || "OTHER";
    if (!breakdown[pos]) {
      breakdown[pos] = { impressions: 0, clicks: 0, revenue: 0 };
    }
    breakdown[pos].impressions += imp;
    breakdown[pos].clicks += clk;
    breakdown[pos].revenue += adRevenue;
  }

  const ctr = totalImpressions > 0 ? (totalClicks / totalImpressions) * 100 : 0;

  return {
    totalImpressions,
    totalClicks,
    ctr: Number(ctr.toFixed(2)),
    estimatedRevenue: Number(estimatedRevenue.toFixed(2)),
    currency: config.revenueCurrency,
    activeAdsCount: config.ads.filter((a) => a.active).length,
    breakdownByPosition: breakdown,
  };
}
