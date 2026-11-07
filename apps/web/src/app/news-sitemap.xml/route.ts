import { prisma } from "@rayalaseema/db";
import { articleHref } from "@/lib/article-href";
import { getSiteConfig } from "@/lib/db-queries";
import { getTenantConfig } from "@rayalaseema/config";

// E4 (#223) - `revalidate` keeps news-sitemap fresh at the edge (60s)
// without hitting the DB on every Googlebot crawl.

export const revalidate = 60;

// Spec #4 D2 (#215) - Google News sitemap with the 48-hour freshness
// filter the Google News protocol expects. Articles older than 48h drop
// out automatically; Google News pulls the sitemap every few minutes
// and stale entries silently disappear. Cached for 60s - short enough
// that a freshly-published article shows up quickly but long enough
// that the Prisma query isn't hit on every crawler request.

const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;

export async function GET() {
  const fortyEightHoursAgo = new Date(Date.now() - FORTY_EIGHT_HOURS_MS);
  let articles: any[] = [];
  try {
    articles = await prisma.content.findMany({
      where: {
        type: "ARTICLE",
        status: "PUBLISHED",
        publishedAt: { gte: fortyEightHoursAgo },
        // Only index-competing tiers. BRIEF diary items are noindex and must
        // not be pitched to Google News.
        indexTier: { not: "BRIEF" },
      },
      select: {
        id: true, slug: true, title: true, publishedAt: true, featuredImage: true,
        category: { select: { nameEn: true, slug: true } },
        constituency: { select: { slug: true, district: { select: { slug: true } } } },
      },
      // FLAGSHIP first (enum declaration order), then newest - Google News
      // reads top-down, so the researched originals get seen even if it
      // truncates.
      orderBy: [{ indexTier: "asc" }, { publishedAt: "desc" }],
      // Google News sitemap spec hard-caps at 1000 entries. At our publish
      // volume the 48h window is well under that; the take is defence in
      // depth in case of a publish-burst.
      take: 1000,
    });
  } catch {
    articles = [];
  }

  const config = await getSiteConfig();
  const tenant = getTenantConfig();
  const siteUrl = config.site_url || process.env.SITE_URL || tenant.siteUrl || "https://example.com";
  const brand = config.site_title || tenant.name;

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

  return new Response(xml, {
    headers: { "Content-Type": "application/xml", "Cache-Control": "public, max-age=60, s-maxage=60" },
  });
}

function escXml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
