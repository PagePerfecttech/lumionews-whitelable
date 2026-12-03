
import { getPatchstackProtection, screenPatchstackResponse } from "../../patchstack.next";
import { prisma } from "@rayalaseema/db";
import { articleHref } from "@/lib/article-href";
import { getSiteConfig } from "@/lib/db-queries";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";

export const dynamic = "force-dynamic";

// Spec #4 D2 (#215) - Google News sitemap with the 48-hour freshness
// filter the Google News protocol expects. Articles older than 48h drop
// out automatically; Google News pulls the sitemap every few minutes
// and stale entries silently disappear. Cached for 60s - short enough
// that a freshly-published article shows up quickly but long enough
// that the Prisma query isn't hit on every crawler request.

const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const reqTenant = await resolveRequestTenant();
  const fortyEightHoursAgo = new Date(Date.now() - FORTY_EIGHT_HOURS_MS);
  let articles: any[] = [];
  if (!reqTenant.isPlatformHost) {
    try {
      articles = await prisma.content.findMany({
        where: {
          type: "ARTICLE",
          status: "PUBLISHED",
          deletedAt: null,
          publishedAt: { gte: fortyEightHoursAgo },
          indexTier: { not: "BRIEF" },
          ...getTenantContentWhere(reqTenant),
        },
        select: {
          id: true, slug: true, title: true, publishedAt: true, featuredImage: true,
          category: { select: { nameEn: true, slug: true } },
          constituency: { select: { slug: true, district: { select: { slug: true } } } },
        },
        orderBy: [{ indexTier: "asc" }, { publishedAt: "desc" }],
        take: 1000,
      });
    } catch {
      articles = [];
    }
  }

  const config = await getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any));
  const siteUrl = reqTenant.tenantId ? reqTenant.siteUrl : (config.site_url || process.env.SITE_URL || "https://newslinks.in");
  const brand = reqTenant.name || config.site_title || "NewsLinks";

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${articles.map((a) => `  <url>
    <loc>${siteUrl}${articleHref(a)}</loc>
    <news:news>
      <news:publication>
        <news:name>${escXml(brand)}</news:name>
        <news:language>te</news:language>
      </news:publication>
      <news:publication_date>${(a.publishedAt || new Date()).toISOString()}</news:publication_date>
      <news:title>${escXml(a.title)}</news:title>
      <news:keywords>${escXml(a.category?.nameEn || "")}</news:keywords>
    </news:news>${a.featuredImage ? `
    <image:image><image:loc>${escXml(a.featuredImage)}</image:loc><image:title>${escXml(a.title)}</image:title></image:image>` : ""}
  </url>`).join("\n")}
</urlset>`;

  return screenPatchstackResponse((new Response(xml, {
    headers: {
      "Content-Type": "application/xml",
      "Cache-Control": "public, max-age=60, s-maxage=60",
      Vary: "Host, x-tenant-slug, x-tenant-custom-domain",
    },
  })), psRequest, psProtection);
}

function escXml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
