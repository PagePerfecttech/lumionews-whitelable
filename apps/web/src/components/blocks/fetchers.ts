// Page Builder (Spec #2) - per-block data fetchers.
//
// Each fetcher takes (config, pageContext) and returns the data props the
// matching React component expects. Fetchers query the unified Content table
// directly (Spec #1 #110 - Article/Video/etc. are dormant; reads go through
// Content). This file is intentionally separate from apps/web/src/lib/db-queries.ts
// so the page-builder layer can evolve independently from the legacy callers.

import { prisma, AdPosition } from "@rayalaseema/db";
import type { PageContext } from "./types";
import { categoryHref, normalizeCategoryHref } from "@/lib/category-href";
import { articleHref } from "@/lib/article-href";
import { ensureAllTeluguDistricts } from "@/lib/ensure-locations";
import { cardDateline, truncateSummary } from "@/lib/byline";
import type {
  aboveFoldConfig,
  adBannerMidConfig,
  adHeaderLeaderboardConfig,
  adInFeedBannerConfig,
  adLeaderboardConfig,
  categoryPairConfig,
  cinemaBandConfig,
  govtFeedConfig,
  latestNewsConfig,
  loopConfig,
  photoGalleryConfig,
  sectionBandConfig,
  videoSectionConfig,
  webStoriesConfig,
} from "@rayalaseema/db";
import type { z } from "zod";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";
import { tenantPublicHref } from "@/lib/tenant-links";

// --- Helpers ---

function teluguTimeAgoIso(d: Date | null | undefined): string | null {
  return d ? d.toISOString() : null;
}

function toAFArticle(c: {
  id: string;
  title: string;
  slug: string | null;
  summary: string | null;
  featuredImage: string | null;
  publishedAt: Date | null;
  category: { name: string; color: string | null; slug: string } | null;
  constituency?: { slug: string; name?: string | null; district: { slug: string; name?: string | null } } | null;
  desk?: { name: string | null } | null;
}) {
  return {
    id: c.id,
    title: c.title,
    slug: c.slug || "",
    summary: truncateSummary(c.summary),
    featuredImage: c.featuredImage,
    publishedAt: teluguTimeAgoIso(c.publishedAt),
    // Newspaper dateline - the place the story is from. Cards without one
    // read as wire copy; readers can't tell local reporting from syndicated.
    dateline: cardDateline(c),
    category: c.category
      ? { name: c.category.name, color: c.category.color || "#E01B1B", slug: c.category.slug }
      : { name: "", color: "#E01B1B", slug: "" },
    // articleHref() prefers constituency (geo URL) over category. Carrying it
    // here keeps homepage links canonical (no /telugu-news/<slug> -> 301 hop).
    constituency: c.constituency ?? null,
  };
}

function toBandArticle(c: {
  id: string;
  title: string;
  slug: string | null;
  summary: string | null;
  featuredImage: string | null;
  publishedAt?: Date | null;
  category: { name: string; slug?: string } | null;
  constituency?: { slug: string; name?: string | null; district: { slug: string; name?: string | null } } | null;
  desk?: { name: string | null } | null;
}) {
  return {
    id: c.id,
    title: c.title,
    slug: c.slug || "",
    summary: truncateSummary(c.summary),
    featuredImage: c.featuredImage,
    publishedAt: teluguTimeAgoIso(c.publishedAt ?? null),
    dateline: cardDateline(c),
    label: c.category?.name || null,
    // For articleHref() -> canonical /telugu-news/<category>/<slug> (or geo).
    category: c.category?.slug ? { slug: c.category.slug } : null,
    constituency: c.constituency ?? null,
  };
}

// --- Ads ---

// Positions the DB column (Prisma AdPosition enum) actually accepts. The
// page-builder Zod schema allows a value the enum doesn't yet have
// (HEADER_LEADERBOARD), so guard here: an unknown position returns no ads
// rather than throwing a Prisma validation error that 500s the whole page.
// Auto-heals if the value is later added to the enum.
const VALID_AD_POSITIONS = new Set<string>(Object.values(AdPosition));

