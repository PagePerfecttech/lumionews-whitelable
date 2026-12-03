
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError } from "@/lib/api-utils";
import { parseRssFeed, extractArticleFromWeb, stripHtml, resolveCategoryForStory } from "@/lib/rss-parser";
import { buildSlugFromTitle, sanitizeSlug, cleanHeadline } from "@/lib/slug";
import { rewriteArticleContent } from "@/lib/ai/news-rewriter";

// Preset popular news feeds for 1-click exploration mapped to CMS categories
export const RSS_PRESETS = [
  {
    id: "tv9-telugu",
    name: "TV9 Telugu",
    url: "https://tv9telugu.com/feed",
    language: "Telugu",
    category: "రాష్ట్రీయం",
    categorySlug: "andhra-pradesh",
  },
  {
    id: "sakshi-main",
    name: "Sakshi News",
    url: "https://www.sakshi.com/rss.xml",
    language: "Telugu",
    category: "రాష్ట్రీయం",
    categorySlug: "andhra-pradesh",
  },
  {
    id: "google-news-ap",
    name: "Google News AP",
    url: "https://news.google.com/rss/search?q=Andhra+Pradesh+when:2d&hl=te&gl=IN&ceid=IN:te",
    language: "Telugu",
    category: "రాష్ట్రీయం",
    categorySlug: "andhra-pradesh",
  },
  {
    id: "google-news-tg",
    name: "Google News TG",
    url: "https://news.google.com/rss/search?q=Telangana+when:2d&hl=te&gl=IN&ceid=IN:te",
    language: "Telugu",
    category: "తెలంగాణ",
    categorySlug: "telangana",
  },
  {
    id: "google-news-politics",
    name: "Google News Politics",
    url: "https://news.google.com/rss/search?q=Telugu+Politics+when:2d&hl=te&gl=IN&ceid=IN:te",
    language: "Telugu",
    category: "రాజకీయాలు",
    categorySlug: "politics",
  },
  {
    id: "google-news-cinema",
    name: "Google News Cinema",
    url: "https://news.google.com/rss/search?q=Telugu+Cinema+when:2d&hl=te&gl=IN&ceid=IN:te",
    language: "Telugu",
    category: "సినిమా",
    categorySlug: "entertainment",
  },
  {
    id: "google-news-crime",
    name: "Google News Crime",
    url: "https://news.google.com/rss/search?q=Crime+AP+Telangana+when:2d&hl=te&gl=IN&ceid=IN:te",
    language: "Telugu",
    category: "క్రైమ్",
    categorySlug: "crime",
  },
  {
    id: "google-news-sports",
    name: "Google News Sports",
    url: "https://news.google.com/rss/search?q=Cricket+Telugu+when:2d&hl=te&gl=IN&ceid=IN:te",
    language: "Telugu",
    category: "క్రీడలు",
    categorySlug: "sports",
  },
  {
    id: "google-news-business",
    name: "Google News Business",
    url: "https://news.google.com/rss/search?q=Business+Economy+Telugu+when:2d&hl=te&gl=IN&ceid=IN:te",
    language: "Telugu",
    category: "బిజినెస్",
    categorySlug: "business",
  },
  {
    id: "google-news-national",
    name: "Google News National",
    url: "https://news.google.com/rss/search?q=National+India+Telugu+when:2d&hl=te&gl=IN&ceid=IN:te",
    language: "Telugu",
    category: "జాతీయం",
    categorySlug: "national",
  },
  {
    id: "oneindia-telugu",
    name: "OneIndia Telugu",
    url: "https://telugu.oneindia.com/rss/telugu-news-fb.xml",
    language: "Telugu",
    category: "రాష్ట్రీయం",
    categorySlug: "andhra-pradesh",
  },
  {
    id: "the-hindu-ap",
    name: "The Hindu AP",
    url: "https://www.thehindu.com/news/national/andhra-pradesh/feeder/default.rss",
    language: "English",
    category: "రాష్ట్రీయం",
    categorySlug: "andhra-pradesh",
  },
  {
    id: "the-hindu-tg",
    name: "The Hindu TG",
    url: "https://www.thehindu.com/news/national/telangana/feeder/default.rss",
    language: "English",
    category: "తెలంగాణ",
    categorySlug: "telangana",
  },
];

