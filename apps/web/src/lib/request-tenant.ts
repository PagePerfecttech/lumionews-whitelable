import { headers } from "next/headers";
import { prisma } from "@rayalaseema/db";

export interface ResolvedRequestTenant {
  tenantId: string | null;
  slug: string | null;
  siteUrl: string;
  isPlatformHost: boolean;
}

const PLATFORM_HOSTS = new Set([
  "newslinks.in",
  "www.newslinks.in",
  "newslink.in",
  "www.newslink.in",
]);

/**
 * Resolves the active tenant from request headers (`x-tenant-slug` or `host`).
 * Works even on `.xml` / `.txt` routes that bypass Next.js middleware matcher.
 */
export async function resolveRequestTenant(explicitSlug?: string | null): Promise<ResolvedRequestTenant> {
  const h = await headers();
  const rawHost = (h.get("host") || "").toLowerCase().split(":")[0];
  const cleanHost = rawHost.replace(/^www\./, "").replace(/^epaper\./, "");
  const headerSlug = explicitSlug || h.get("x-tenant-slug");
  const proto = h.get("x-forwarded-proto") || "https";

  if (headerSlug) {
    const tenant = await prisma.tenant
      .findUnique({
        where: { slug: headerSlug },
        select: { id: true, slug: true, customDomain: true },
      })
      .catch(() => null);
    if (tenant) {
      const siteUrl = tenant.customDomain
        ? `https://${tenant.customDomain}`
        : rawHost && !PLATFORM_HOSTS.has(rawHost)
        ? `${proto}://${rawHost}`
        : `https://newslinks.in/${tenant.slug}`;
      return {
        tenantId: tenant.id,
        slug: tenant.slug,
        siteUrl,
        isPlatformHost: false,
      };
    }
  }

  if (cleanHost && !PLATFORM_HOSTS.has(cleanHost) && !cleanHost.includes("localhost")) {
    const tenant = await prisma.tenant
      .findFirst({
        where: {
          OR: [{ customDomain: cleanHost }, { customDomain: `www.${cleanHost}` }],
        },
        select: { id: true, slug: true, customDomain: true },
      })
      .catch(() => null);
    if (tenant) {
      return {
        tenantId: tenant.id,
        slug: tenant.slug,
        siteUrl: `https://${tenant.customDomain || cleanHost}`,
        isPlatformHost: false,
      };
    }
  }

  return {
    tenantId: null,
    slug: null,
    siteUrl: process.env.SITE_URL || "https://newslinks.in",
    isPlatformHost: PLATFORM_HOSTS.has(rawHost),
  };
}