export async function fetchAds(position: string) {
  if (!VALID_AD_POSITIONS.has(position)) return [];
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);
  const now = new Date();
  const ads = await prisma.ad.findMany({
    where: {
      active: true,
      position: position as AdPosition,
      ...tenantWhere,
      AND: [
        { OR: [{ startDate: null }, { startDate: { lte: now } }] },
        { OR: [{ endDate: null }, { endDate: { gte: now } }] },
      ],
    },
    orderBy: { createdAt: "desc" },
  });
  const mapped = ads.map((a) => ({
    id: a.id,
    position: a.position,
    htmlContent: a.htmlContent,
    imageUrl: a.imageUrl,
    linkUrl: a.linkUrl,
    name: a.name,
  }));

  // Revenue Fallback: if tenant hasn't filled this slot (and not on platform landing),
  // serve active Super Admin SaaS Network Ad for this position.
  if (mapped.length === 0 && !reqTenant.isPlatformHost) {
    try {
      const { getSaaSAdForPosition } = await import("@/lib/saas-ads");
      const netAd = await getSaaSAdForPosition(position);
      if (netAd) {
        mapped.push({
          id: netAd.id,
          position: netAd.position as AdPosition,
          htmlContent: netAd.htmlContent ?? null,
          imageUrl: netAd.imageUrl ?? null,
          linkUrl: netAd.linkUrl ?? null,
          name: netAd.name,
        });
      }
    } catch { }
  }

  return mapped;
}

export async function fetchAdHeaderLeaderboard(
  config: z.infer<typeof adHeaderLeaderboardConfig>,
) {
  return { ads: await fetchAds(config.position) };
}

export async function fetchAdBannerMid(config: z.infer<typeof adBannerMidConfig>) {
  return { ads: await fetchAds(config.position) };
}

export async function fetchAdLeaderboard(config: z.infer<typeof adLeaderboardConfig>) {
  return { ads: await fetchAds(config.position) };
}

export async function fetchAdInFeedBanner(config: z.infer<typeof adInFeedBannerConfig>) {
  return { ads: await fetchAds(config.position) };
}

// --- Tenant Filter Helper ---
async function resolveBlockTenantFilter(): Promise<{ tenant?: { slug: string } }> {
  try {
    const { headers } = await import("next/headers");
    const h = await headers();
    const slug = h.get("x-tenant-slug");
    if (slug) {
      return { tenant: { slug } };
    }
  } catch { }
  return {};
}

// --- AboveFold ---

