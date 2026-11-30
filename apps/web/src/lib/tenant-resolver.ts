import { headers } from "next/headers";
import { prisma } from "@rayalaseema/db";

export interface TenantData {
  id: string;
  name: string;
  nameLocal?: string;
  slug: string;
  customDomain?: string | null;
  logoUrl?: string;
  faviconUrl?: string;
  primaryColor?: string;
  themeColor?: string;
  accentColor?: string;
  status: "ACTIVE" | "TRIAL" | "GRACE_PERIOD" | "SUSPENDED";
  planId: string;
  features?: {
    epaper?: boolean;
    mobileApi?: boolean;
    ads?: boolean;
    shortNews?: boolean;
    youtubeSync?: boolean;
  };
  onesignalAppId?: string;
  googleAdsenseId?: string;
}

// Built-in Seed Tenants for immediate out-of-the-box multi-tenancy
export const DEFAULT_TENANTS: Record<string, TenantData> = {
  acps: {
    id: "tenant_acps",
    name: "ACPS News",
    nameLocal: "ఏసీపీఎస్ న్యూస్",
    slug: "acps",
    customDomain: "acps.smsinfotek.in",
    logoUrl: "/branding/acps-logo.png",
    primaryColor: "#0284c7",
    themeColor: "#0f172a",
    accentColor: "#0ea5e9",
    status: "ACTIVE",
    planId: "bundle",
    features: { epaper: true, mobileApi: true, ads: true, shortNews: true, youtubeSync: true },
    onesignalAppId: process.env.ONESIGNAL_APP_ID || "b2f7f966-2e2e-4b17-a068-1930263f9da8",
  },
  arjunnews: {
    id: "tenant_arjunnews",
    name: "Arjun News",
    nameLocal: "అర్జున్ న్యూస్",
    slug: "arjunnews",
    customDomain: "arjunnews.in",
    logoUrl: "/branding/arjun-logo.png",
    primaryColor: "#d97706",
    themeColor: "#18181b",
    accentColor: "#f59e0b",
    status: "ACTIVE",
    planId: "pro",
    features: { epaper: true, mobileApi: true, ads: true, shortNews: true },
  },
  "rayalaseema-news": {
    id: "tenant_rayalaseema",
    name: "Rayalaseema News",
    nameLocal: "రాయలసీమ న్యూస్",
    slug: "rayalaseema-news",
    customDomain: "rayalaseemanews.com",
    primaryColor: "#C41E3A",
    themeColor: "#0F172A",
    accentColor: "#E11D48",
    status: "ACTIVE",
    planId: "pro",
    features: { epaper: true, mobileApi: true, ads: true, shortNews: true },
  },
};

/**
 * In-memory lookup map of custom domain -> tenant slug
 */
const DOMAIN_MAP: Record<string, string> = {
  "acps.smsinfotek.in": "acps",
  "arjunnews.in": "arjunnews",
  "www.arjunnews.in": "arjunnews",
  "rayalaseemanews.com": "rayalaseema-news",
  "www.rayalaseemanews.com": "rayalaseema-news",
};

/**
 * Reserved platform routes that should never be interpreted as tenant path slugs.
 */
const RESERVED_PATHS = new Set([
  "api", "admin", "superadmin", "setup", "install", "unlicensed", "suspended",
  "_next", "favicon.ico", "robots.txt", "sitemap.xml", "news-sitemap.xml",
  "sitemap-index.xml", "sitemap-sections.xml", "story-sitemap.xml", "video-sitemap.xml",
  "llms.txt", "manifest.json", "opengraph-image.png",
  "pricing", "terms", "privacy", "contact", "about", "refund-policy", "shipping-policy",
  "editorial-standards", "ethics-policy", "corrections-policy", "feedback-policy",
  "diversity-policy", "ownership", "grievance", "masthead", "mission",
  "login", "logout", "change-password", "profile", "reporter", "onboarding",
  "branding", "fonts", "uploads", "invoice", "epaper", "article", "video", "videos",
  "reel", "gallery", "cartoon", "story", "web-stories", "telugu-news", "news",
  "breaking-news", "latest-news-list", "tag", "category", "search", "district",
  "constituency", "archive", "page", "page-builder", "content", "rss",
  "cricket", "cinema", "gold-rate", "mandi-prices", "weather", "devotional",
  "horoscope", "results", "author", "verify",
  "ads", "polls", "live-tv", "advertise",
  "youtube", "trending", "profile-requests", "settings", "menu-builder",
  "epaper-templates", "audit-log", "api-status",
  // Common category & regional district slugs so bare platform paths never collide with tenants
  "politics", "andhra-pradesh", "telangana", "national", "world", "sports",
  "entertainment", "business", "tech", "education", "health", "crime", "spiritual",
  "kurnool", "nandyal", "ananthapuramu", "anantapur", "sri-sathya-sai",
  "kadapa", "ysr-kadapa", "annamayya", "tirupati", "chittoor",
]);

export function isReservedPathSegment(segment: string): boolean {
  return RESERVED_PATHS.has(segment.toLowerCase());
}

/**
 * Resolves tenant slug from domain or path
 */
