
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError } from "@/lib/api-utils";
import { runPipeline } from "@/lib/ai/pipeline";
import { AIContentFilterError } from "@/lib/ai/client";
import {
  ArticleBlockedByFilter,
  RawArticle,
  generateSlug,
  importOneArticle,
  loadImportPrelude,
} from "@/lib/news-import";
import { cleanHeadline } from "@/lib/slug";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Resolve NewsData / NewsAPI keys across all possible env variable aliases
const NEWSDATA_KEY =
  process.env.NEWSDATA_API_KEY ||
  process.env.NEWS_API_KEY ||
  process.env.news_api_key ||
  process.env.NEWSDATA_KEY ||
  process.env.NEWS_DATA_API_KEY ||
  process.env.NEWSDATAIO_API_KEY;

const AZURE_ENDPOINT = process.env.AZURE_OPENAI_ENDPOINT || "";
const AZURE_KEY = process.env.AZURE_OPENAI_KEY || "";
const AZURE_DEPLOYMENT = process.env.AZURE_OPENAI_DEPLOYMENT || "gpt51";
const AZURE_VERSION = process.env.AZURE_OPENAI_API_VERSION || "2024-10-21";

// Category → search query mapping (Telugu news focus)
const categoryQueries: Record<string, { q: string; newsCategory?: string }> = {
  "politics": { q: "Andhra Pradesh politics OR Telangana politics OR AP CM", newsCategory: "politics" },
  "crime": { q: "Andhra Pradesh crime OR Telangana crime OR police news", newsCategory: "crime" },
  "sports": { q: "IPL OR cricket India OR Telugu sports news", newsCategory: "sports" },
  "business": { q: "Andhra Pradesh business OR India economy OR stock market", newsCategory: "business" },
  "entertainment": { q: "Telugu cinema OR Tollywood OR Telugu movie", newsCategory: "entertainment" },
  "education": { q: "AP education OR Telangana education OR exam results OR EAMCET", newsCategory: "education" },
  "agriculture": { q: "Andhra Pradesh agriculture OR farming OR mandi prices AP", newsCategory: "food" },
  "national": { q: "India national news", newsCategory: "politics" },
  "international": { q: "world news international", newsCategory: "world" },
  "technology": { q: "technology India OR AI OR smartphone", newsCategory: "technology" },
  "health": { q: "health India OR medical OR hospital Andhra Pradesh", newsCategory: "health" },
  "district-news": { q: "Kurnool OR Anantapur OR Kadapa OR Tirupati OR Hyderabad OR Vijayawada" },
  "devotional": { q: "Hindu temple India OR Tirupati OR pilgrimage Andhra" },
  "jobs": { q: "government jobs India OR UPSC OR AP jobs recruitment" },
  "movie-reviews": { q: "Telugu movie OR Tollywood review", newsCategory: "entertainment" },
  "exam-results": { q: "exam results India OR university results", newsCategory: "education" },
  "nri": { q: "Telugu NRI OR Indians USA OR Indian abroad", newsCategory: "world" },
  "navyaseema": { q: "Andhra Pradesh development OR Rayalaseema development OR new projects AP" },
  "real-estate": { q: "real estate Andhra Pradesh OR Hyderabad property prices" },
  "editorial": { q: "India analysis opinion OR Indian politics analysis" },
  "rasi-phalalu": { q: "horoscope today OR zodiac OR astrology prediction" },
  "weather": { q: "Andhra Pradesh weather forecast OR Telangana weather OR cyclone" },
  "tollywood": { q: "Tollywood OR Telugu cinema OR Telugu movie OR Telugu film", newsCategory: "entertainment" },
  "bollywood": { q: "Bollywood OR Hindi cinema OR Hindi movie", newsCategory: "entertainment" },
  "hollywood": { q: "Hollywood OR English movie", newsCategory: "entertainment" },
  "south-cinema": { q: "South Indian cinema OR Tamil movie OR Telugu movie", newsCategory: "entertainment" },
  "ott": { q: "OTT OR Netflix OR Amazon Prime Telugu OR web series", newsCategory: "entertainment" },
  "tv": { q: "television OR TV serial Telugu OR reality show", newsCategory: "entertainment" },
  "cricket": { q: "cricket OR India cricket OR Test match OR IPL", newsCategory: "sports" },
  "ipl": { q: "IPL OR Indian Premier League OR cricket league", newsCategory: "sports" },
  "market": { q: "stock market OR Sensex OR Nifty OR share market India", newsCategory: "business" },
  "economy": { q: "India economy OR GDP OR inflation OR RBI", newsCategory: "business" },
  "corporate": { q: "corporate India OR company results OR business deal", newsCategory: "business" },
  "personal-finance": { q: "personal finance OR mutual funds OR income tax India", newsCategory: "business" },
  "automobile": { q: "car launch India OR electric vehicle India", newsCategory: "business" },
  "andhra-pradesh": { q: "Andhra Pradesh OR Amaravati OR AP government OR Chandrababu OR Jagan", newsCategory: "politics" },
  "telangana": { q: "Telangana OR Hyderabad OR Telangana government OR Revanth Reddy", newsCategory: "politics" },
  "lifestyle": { q: "lifestyle OR fashion OR wellness OR health tips", newsCategory: "lifestyle" },
  "vasundhara": { q: "women OR women empowerment OR fashion OR wellness", newsCategory: "lifestyle" },
  "recipes": { q: "Andhra recipe OR Telugu cooking OR South Indian food", newsCategory: "food" },
  "rayalaseema-ruchulu": { q: "Rayalaseema food OR Andhra cuisine OR Telugu dishes", newsCategory: "food" },
  "youth": { q: "youth OR students OR campus OR career competitive exams", newsCategory: "education" },
  "social-media": { q: "social media OR viral OR YouTube OR trending Telugu", newsCategory: "technology" },
};