export async function fetchAboveFold(
  config: z.infer<typeof aboveFoldConfig>,
  _ctx: PageContext,
) {
  const exclude = new Set(config.excludeCategories);
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);

  // Homepage freshness window (owner 2026-08-10): stories older than 24h are
  // hidden from the homepage instead of showing as stale news.
  const freshCutoff = new Date(Date.now() - 24 * 3600 * 1000);

  const pool = await prisma.content.findMany({
    where: { type: "ARTICLE", status: "PUBLISHED", deletedAt: null, publishedAt: { gte: freshCutoff }, ...tenantWhere },
    orderBy: { publishedAt: "desc" },
    take: 80,
    select: {
      id: true,
      title: true,
      slug: true,
      summary: true,
      featuredImage: true,
      publishedAt: true,
      featured: true,
      viewCount: true,
      category: { select: { name: true, slug: true, color: true } },
      constituency: { select: { slug: true, name: true, district: { select: { slug: true, name: true } } } },
      desk: { select: { name: true } },
    },
  });

  let filtered = pool.filter((c) => c.category && !exclude.has(c.category.slug));
  // Slow-news-day fallback: never render a blank above-fold. If nothing was
  // published in the last 24h, fall back to the most recent stories.
  if (filtered.length === 0) {
    const older = await prisma.content.findMany({
      where: { type: "ARTICLE", status: "PUBLISHED", deletedAt: null, ...tenantWhere },
      orderBy: { publishedAt: "desc" },
      take: 30,
      select: {
        id: true, title: true, slug: true, summary: true, featuredImage: true,
        publishedAt: true, featured: true, viewCount: true,
        category: { select: { name: true, slug: true, color: true } },
        constituency: { select: { slug: true, name: true, district: { select: { slug: true, name: true } } } },
        desk: { select: { name: true } },
      },
    });
    filtered = older.filter((c) => c.category && !exclude.has(c.category.slug));
  }
  // Hero carousel: all editor-"featured" stories, newest-first (pool is
  // ordered publishedAt desc), capped. Fall back to the single newest article
  // when nothing is featured, so the hero is never empty.
  const FEATURED_MAX = 12;
  let featuredSrc = filtered.filter((c) => c.featured).slice(0, FEATURED_MAX);
  if (featuredSrc.length === 0 && filtered[0]) featuredSrc = [filtered[0]];
  if (featuredSrc.length === 0) return null;

  const featured = featuredSrc.map(toAFArticle);
  const featuredIds = new Set(featuredSrc.map((c) => c.id));
  const latest = filtered
    .filter((c) => !featuredIds.has(c.id))
    .slice(0, config.latestCount)
    .map(toAFArticle);

  // Most-read: highest-viewed stories within the recent pool (trending now,
  // not all-time evergreen). Distinct ordering from `latest` (views vs
  // recency); rendered in the rail between the two ad slots.
  const mostRead = [...filtered]
    .sort((a, b) => (b.viewCount ?? 0) - (a.viewCount ?? 0))
    .slice(0, 5)
    .map(toAFArticle);

  let districts = await prisma.district.findMany({
    where: { active: true },
    orderBy: { sortOrder: "asc" },
    take: config.districtCount,
    select: { name: true, slug: true },
  });
  if (districts.length === 0) {
    await ensureAllTeluguDistricts().catch(() => {});
    districts = await prisma.district.findMany({
      where: { active: true },
      orderBy: { sortOrder: "asc" },
      take: config.districtCount,
      select: { name: true, slug: true },
    });
  }

const districtArticles = await Promise.all(
  districts.map(async (d) => {
    const arts = await prisma.content.findMany({
      where: {
        type: "ARTICLE",
        status: "PUBLISHED",
        deletedAt: null,
        ...tenantWhere,
        constituency: { district: { slug: d.slug } },
      },
      // Newest first; no freshness cutoff HERE. Most districts only get a
      // couple of constituency-tagged stories a day, so a hard 24h window
      // left cells at 1-3 items (owner 2026-08-10: wants 5 sub-headlines).
      // Fresh stories naturally sort to the top, and cards hide relative
      // timings past 24h, so older backfill doesn't read as stale.
      orderBy: { publishedAt: "desc" },
      // Lead card + 5 sub-headlines per district (owner 2026-08-10).
      take: 6,
      select: {
        id: true,
        title: true,
        slug: true,
        // Used by the district-grid lead card. Without these the UI was
        // falling through to /logo-icon.png placeholders even when the
        // article had a real featured image saved on Content.
        featuredImage: true,
        // articleHref() needs constituency.district.slug for the
        // /[district]/[constituency]/<slug>-<id8> canonical URL.
        constituency: { select: { slug: true, name: true, district: { select: { slug: true, name: true } } } },
        desk: { select: { name: true } },
      },
    });
    return {
      name: d.name,
      slug: d.slug,
      articles: arts.map((a) => ({
        id: a.id,
        title: a.title,
        slug: a.slug || "",
        featuredImage: a.featuredImage,
        constituency: a.constituency,
      })),
    };
  }),
);

const breakingRows = await prisma.content.findMany({
  where: { type: "BREAKING_NEWS", status: "PUBLISHED", deletedAt: null, ...tenantWhere },
  orderBy: { publishedAt: "desc" },
  take: 6,
  select: { id: true, title: true },
});

return {
  featured,
  districts: districtArticles
    .filter((d) => d.articles.length > 0)
    .sort((a, b) => b.articles.length - a.articles.length),
  breaking: breakingRows.map((b) => ({ id: b.id, text: b.title })),
  latest,
  mostRead,
  siteNameLocal: reqTenant.nameLocal || reqTenant.name,
};
}