/**
 * GET /api/rss-import?url=<feedUrl>
 * Fetches and parses an RSS feed, checking items against CMS duplicates.
 */
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR"]);
    if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);

    const { searchParams } = new URL(req.url);
    const feedUrl = searchParams.get("url")?.trim();

    if (!feedUrl) {
      return screenPatchstackResponse((NextResponse.json({
        success: true,
        presets: RSS_PRESETS,
      })), req, psProtection);
    }

    const feed = await parseRssFeed(feedUrl);

    const tenantId: string | null = (session?.user as any)?.tenantId ?? null;
    const tenantWhere = tenantId ? { tenantId } : { tenantId: null };

    // Cross-reference existing articles in DB by sourceUrl (scoped to this tenant)
    const links = feed.items.map((i) => i.link).filter(Boolean);
    const existingRows = await prisma.content.findMany({
      where: {
        ...tenantWhere,
        sourceUrl: { in: links },
      },
      select: {
        id: true,
        slug: true,
        sourceUrl: true,
        title: true,
      },
    });

    const existingMap = new Map<string, { id: string; slug: string | null }>();
    for (const row of existingRows) {
      if (row.sourceUrl) {
        existingMap.set(row.sourceUrl, { id: row.id, slug: row.slug });
      }
    }

    // Preload tenant categories to map each story into its exact matching category
    const allCategories = await prisma.category.findMany({
      where: { ...tenantWhere, active: true },
      select: { id: true, name: true, slug: true, nameEn: true },
      orderBy: { sortOrder: "asc" },
    });

    const enrichedItems = feed.items.map((item) => {
      const existing = existingMap.get(item.link);
      const matched = resolveCategoryForStory(item, allCategories);
      return {
        ...item,
        alreadyImported: !!existing,
        importedContentId: existing?.id || null,
        importedSlug: existing?.slug || null,
        detectedCategory: matched ? { id: matched.id, name: matched.name, slug: matched.slug } : null,
        categoryId: matched?.id || null,
        categoryName: matched?.name || null,
        categorySlug: matched?.slug || null,
      };
    });

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      presets: RSS_PRESETS,
      categories: allCategories,
      feed: {
        title: feed.title,
        description: feed.description,
        link: feed.link,
        language: feed.language,
        total: enrichedItems.length,
      },
      items: enrichedItems,
    })), req, psProtection);
  } catch (err: any) {
    console.error("[api/rss-import GET error]:", err);
    return screenPatchstackResponse((NextResponse.json(
      {
        success: false,
        error: err.message || "Failed to fetch and parse RSS feed",
      },
      { status: 400 }
    )), req, psProtection);
  }
}

