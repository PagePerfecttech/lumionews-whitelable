import { headers } from "next/headers";
import { prisma } from "@rayalaseema/db";
import { isReservedPathSegment } from "./tenant-resolver";

export interface ResolvedRequestTenant {
  tenantId: string | null;
  slug: string | null;
  name: string | null;
  nameLocal: string | null;
  logoUrl: string | null;
  siteUrl: string;
  pathPrefix: string;
  isPlatformHost: boolean;
  isCustomDomain: boolean;
}

const PLATFORM_HOSTS = new Set([
  "newslinks.in",
  "www.newslinks.in",
  "newslink.in",
  "www.newslink.in",
]);

function extractSubdomainSlug(cleanHost: string): string | null {
  if (!cleanHost.endsWith(".newslinks.in")) return null;
  const sub = cleanHost.slice(0, -".newslinks.in".length);
  if (!sub || sub === "www" || sub === "cname" || sub === "app") return null;
  return sub;
}

function buildTenantResolution(
  tenant: { id: string; slug: string; name: string; nameLocal: string | null; logoUrl: string | null; customDomain: string | null },
  rawHost: string,
  proto: string,
  viaCustomDomain: boolean,
): ResolvedRequestTenant {
  const cleanHost = rawHost.toLowerCase().split(":")[0];
  const isLocal = cleanHost.includes("localhost") || cleanHost.startsWith("127.0.0.1");
  const isSubdomain = cleanHost.endsWith(".newslinks.in") && !PLATFORM_HOSTS.has(cleanHost);
  const pathPrefix = viaCustomDomain || isSubdomain ? "" : `/${tenant.slug}`;

  let siteUrl: string;
  if (viaCustomDomain && cleanHost) {
    siteUrl = `${proto}://${cleanHost}`;
  } else if (isSubdomain && cleanHost) {
    siteUrl = `https://${cleanHost}`;
  } else if (isLocal) {
    siteUrl = `http://${rawHost}/${tenant.slug}`;
  } else if (tenant.customDomain) {
    siteUrl = `https://${tenant.customDomain}`;
  } else {
    siteUrl = `https://newslinks.in/${tenant.slug}`;
  }

  return {
    tenantId: tenant.id,
    slug: tenant.slug,
    name: tenant.name,
    nameLocal: tenant.nameLocal,
    logoUrl: tenant.logoUrl,
    siteUrl,
    pathPrefix,
    isPlatformHost: false,
    isCustomDomain: viaCustomDomain || isSubdomain,
  };
}

/**
 * Authoritatively resolves the active tenant from request headers (`x-tenant-slug`,
 * `host`, custom domain, subdomain, or same-origin `referer` path on newslinks.in).
 * Safe on `.xml`, `.txt`, `manifest.json`, and `/api/*` routes.
 */
export async function resolveRequestTenant(explicitSlug?: string | null): Promise<ResolvedRequestTenant> {
  try {
    const h = await headers();
    const rawHost = (h.get("host") || "").toLowerCase();
    const hostNoPort = rawHost.split(":")[0];
    const cleanHost = hostNoPort.replace(/^www\./, "").replace(/^epaper\./, "");
    const proto = h.get("x-forwarded-proto") || "https";

    let headerSlug = explicitSlug || h.get("x-tenant-slug");
    const customDomainHeader = h.get("x-tenant-custom-domain");

    // 1. Resolve via subdomain (<slug>.newslinks.in)
    if (!headerSlug) {
      headerSlug = extractSubdomainSlug(cleanHost);
    }

    // 2. Fallback for same-origin client API fetches from newslinks.in/<slug>/...
    if (!headerSlug && (PLATFORM_HOSTS.has(hostNoPort) || hostNoPort === "localhost" || hostNoPort === "127.0.0.1")) {
      const ref = h.get("referer");
      if (ref) {
        try {
          const refUrl = new URL(ref);
          const refHost = refUrl.hostname.toLowerCase();
          if (refHost === hostNoPort || refHost === `www.${cleanHost}` || refHost === cleanHost) {
            const firstSeg = refUrl.pathname.split("/").filter(Boolean)[0]?.toLowerCase();
            if (firstSeg && !isReservedPathSegment(firstSeg)) {
              headerSlug = firstSeg;
            }
          }
        } catch {
          // ignore malformed referer
        }
      }
    }

    if (headerSlug) {
      const tenant = await prisma.tenant
        .findUnique({
          where: { slug: headerSlug.toLowerCase() },
          select: { id: true, slug: true, name: true, nameLocal: true, logoUrl: true, customDomain: true },
        })
        .catch(() => null);
      if (tenant) {
        return buildTenantResolution(tenant, rawHost, proto, Boolean(customDomainHeader));
      }
    }

    // 3. Resolve via custom domain Host lookup
    if (cleanHost && !PLATFORM_HOSTS.has(cleanHost) && !cleanHost.includes("localhost") && cleanHost !== "127.0.0.1") {
      const tenant = await prisma.tenant
        .findFirst({
          where: {
            customDomainVerified: true,
            OR: [{ customDomain: cleanHost }, { customDomain: `www.${cleanHost}` }],
          },
          select: { id: true, slug: true, name: true, nameLocal: true, logoUrl: true, customDomain: true },
        })
        .catch(() => null);
      if (tenant) {
        return buildTenantResolution(tenant, rawHost, proto, true);
      }
    }

    return {
      tenantId: null,
      slug: null,
      name: null,
      nameLocal: null,
      logoUrl: null,
      siteUrl: process.env.SITE_URL || "https://newslinks.in",
      pathPrefix: "",
      isPlatformHost: PLATFORM_HOSTS.has(hostNoPort),
      isCustomDomain: false,
    };
  } catch {
    return {
      tenantId: null,
      slug: null,
      name: null,
      nameLocal: null,
      logoUrl: null,
      siteUrl: process.env.SITE_URL || "https://newslinks.in",
      pathPrefix: "",
      isPlatformHost: false,
      isCustomDomain: false,
    };
  }
}

/**
 * Returns a strict Prisma tenant filter that NEVER leaks `{}` across tenants.
 */
export function getTenantContentWhere(reqTenant: ResolvedRequestTenant): { tenantId: string } | { tenantId: null } {
  return reqTenant.tenantId ? { tenantId: reqTenant.tenantId } : { tenantId: null };
}

/**
 * Builds an absolute canonical URL for a tenant public path without double-prefixing `/{slug}`.
 */
export function tenantCanonicalUrl(reqTenant: ResolvedRequestTenant, publicPath = "/"): string {
  const cleanBase = reqTenant.siteUrl.replace(/\/+$/, "");
  const cleanPath = publicPath === "/" ? "" : publicPath.startsWith("/") ? publicPath : `/${publicPath}`;
  const prefix = reqTenant.pathPrefix.replace(/\/+$/, "");
  if (prefix && cleanPath.startsWith(`${prefix}/`)) {
    return `${cleanBase}${cleanPath.slice(prefix.length)}`;
  }
  if (prefix && cleanPath === prefix) {
    return cleanBase;
  }
  return `${cleanBase}${cleanPath}`;
}

/**
 * Fast header-only tenant prefix (`/{slug}` or `""`) for Server Component redirects.
 */
export async function getServerTenantPrefix(): Promise<string> {
  const h = await headers();
  const slug = h.get("x-tenant-slug");
  const isCustomDomain = Boolean(h.get("x-tenant-custom-domain"));
  return slug && !isCustomDomain ? `/${slug}` : "";
}