// --- SectionBand ---

// Pull the latest published articles for one category slug (primary OR
// cross-listed), strictly scoped to the active tenant.
async function fetchBandCategoryArticles(slug: string, tenantWhere: { tenantId: string } | { tenantId: null }, tenantSlug?: string | null) {
  const candidates = tenantSlug ? [slug, `${tenantSlug}-${slug}`] : [slug];
  return prisma.content.findMany({
    where: {
      type: "ARTICLE",
      status: "PUBLISHED",
      deletedAt: null,
      ...tenantWhere,
      OR: [
        { category: { slug: { in: candidates } } },
        { additionalCategories: { some: { category: { slug: { in: candidates } } } } },
      ],
    },
    orderBy: { publishedAt: "desc" },
    take: 30,
    select: {
      id: true,
      title: true,
      slug: true,
      summary: true,
      featuredImage: true,
      publishedAt: true,
      viewCount: true,
      category: { select: { name: true, slug: true } },
      constituency: { select: { slug: true, name: true, district: { select: { slug: true, name: true } } } },
      desk: { select: { name: true } },
    },
  });
}

type BandArt = Awaited<ReturnType<typeof fetchBandCategoryArticles>>[number];

// Headline-only links that fill the lead text column's dead space (the lead
// image is 16:10 and much taller than title + dek alone). Distinct from grid
// and trending so the same story never appears twice in one band.
const BAND_MORE_COUNT = 4;

// Slice a category's articles into the band's lead + grid + trending panel.
function buildBandPanel(
  arts: BandArt[],
  config: z.infer<typeof sectionBandConfig>,
) {
  const lead = arts[0] ? toBandArticle(arts[0]) : null;
  const grid = arts.slice(1, 1 + config.gridCount).map(toBandArticle);
  const more = arts
    .slice(1 + config.gridCount, 1 + config.gridCount + BAND_MORE_COUNT)
    .map((a) => ({
      id: a.id,
      title: a.title,
      slug: a.slug || "",
      category: a.category?.slug ? { slug: a.category.slug } : null,
      constituency: a.constituency ?? null,
    }));
  const trending = [...arts]
    .sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0))
    .slice(0, config.trendingCount)
    .map((a) => ({
      id: a.id,
      title: a.title,
      slug: a.slug || "",
      publishedAt: a.publishedAt?.toISOString() || null,
      category: a.category?.slug ? { slug: a.category.slug } : null,
      constituency: a.constituency ?? null,
    }));
  return { lead, grid, more, trending };
}