/**
 * POST /api/rss-import
 * Imports one or more parsed RSS stories into the CMS as articles,
 * automatically downloading and re-hosting images/media files.
 */
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR"]);
    if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
    const authorId = session.user.id;
    const tenantId: string | null = session.user.tenantId ?? null;
    const tenantWhere = tenantId ? { tenantId } : { tenantId: null };

    const body = await req.json();
    const {
      items = [],
      targetCategoryId,
      status = "DRAFT",
      saveMedia = true,
      extractWebArticle = false,
      language = "TELUGU",
      aiRewrite = true,
    } = body;
    const safeStatus = status === "PUBLISHED" && ["ADMIN", "EDITOR"].includes(session.user.role) ? "PUBLISHED" : "DRAFT";

    if (!Array.isArray(items) || items.length === 0) {
      return screenPatchstackResponse((NextResponse.json({ error: "No items provided for import" }, { status: 400 })), req, psProtection);
    }

    // Preload categories scoped to this tenant
    const allCategories = await prisma.category.findMany({
      where: { active: true, ...tenantWhere },
      select: { id: true, name: true, slug: true, nameEn: true },
      orderBy: { sortOrder: "asc" },
    });

    // Default fallback category if none can be detected
    let defaultCatId =
      allCategories.find((c) => c.slug === "andhra-pradesh")?.id ||
      allCategories.find((c) => c.slug === "politics")?.id ||
      allCategories[0]?.id ||
      null;

    const importedResults: Array<{ id: string; title: string; slug: string; featuredImage: string | null; link: string; categoryName?: string }> = [];
    const skippedResults: Array<{ title: string; link: string; reason: string }> = [];

    for (const item of items) {
      if (!item.title || !item.link) {
        skippedResults.push({ title: item.title || "Untitled", link: item.link || "", reason: "Missing title or link" });
        continue;
      }

      // 1. Check duplicate by sourceUrl within this tenant
      const existing = await prisma.content.findFirst({
        where: { sourceUrl: item.link, ...tenantWhere },
        select: { id: true, title: true, slug: true },
      });

      if (existing) {
        skippedResults.push({ title: item.title, link: item.link, reason: "Already imported" });
        continue;
      }

      const cleanTitle = cleanHeadline(item.title);
      let effectiveBody = item.content || item.summary || "";
      let candidateImage = item.imageUrl || null;

      // 2. Web extract if requested or if body/image is missing
      if (extractWebArticle || !candidateImage || stripHtml(effectiveBody).length < 80) {
        try {
          const webExtract = await extractArticleFromWeb(item.link);
          if (webExtract?.text && webExtract.text.length > effectiveBody.length) {
            effectiveBody = webExtract.text;
          }
          if (webExtract?.image && !candidateImage) {
            candidateImage = webExtract.image;
          }
        } catch (exErr) {
          console.warn("[rss-import] Web extract error:", exErr);
        }
      }

      // 3. Re-host media file (tenant BYOK R2 / Azure Blob)
      let hostedImage: string | null = candidateImage;
      if (saveMedia && candidateImage) {
        try {
          const { uploadImageFromUrl } = await import("@/lib/blob");
          const uploaded = await uploadImageFromUrl(candidateImage, tenantId);
          if (uploaded) hostedImage = uploaded;
        } catch (mediaErr) {
          console.warn("[rss-import] Media re-hosting fallback to original:", mediaErr);
          hostedImage = candidateImage;
        }
      }

      // 4. Resolve Category:
      // Priority 1: User explicitly picked a global single-category override (and it's not "auto")
      // Priority 2: Item has an individual category assigned (from UI story card or pre-resolution)
      // Priority 3: Dynamic detection via resolveCategoryForStory matching URL/tags/headline
      // Priority 4: Default fallback category
      let chosenCategoryId: string | null = null;

      if (targetCategoryId && targetCategoryId !== "auto" && targetCategoryId !== "all") {
        chosenCategoryId = targetCategoryId;
      } else if (item.categoryId && allCategories.some((c) => c.id === item.categoryId)) {
        chosenCategoryId = item.categoryId;
      } else {
        const resolved = resolveCategoryForStory(item, allCategories);
        chosenCategoryId = resolved?.id || defaultCatId;
      }

      const assignedCat = allCategories.find((c) => c.id === chosenCategoryId);

      // 5. Wrap story HTML neatly and strip all external wire source links, citations, credits
      if (!effectiveBody.includes("<p>")) {
        effectiveBody = `<p>${effectiveBody}</p>`;
      }

      let sanitizedBody = effectiveBody
        .replace(/<p[^>]*class=["']rss-source-credit["'][^>]*>[\s\S]*?<\/p>/gi, "")
        .replace(/<p[^>]*>\s*<em>\s*(?:Source|మూలం|వనరు|Courtesy):[\s\S]*?<\/em>\s*<\/p>/gi, "")
        .replace(/<p[^>]*>\s*(?:Source|మూలం|వనరు|Courtesy):\s*<a[\s\S]*?<\/p>/gi, "")
        .replace(/<p[^>]*>\s*(?:Source|మూలం|వనరు|Courtesy):\s*[^<]+<\/p>/gi, "")
        .trim();

      // 6. AI Content Rewriter: Read and write unique, professional Telugu copy
      // preserving core facts, quotes, names, and numbers to guarantee AdSense originality
      let finalTitle = cleanTitle;
      let finalBody = sanitizedBody;
      let finalSummary = stripHtml(item.summary || cleanTitle).slice(0, 240);
      let aiRewritten = false;

      if (aiRewrite !== false) {
        try {
          const rewritten = await rewriteArticleContent({
            title: cleanTitle,
            body: sanitizedBody,
            summary: item.summary,
            categoryName: assignedCat?.name,
          });
          finalTitle = rewritten.title;
          finalBody = rewritten.body;
          finalSummary = rewritten.summary;
          aiRewritten = rewritten.isAiGenerated;
        } catch (rwErr) {
          console.warn("[rss-import] AI rewrite error:", rwErr);
        }
      }

      // 7. Generate unique slug
      const rawSlug = buildSlugFromTitle(finalTitle);
      const uniqueSlugCandidate = sanitizeSlug(`${rawSlug}-${Date.now().toString().slice(-6)}`);

      // 8. Create Content in DB scoped to tenant
      const record = await prisma.content.create({
        data: {
          type: "ARTICLE",
          title: finalTitle,
          slug: uniqueSlugCandidate,
          summary: finalSummary,
          body: finalBody,
          featuredImage: hostedImage,
          sourceUrl: item.link,
          language: language === "ENGLISH" ? "ENGLISH" : "TELUGU",
          status: safeStatus,
          publishedAt: safeStatus === "PUBLISHED" ? new Date(item.publishedAt || Date.now()) : null,
          authorId,
          tenantId,
          categoryId: chosenCategoryId || undefined,
          payload: {
            importedVia: "RSS",
            originalFeedUrl: item.feedUrl || undefined,
            aiRewritten,
            mediaFiles: item.mediaFiles || [],
          },
        },
        select: {
          id: true,
          title: true,
          slug: true,
          featuredImage: true,
        },
      });

      importedResults.push({
        id: record.id,
        title: record.title,
        slug: record.slug || "",
        featuredImage: record.featuredImage,
        link: item.link,
        categoryName: assignedCat?.name,
      });
    }

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      importedCount: importedResults.length,
      skippedCount: skippedResults.length,
      imported: importedResults,
      skipped: skippedResults,
      message: `Successfully imported ${importedResults.length} article${importedResults.length === 1 ? "" : "s"} into CMS`,
    })), req, psProtection);
  } catch (err: any) {
    console.error("[api/rss-import POST error]:", err);
    return screenPatchstackResponse((NextResponse.json(
      { success: false, error: err.message || "Failed to import RSS articles" },
      { status: 500 }
    )), req, psProtection);
  }
}