function getCategoryConfig(catSlug: string): { q: string; newsCategory?: string } {
  if (categoryQueries[catSlug]) return categoryQueries[catSlug];
  if (catSlug.startsWith("district-")) {
    const raw = catSlug.replace(/^district-/, "").replace(/-/g, " ");
    return { q: `${raw} news Telugu OR Andhra Pradesh OR Telangana` };
  }
  return { q: `${catSlug.replace(/-/g, " ")} Telugu news` };
}

/**
 * High-performance, zero-key Google News RSS extractor.
 * Operates without API keys or quotas. Returns well-formed RawArticle objects.
 */
async function fetchGoogleNewsRss(query: string, language: string = "te"): Promise<RawArticle[]> {
  const hl = language.startsWith("te") ? "te" : "en-IN";
  const ceid = language.startsWith("te") ? "IN:te" : "IN:en";
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=${hl}&gl=IN&ceid=${ceid}`;

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
        "Accept-Language": "te,en-US;q=0.9,en;q=0.8",
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) return [];
    const xml = await res.text();
    const items: RawArticle[] = [];
    const itemRe = /<item>([\s\S]*?)<\/item>/g;
    let m: RegExpExecArray | null;

    while ((m = itemRe.exec(xml)) && items.length < 10) {
      const block = m[1];
      const pick = (re: RegExp) => { const x = block.match(re); return x ? x[1].trim() : ""; };
      const decode = (s: string) =>
        s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
          .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ");

      const rawTitle = decode(pick(/<title>([\s\S]*?)<\/title>/));
      const title = cleanHeadline(rawTitle);
      const link = decode(pick(/<link>([\s\S]*?)<\/link>/));
      const pubDate = pick(/<pubDate>([\s\S]*?)<\/pubDate>/);
      const descRaw = pick(/<description>([\s\S]*?)<\/description>/);
      const inlineImg = descRaw.match(/<img[^>]+src=["']([^"']+)["']/i);
      const mediaImg = block.match(/<(?:media:content|enclosure)[^>]+url=["']([^"']+)["']/i);
      const imageUrl = mediaImg ? mediaImg[1] : (inlineImg ? inlineImg[1] : null);
      const description = cleanHeadline(decode(descRaw).replace(/<[^>]+>/g, " ").trim());
      const sourceMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/);
      const source = sourceMatch ? decode(sourceMatch[1]) : "Google News";

      if (title && link) {
        items.push({
          article_id: link,
          title,
          description,
          content: description,
          link,
          image_url: imageUrl,
          source_id: source,
          pubDate,
        });
      }
    }
    return items;
  } catch (err: any) {
    console.warn(`[auto-fetch] Google News fetch notice for "${query}":`, err?.message);
    return [];
  }
}

/**
 * Fetch from NewsData.io or NewsAPI.org with strict bounds.
 */
async function fetchNewsData(
  query: string,
  category?: string,
  key?: string,
  fromDate?: string,
  toDate?: string,
  domain?: string,
  cursor?: string
): Promise<{ articles: RawArticle[]; nextCursor?: string; error?: string }> {
  if (!key) return { articles: [], error: "No API key configured" };

  try {
    // If key is a 32-char hex string (NewsAPI.org)
    if (/^[a-f0-9]{32}$/i.test(key) && !key.startsWith("pub_")) {
      let url = `https://newsapi.org/v2/everything?q=${encodeURIComponent(query)}&apiKey=${key}&pageSize=10`;
      if (domain) url += `&domains=${encodeURIComponent(domain)}`;
      if (fromDate) url += `&from=${encodeURIComponent(fromDate)}`;
      if (toDate) url += `&to=${encodeURIComponent(toDate)}`;

      const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
      const text = await res.text();
      let data: any = {};
      try { data = JSON.parse(text); } catch { return { articles: [], error: `NewsAPI HTTP ${res.status}` }; }

      if (data.status !== "ok") {
        return { articles: [], error: data.message || `NewsAPI error (${data.code || res.status})` };
      }

      const articles: RawArticle[] = (data.articles || []).map((a: any) => ({
        article_id: a.url,
        title: cleanHeadline(a.title || ""),
        description: cleanHeadline(a.description || ""),
        content: cleanHeadline(a.content || a.description || ""),
        link: a.url,
        image_url: a.urlToImage,
        source_id: a.source?.name || "NewsAPI",
        pubDate: a.publishedAt,
      }));
      return { articles };
    }

    // Standard NewsData.io REST endpoint
    let url = `https://newsdata.io/api/1/latest?apikey=${key}&q=${encodeURIComponent(query)}&language=en,te&size=10`;
    if (category) url += `&category=${category}`;
    if (fromDate) url += `&from_date=${encodeURIComponent(fromDate)}`;
    if (toDate) url += `&to_date=${encodeURIComponent(toDate)}`;
    if (domain) url += `&domain=${encodeURIComponent(domain.trim())}`;
    if (cursor) url += `&page=${encodeURIComponent(cursor)}`;

    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    const text = await res.text();
    let data: any = {};
    try { data = JSON.parse(text); } catch { return { articles: [], error: `NewsData non-JSON (${res.status})` }; }

    if (data.status !== "success") {
      const errMsg = data.results?.message || data.message || `NewsData error (${res.status})`;
      return { articles: [], error: errMsg };
    }

    const articles = (data.results as RawArticle[] || []);
    return { articles, nextCursor: data.nextPage || undefined };
  } catch (err: any) {
    return { articles: [], error: err?.message || "Failed to contact news provider" };
  }
}

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  const tenantId: string | null = (session.user as any).tenantId ?? null;

  const body = await req.json().catch(() => ({}));
  const {
    action,
    provider: requestedProvider,
    categories: requestedCategories,
    articles: pickedArticles,
    forceReimport,
    keywordOverride,
    fromDate,
    toDate,
    domain,
    cursors,
  } = body as {
    action?: "preview" | "import";
    provider?: "googlenews" | "newsdata";
    categories?: string[] | null;
    articles?: Array<RawArticle & { categorySlug: string }>;
    forceReimport?: boolean;
    keywordOverride?: string;
    fromDate?: string;
    toDate?: string;
    domain?: string;
    cursors?: Record<string, string>;
  };

  // Retain all requested categories (including all 59 district slugs)
  const categoriesToFetch = requestedCategories && requestedCategories.length > 0
    ? requestedCategories
    : Object.keys(categoryQueries);

  let activeKey = NEWSDATA_KEY;
  if (!activeKey) {
    try {
      const keyName = tenantId ? `${tenantId}:news_api_key` : "news_api_key";
      const row = await prisma.siteConfig.findFirst({
        where: { ...(tenantId ? { tenantId } : {}), key: { in: [keyName, "news_api_key"] } },
      });
      if (row?.value) activeKey = row.value;
    } catch {}
  }

  // Phase 1 - Preview: Fetch headlines without DB mutations.
  if (action === "preview") {
    let existingSourceSet = new Set<string>();
    try {
      const rows = await prisma.content.findMany({
        select: { sourceUrl: true },
        where: { sourceUrl: { not: null }, ...(tenantId ? { tenantId } : {}) },
        take: 5000,
      });
      existingSourceSet = new Set(rows.map((r) => r.sourceUrl).filter(Boolean) as string[]);
    } catch (dbErr) {
      console.warn("[auto-fetch] preview dedup check warning:", dbErr);
    }

    const previews: Array<{
      category: string;
      results: Array<RawArticle & { alreadyImported: boolean }>;
      nextPageCursor?: string;
      error?: string;
    }> = [];

    const trimmedKeyword = (keywordOverride || "").trim();

    for (const catSlug of categoriesToFetch) {
      const config = getCategoryConfig(catSlug);
      const effectiveQ = trimmedKeyword || config.q;

      let articles: RawArticle[] = [];
      let nextCursor: string | undefined = undefined;
      let fetchError: string | undefined = undefined;

      // Check if user specifically requested newsdata and key is present
      const tryNewsData = requestedProvider === "newsdata" || (!requestedProvider && !!activeKey);

      if (tryNewsData && activeKey) {
        const res = await fetchNewsData(effectiveQ, config.newsCategory, activeKey, fromDate, toDate, domain, cursors?.[catSlug]);
        articles = res.articles;
        nextCursor = res.nextCursor;
        if (res.error) fetchError = res.error;
      }

      // If NewsData is unavailable, rate-limited, empty, or unconfigured:
      // Fallback seamlessly to Google News RSS
      if (articles.length === 0) {
        articles = await fetchGoogleNewsRss(effectiveQ, "te");
        if (articles.length > 0) {
          fetchError = undefined; // Cleared because fallback succeeded
        }
      }

      const out = articles.map((a) => ({
        ...a,
        alreadyImported: !!(a.link && existingSourceSet.has(a.link)),
      }));

      previews.push({
        category: catSlug,
        results: out,
        nextPageCursor: nextCursor,
        error: articles.length === 0 ? (fetchError || "0 articles found") : undefined,
      });
    }

    return screenPatchstackResponse((NextResponse.json({ preview: previews, totalCategories: previews.length })), req, psProtection);
  }

  // Phase 2 - Curated Import: Import selected articles into CMS as drafts.
  let admin: { id: string };
  let categoryMap: Record<string, string>;
  let existingSlugs: Set<string>;
  let existingSourceSet: Set<unknown>;
  try {
    ({ admin, categoryMap, existingSlugs, existingSourceSet } = await loadImportPrelude(tenantId));
  } catch (e: any) {
    return screenPatchstackResponse((NextResponse.json({ error: e.message || "Prelude load failed" }, { status: 500 })), req, psProtection);
  }

  const results: { category: string; fetched: number; published: number; blocked?: number; error?: string }[] = [];
  let totalPublished = 0;

  if (Array.isArray(pickedArticles) && pickedArticles.length > 0) {
    const byCat = new Map<string, typeof pickedArticles>();
    for (const a of pickedArticles) {
      if (!byCat.has(a.categorySlug)) byCat.set(a.categorySlug, []);
      byCat.get(a.categorySlug)!.push(a);
    }

    for (const [catSlug, list] of byCat) {
      const actualCatSlug = catSlug.startsWith("district-") ? "district-news" : catSlug;
      let categoryId = categoryMap[actualCatSlug] || categoryMap[catSlug];
      if (!categoryId) {
        categoryId = Object.values(categoryMap)[0];
      }

      let constituencyId: string | undefined;
      if (catSlug.startsWith("district-")) {
        const districtSlug = catSlug.replace("district-", "");
        const district = await prisma.district.findUnique({
          where: { slug: districtSlug },
          include: { constituencies: { take: 1 } },
        }).catch(() => null);
        constituencyId = district?.constituencies[0]?.id;
      }

      let published = 0;
      let blocked = 0;
      const blockedCategories = new Set<string>();

      for (const article of list) {
        try {
          const ok = await importOneArticle(
            article,
            categoryId || "general",
            constituencyId,
            existingSourceSet,
            existingSlugs,
            admin.id,
            !!forceReimport,
            tenantId
          );
          if (ok) {
            published++;
            totalPublished++;
          }
        } catch (e) {
          if (e instanceof ArticleBlockedByFilter) {
            blocked++;
            for (const c of e.categories) blockedCategories.add(c);
          } else {
            console.error("[auto-fetch] article import warning:", e);
          }
        }
        await new Promise((r) => setTimeout(r, 600));
      }

      const blockedNote = blocked > 0
        ? `${blocked} blocked by AI content filter${blockedCategories.size ? ` (${[...blockedCategories].join(", ")})` : ""}`
        : undefined;

      results.push({ category: catSlug, fetched: list.length, published, blocked: blocked || undefined, error: blockedNote });
    }

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      totalPublished,
      results,
      message: `Imported ${totalPublished} of ${pickedArticles.length} selected article${pickedArticles.length === 1 ? "" : "s"} as drafts`,
    })), req, psProtection);
  }

  // Phase 3 - Bulk legacy mode
  for (const catSlug of categoriesToFetch) {
    const config = getCategoryConfig(catSlug);
    const actualCatSlug = catSlug.startsWith("district-") ? "district-news" : catSlug;
    let categoryId = categoryMap[actualCatSlug] || categoryMap[catSlug] || Object.values(categoryMap)[0];

    let constituencyId: string | undefined;
    if (catSlug.startsWith("district-")) {
      const districtSlug = catSlug.replace("district-", "");
      const district = await prisma.district.findUnique({
        where: { slug: districtSlug },
        include: { constituencies: { take: 1 } },
      }).catch(() => null);
      constituencyId = district?.constituencies[0]?.id;
    }

    try {
      let articles: RawArticle[] = [];
      if (activeKey) {
        const nd = await fetchNewsData(config.q, config.newsCategory, activeKey);
        articles = nd.articles;
      }
      if (articles.length === 0) {
        articles = await fetchGoogleNewsRss(config.q, "te");
      }

      if (articles.length === 0) {
        results.push({ category: catSlug, fetched: 0, published: 0, error: "0 articles found" });
        continue;
      }

      let published = 0;
      let blocked = 0;
      const blockedCategories = new Set<string>();

      for (const article of articles) {
        try {
          const ok = await importOneArticle(
            article,
            categoryId || "general",
            constituencyId,
            existingSourceSet,
            existingSlugs,
            admin.id,
            !!forceReimport,
            tenantId
          );
          if (ok) {
            published++;
            totalPublished++;
          }
        } catch (e) {
          if (e instanceof ArticleBlockedByFilter) {
            blocked++;
            for (const c of e.categories) blockedCategories.add(c);
          }
        }
        await new Promise((r) => setTimeout(r, 600));
      }

      results.push({ category: catSlug, fetched: articles.length, published, blocked: blocked || undefined });
    } catch (err: any) {
      results.push({ category: catSlug, fetched: 0, published: 0, error: err?.message || "Import error" });
    }
  }

  return screenPatchstackResponse((NextResponse.json({
    success: true,
    totalPublished,
    results,
    message: `Published ${totalPublished} articles across categories`,
  })), req, psProtection);
}