// A tab filters the band to a category. The slug comes from the explicit
// `categorySlug` field or is parsed from a `/category/<slug>` href.
function tabCategorySlug(tab: { href: string; categorySlug?: string }): string | null {
  if (tab.categorySlug) return tab.categorySlug;
  const m = tab.href.match(/^\/category\/([^/?#]+)/);
  return m ? m[1] : null;
}

export async function fetchSectionBand(
  config: z.infer<typeof sectionBandConfig>,
  ctx: PageContext,
) {
  // Pass-through mode: when the config omits brand / brandHref / categorySlug
  // the block reads them from the page context (Standard Category template).
  const slug = config.categorySlug || ctx.categorySlug;
  if (!slug) return null;

  // Every distinct category the band needs: its own + one per filter tab.
  // A tab whose slug matches the band's own category has nothing to filter,
  // so it stays a plain navigation link (no panel fetched).
  const tabSlugs = config.tabs.map(tabCategorySlug);
  const extraSlugs = Array.from(
    new Set(tabSlugs.filter((s): s is string => Boolean(s) && s !== slug)),
  );

  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);
  const candidates = reqTenant.slug ? [slug, `${reqTenant.slug}-${slug}`] : [slug];

  const [defaultArts, cat, ...extraArts] = await Promise.all([
    fetchBandCategoryArticles(slug, tenantWhere, reqTenant.slug),
    config.brand ? Promise.resolve(null) : prisma.category.findFirst({ where: { slug: { in: candidates }, ...tenantWhere }, select: { name: true } }),
    ...extraSlugs.map((s) => fetchBandCategoryArticles(s, tenantWhere, reqTenant.slug)),
  ]);

  const brand = config.brand || cat?.name || slug;
  // brandHref may be persisted as a legacy "/category/<slug>" in the DB config;
  // normalize it (and tab hrefs below) to the bare slug.
  const brandHref = config.brandHref ? normalizeCategoryHref(config.brandHref) : categoryHref(slug);

  // Map extra category slug → its fetched articles for tab-panel assembly.
  const artsBySlug = new Map<string, BandArt[]>();
  extraSlugs.forEach((s, i) => artsBySlug.set(s, extraArts[i]));

  // A tab pointing at a *distinct* category becomes an in-place filter - even
  // when that category is empty, so the band can show an "empty" state instead
  // of navigating away (panel.lead === null signals empty to SectionBand). A
  // tab whose slug matches the band's own category has nothing to filter, so it
  // degrades to a plain link (panel: null).
  const tabs = config.tabs.map((t, i) => {
    const tslug = tabSlugs[i];
    const isDistinct = Boolean(tslug) && tslug !== slug;
    const panel = isDistinct ? buildBandPanel(artsBySlug.get(tslug!) ?? [], config) : null;
    return { label: t.label, href: normalizeCategoryHref(t.href), panel };
  });

  let cartoon: { title: string; caption: string; image: string; date: string } | null = null;
  if (config.showCartoon) {
    const c = await prisma.content.findFirst({
      where: { type: "CARTOON", status: "PUBLISHED", deletedAt: null, ...tenantWhere },
      orderBy: { publishedAt: "desc" },
      select: { title: true, featuredImage: true, payload: true, publishedAt: true },
    });
    if (c && c.featuredImage) {
      cartoon = {
        title: c.title,
        caption: (c.payload as any)?.caption || "",
        image: c.featuredImage,
        date: c.publishedAt ? new Date(c.publishedAt).toLocaleDateString("te-IN") : "",
      };
    }
  }

  const defaultPanel = buildBandPanel(defaultArts, config);
  if (!defaultPanel.lead) {
    // If no articles exist for this specific slug, fall back to top published articles so section doesn't collapse
    const fallbackArts = await prisma.content.findMany({
      where: { type: "ARTICLE", status: "PUBLISHED", deletedAt: null, ...tenantWhere },
      orderBy: { publishedAt: "desc" },
      take: 20,
      select: {
        id: true,
        title: true,
        slug: true,
        summary: true,
        featuredImage: true,
        publishedAt: true,
        viewCount: true,
        category: { select: { name: true, slug: true } },
        constituency: { select: { slug: true, name: true, district: { select: { slug: true, name: true } } } },
        desk: { select: { name: true } },
      },
    });
    if (fallbackArts.length > 0) {
      const fallbackPanel = buildBandPanel(fallbackArts, config);
      return {
        brand,
        brandHref,
        tabs,
        lead: fallbackPanel.lead,
        grid: fallbackPanel.grid,
        more: fallbackPanel.more,
        trending: fallbackPanel.trending,
        cartoon,
      };
    }
    return null;
  }

  return {
    brand,
    brandHref,
    tabs,
    lead: defaultPanel.lead,
    grid: defaultPanel.grid,
    more: defaultPanel.more,
    trending: defaultPanel.trending,
    cartoon,
  };
}

// --- CinemaBand ---

// Cinema sub-genre tabs → the category each one filters to. Mirrors the tabs
// hardcoded in CinemaBand and the /cinema page. `href` is the no-JS / SEO
// fallback target; `slug` drives the in-place filter panel.
const CINEMA_TABS: { key: string; label: string; slug: string; href: string }[] = [
  { key: "tollywood", label: "టాలీవుడ్", slug: "tollywood", href: "/cinema?t=tollywood" },
  { key: "bollywood", label: "బాలీవుడ్", slug: "bollywood", href: "/cinema?t=bollywood" },
  { key: "hollywood", label: "హాలీవుడ్", slug: "hollywood", href: "/cinema?t=hollywood" },
  { key: "tv", label: "టీవీ", slug: "tv", href: "/cinema?t=tv" },
  { key: "reviews", label: "రివ్యూలు", slug: "movie-reviews", href: "/cinema?t=reviews" },
];

export async function fetchCinemaBand(
  config: z.infer<typeof cinemaBandConfig>,
  _ctx: PageContext,
) {
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);
  const baseCinemaSlugs = [
    "entertainment",
    "cinema",
    "movie-reviews",
    "tollywood",
    "bollywood",
    "hollywood",
    "ott",
    "south-cinema",
  ];
  const candidateCinemaSlugs = reqTenant.slug
    ? [...baseCinemaSlugs, ...baseCinemaSlugs.map((s) => `${reqTenant.slug}-${s}`)]
    : baseCinemaSlugs;

  const [pool, ...tabArts] = await Promise.all([
    prisma.content.findMany({
      where: {
        type: "ARTICLE",
        status: "PUBLISHED",
        deletedAt: null,
        ...tenantWhere,
        category: {
          slug: {
            in: candidateCinemaSlugs,
          },
        },
      },
      orderBy: { publishedAt: "desc" },
      take: 30,
      select: {
        id: true,
        title: true,
        slug: true,
        summary: true,
        featuredImage: true,
        payload: true,
        category: { select: { name: true, slug: true } },
      },
    }),
    ...CINEMA_TABS.map((t) => fetchBandCategoryArticles(t.slug, tenantWhere, reqTenant.slug)),
  ]);
  if (!pool[0]) return null;

  const reviewsSrc = pool.filter((c) => c.category?.slug === "movie-reviews");

  // Each tab is an in-place filter panel (lead + grid). When its category is
  // empty, panel.lead is null - CinemaBand shows an "empty" state in place
  // rather than navigating away.
  // Same headline-only filler as SectionBand (see BAND_MORE_COUNT).
  const cinemaMore = (arts: { id: string; title: string; slug: string | null; category: { slug?: string } | null; constituency?: unknown }[]) =>
    arts.slice(1 + config.gridCount, 1 + config.gridCount + BAND_MORE_COUNT).map((a) => ({
      id: a.id,
      title: a.title,
      slug: a.slug || "",
      category: a.category?.slug ? { slug: a.category.slug } : null,
      constituency: (a.constituency as null) ?? null,
    }));

  const tabs = CINEMA_TABS.map((t, i) => {
    const arts = tabArts[i];
    const panel = {
      lead: arts[0] ? toBandArticle(arts[0]) : null,
      grid: arts.slice(1, 1 + config.gridCount).map(toBandArticle),
      more: cinemaMore(arts),
    };
    return { label: t.label, href: t.href, panel };
  });

  return {
    lead: toBandArticle(pool[0]),
    grid: pool.slice(1, 1 + config.gridCount).map(toBandArticle),
    more: cinemaMore(pool),
    tabs,
    reviews: reviewsSrc.slice(0, config.reviewsCount).map((c) => {
      const p = (c.payload as Record<string, unknown> | null) || {};
      return {
        id: c.id,
        title: c.title,
        slug: c.slug || "",
        reviewerName: typeof p.reviewerName === "string" ? p.reviewerName : null,
        rating: typeof p.rating === "number" ? p.rating : null,
      };
    }),
  };
}

// --- VideoSection ---

export async function fetchLoopItems(
  config: z.infer<typeof loopConfig>,
): Promise<import("./types").LoopItem[]> {
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);
  const rows = await prisma.content.findMany({
    where: {
      type: "ARTICLE",
      status: "PUBLISHED",
      deletedAt: null,
      ...tenantWhere,
      ...(config.categorySlug ? { category: { slug: config.categorySlug } } : {}),
    },
    orderBy: { publishedAt: "desc" },
    take: config.count,
    select: {
      id: true,
      title: true,
      summary: true,
      slug: true,
      featuredImage: true,
      publishedAt: true,
      category: { select: { name: true, slug: true } },
      constituency: { select: { slug: true, name: true, district: { select: { slug: true, name: true } } } },
      desk: { select: { name: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    summary: r.summary,
    featuredImage: r.featuredImage,
    publishedAtIso: r.publishedAt ? r.publishedAt.toISOString() : null,
    categoryName: r.category?.name ?? null,
    href: tenantPublicHref(articleHref(r as never), reqTenant.pathPrefix),
  }));
}

export async function fetchLatestNews(
  config: z.infer<typeof latestNewsConfig>,
  _ctx: PageContext,
) {
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);
  const rows = await prisma.content.findMany({
    where: {
      type: "ARTICLE",
      status: "PUBLISHED",
      deletedAt: null,
      ...tenantWhere,
      ...(config.categorySlug ? { category: { slug: config.categorySlug } } : {}),
    },
    orderBy: { publishedAt: "desc" },
    take: config.count,
    select: {
      id: true,
      title: true,
      slug: true,
      featuredImage: true,
      publishedAt: true,
      category: { select: { name: true, slug: true } },
      constituency: { select: { slug: true, name: true, district: { select: { slug: true, name: true } } } },
      desk: { select: { name: true } },
    },
  });
  return {
    articles: rows.map((r) => ({
      id: r.id,
      title: r.title,
      href: tenantPublicHref(articleHref(r as never), reqTenant.pathPrefix),
      featuredImage: r.featuredImage,
      categoryName: r.category?.name ?? null,
      publishedAtIso: r.publishedAt ? r.publishedAt.toISOString() : null,
    })),
  };
}

export async function fetchVideoSection(
  config: z.infer<typeof videoSectionConfig>,
  _ctx: PageContext,
) {
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);
  const rows = await prisma.content.findMany({
    where: {
      type: "VIDEO",
      status: "PUBLISHED",
      deletedAt: null,
      ...tenantWhere,
      ...(config.featuredOnly ? { featured: true } : {}),
    },
    orderBy: { publishedAt: "desc" },
    take: config.count,
    select: {
      id: true,
      title: true,
      slug: true,
      featuredImage: true,
      payload: true,
      viewCount: true,
      category: { select: { name: true } },
    },
  });
  return {
    videos: rows.map((r) => {
      const p = (r.payload as Record<string, unknown> | null) || {};
      const seconds = typeof p.duration === "number" ? p.duration : 0;
      const mm = Math.floor(seconds / 60);
      const ss = String(seconds % 60).padStart(2, "0");
      return {
        id: r.id,
        title: r.title,
        slug: r.slug || "",
        thumbnail: (p.thumbnailUrl as string) || r.featuredImage || "",
        videoUrl: (p.videoUrl as string) || null,
        duration: seconds > 0 ? `${mm}:${ss}` : null,
        views: r.viewCount,
        category: r.category?.name || null,
      };
    }),
  };
}