export function resolveTenantSlug(host: string, pathname: string): {
  tenantSlug: string | null;
  isCustomDomain: boolean;
  isPlatformRoot: boolean;
} {
  const cleanHost = host.toLowerCase().split(":")[0].replace(/^www\./, "");
  const isPlatformHost =
    cleanHost === "newslinks.in" ||
    cleanHost === "newslink.in" ||
    cleanHost === "localhost" ||
    cleanHost === "127.0.0.1";

  // Case 1: Custom domain match (e.g. arjunnews.in or acps.smsinfotek.in)
  if (DOMAIN_MAP[cleanHost]) {
    return {
      tenantSlug: DOMAIN_MAP[cleanHost],
      isCustomDomain: true,
      isPlatformRoot: false,
    };
  }

  // Case 2: Subdomain match (e.g. arjunnews.newslinks.in)
  if (cleanHost.endsWith(".newslinks.in")) {
    const sub = cleanHost.replace(".newslinks.in", "");
    if (sub && sub !== "www" && sub !== "cname" && sub !== "app") {
      return {
        tenantSlug: sub,
        isCustomDomain: false,
        isPlatformRoot: false,
      };
    }
  }

  // Case 3: Primary platform host (newslinks.in or localhost)
  if (isPlatformHost) {
    const segments = pathname.split("/").filter(Boolean);
    const firstSegment = segments[0]?.toLowerCase();

    // Check if first segment is a tenant slug (static seed or any non-reserved path)
    if (firstSegment && !RESERVED_PATHS.has(firstSegment)) {
      return {
        tenantSlug: firstSegment,
        isCustomDomain: false,
        isPlatformRoot: false,
      };
    }

    return {
      tenantSlug: null,
      isCustomDomain: false,
      isPlatformRoot: true,
    };
  }

  // Case 4: Any other custom domain pointing to the server
  return {
    tenantSlug: null,
    isCustomDomain: true,
    isPlatformRoot: false,
  };
}

/**
 * Server-side helper to retrieve active Tenant data in Server Components or API routes
 */
export async function getActiveTenant(): Promise<TenantData> {
  try {
    const headerList = await headers();
    const slugHeader = headerList.get("x-tenant-slug");
    if (slugHeader) {
      if (DEFAULT_TENANTS[slugHeader]) {
        return DEFAULT_TENANTS[slugHeader];
      }

      // Query database for custom-created tenant
      const dbTenant = await prisma.tenant.findUnique({
        where: { slug: slugHeader },
      }).catch(() => null);

      if (dbTenant) {
        return {
          id: dbTenant.id,
          name: dbTenant.name,
          nameLocal: dbTenant.nameLocal || undefined,
          slug: dbTenant.slug,
          customDomain: dbTenant.customDomain,
          logoUrl: dbTenant.logoUrl || undefined,
          faviconUrl: dbTenant.faviconUrl || undefined,
          primaryColor: dbTenant.primaryColor,
          themeColor: dbTenant.themeColor,
          accentColor: dbTenant.accentColor,
          status: (dbTenant.status as any) || "ACTIVE",
          planId: dbTenant.planId,
          features: (dbTenant.features as any) || undefined,
          onesignalAppId: dbTenant.onesignalAppId || undefined,
          googleAdsenseId: dbTenant.googleAdsenseId || undefined,
        };
      }
    }

    const host = headerList.get("host") || "";
    const cleanHost = host.toLowerCase().split(":")[0].replace(/^www\./, "");
    if (DOMAIN_MAP[cleanHost] && DEFAULT_TENANTS[DOMAIN_MAP[cleanHost]]) {
      return DEFAULT_TENANTS[DOMAIN_MAP[cleanHost]];
    }

    // Check database by custom domain
    if (cleanHost && !cleanHost.includes("newslinks.in") && cleanHost !== "localhost" && cleanHost !== "127.0.0.1") {
      const dbTenant = await prisma.tenant.findFirst({
        where: {
          OR: [
            { customDomain: cleanHost },
            { customDomain: `www.${cleanHost}` },
          ],
        },
      }).catch(() => null);

      if (dbTenant) {
        return {
          id: dbTenant.id,
          name: dbTenant.name,
          nameLocal: dbTenant.nameLocal || undefined,
          slug: dbTenant.slug,
          customDomain: dbTenant.customDomain,
          logoUrl: dbTenant.logoUrl || undefined,
          faviconUrl: dbTenant.faviconUrl || undefined,
          primaryColor: dbTenant.primaryColor,
          themeColor: dbTenant.themeColor,
          accentColor: dbTenant.accentColor,
          status: (dbTenant.status as any) || "ACTIVE",
          planId: dbTenant.planId,
          features: (dbTenant.features as any) || undefined,
          onesignalAppId: dbTenant.onesignalAppId || undefined,
          googleAdsenseId: dbTenant.googleAdsenseId || undefined,
        };
      }
    }
  } catch {
    // If called outside request context (e.g. build time), return neutral fallback
  }

  return {
    id: "platform",
    name: "NewsLinks",
    nameLocal: "న్యూస్‌లింక్స్",
    slug: "platform",
    primaryColor: "#C41E3A",
    themeColor: "#0F172A",
    accentColor: "#E11D48",
    status: "ACTIVE",
    planId: "pro",
  };
}