// --- CategoryPair ---

export async function fetchCategoryPair(
  config: z.infer<typeof categoryPairConfig>,
  _ctx: PageContext,
) {
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);
  const columns = await Promise.all(
    config.columns.map(async (col) => {
      const candidates = reqTenant.slug ? [col.slug, `${reqTenant.slug}-${col.slug}`] : [col.slug];
      const arts = await prisma.content.findMany({
        where: {
          type: "ARTICLE",
          status: "PUBLISHED",
          deletedAt: null,
          ...tenantWhere,
          // Primary OR cross-listed (see comment in fetchSectionBand).
          OR: [
            { category: { slug: { in: candidates } } },
            { additionalCategories: { some: { category: { slug: { in: candidates } } } } },
          ],
        },
        orderBy: { publishedAt: "desc" },
        take: col.leadCount + col.itemsCount,
        select: {
          id: true,
          title: true,
          slug: true,
          summary: true,
          featuredImage: true,
          // article's OWN primary category (not col.slug, which may be a
          // cross-listed match) + constituency, so links are canonical.
          category: { select: { slug: true } },
          constituency: { select: { slug: true, name: true, district: { select: { slug: true, name: true } } } },
          desk: { select: { name: true } },
        },
      });
      const toCol = (a: typeof arts[number]) => ({
        id: a.id,
        title: a.title,
        slug: a.slug || "",
        summary: a.summary,
        featuredImage: a.featuredImage,
        category: a.category?.slug ? { slug: a.category.slug } : null,
        constituency: a.constituency ?? null,
      });
      if (!arts[0]) return null;
      return {
        title: col.title,
        slug: col.slug,
        lead: toCol(arts[0]),
        items: arts.slice(col.leadCount, col.leadCount + col.itemsCount).map(toCol),
      };
    }),
  );
  return { columns: columns.filter((c): c is NonNullable<typeof c> => c !== null) };
}

// --- WebStories ---

export async function fetchWebStories(
  config: z.infer<typeof webStoriesConfig>,
  _ctx: PageContext,
) {
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);
  const rows = await prisma.content.findMany({
    where: { type: "WEB_STORY", status: "PUBLISHED", deletedAt: null, ...tenantWhere },
    orderBy: { publishedAt: "desc" },
    take: config.count,
    select: {
      id: true,
      title: true,
      featuredImage: true,
      category: { select: { slug: true } },
    },
  });
  return {
    items: rows.map((r) => ({
      id: r.id,
      title: r.title,
      image: r.featuredImage || "",
      category: r.category?.slug || "",
    })),
  };
}

// --- PhotoGallery ---

// --- Market widgets ---

// Market widgets: all three blocks share one server fetch (market-data.ts
// dedupes concurrent calls onto a single in-flight promise, and serves from
// its TTL cache thereafter). Returning null lets hideWhenEmpty drop the
// block — no dummy numbers, ever.
export async function fetchMarketTicker() {
  const { getMarketData } = await import("@/lib/market-data");
  const data = await getMarketData();
  return data ? { data } : null;
}
export const fetchCurrencyCard = fetchMarketTicker;
export const fetchGoldSilverCard = fetchMarketTicker;

// --- GovtFeed ---

// PIB/RBI/SEBI-tagged articles (Task 6 import pipeline creates these tags).
// No dummy fallback: an empty result returns null so hideWhenEmpty drops the
// block rather than rendering an empty shell.
const GOVT_TAG_SLUGS = ["pib", "rbi", "sebi"];

export async function fetchGovtFeed(config: z.infer<typeof govtFeedConfig>) {
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);
  const items = await prisma.content.findMany({
    where: {
      type: "ARTICLE",
      status: "PUBLISHED",
      deletedAt: null,
      ...tenantWhere,
      tags: { some: { tag: { slug: { in: GOVT_TAG_SLUGS } } } },
    },
    orderBy: { publishedAt: "desc" },
    take: config.count ?? 6,
    select: {
      id: true,
      title: true,
      slug: true,
      publishedAt: true,
      category: { select: { slug: true } },
      tags: { select: { tag: { select: { slug: true } } } },
    },
  });
  if (!items.length) return null;
  return {
    items: items.map((c) => ({
      id: c.id,
      title: c.title,
      href: tenantPublicHref(articleHref({ slug: c.slug, category: c.category }), reqTenant.pathPrefix),
      publishedAt: teluguTimeAgoIso(c.publishedAt),
      tag: c.tags.map((t) => t.tag.slug).find((s) => GOVT_TAG_SLUGS.includes(s)) ?? "",
    })),
  };
}

export async function fetchPhotoGallery(
  config: z.infer<typeof photoGalleryConfig>,
  _ctx: PageContext,
) {
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);
  const rows = await prisma.content.findMany({
    where: { type: "PHOTO_GALLERY", status: "PUBLISHED", deletedAt: null, ...tenantWhere },
    orderBy: { publishedAt: "desc" },
    take: config.count,
    select: { id: true, slug: true, title: true, featuredImage: true, payload: true },
  });
  return {
    photos: rows.map((r) => {
      const p = (r.payload as Record<string, unknown> | null) || {};
      const photos = Array.isArray(p.photos) ? (p.photos as unknown[]) : [];
      return {
        id: r.id,
        slug: r.slug,
        title: r.title,
        image: r.featuredImage || "",
        count: photos.length,
      };
    }),
  };
}
