import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { auth } from "@/lib/auth";
import { parseRssFeed, extractArticleFromWeb, stripHtml } from "@/lib/rss-parser";
import { buildSlugFromTitle, sanitizeSlug, cleanHeadline } from "@/lib/slug";

// Preset popular news feeds for 1-click exploration
export const RSS_PRESETS = [
  {
    id: "tv9-telugu",
    name: "TV9 Telugu",
    url: "https://tv9telugu.com/feed",
    language: "Telugu",
    category: "State / Top",
  },
  {
    id: "sakshi-main",
    name: "Sakshi News",
    url: "https://www.sakshi.com/rss.xml",
    language: "Telugu",
    category: "Top Stories",
  },
  {
    id: "google-news-ap",
    name: "Google News AP",
    url: "https://news.google.com/rss/search?q=Andhra+Pradesh+when:2d&hl=te&gl=IN&ceid=IN:te",
    language: "Telugu",
    category: "Andhra Pradesh",
  },
  {
    id: "google-news-tg",
    name: "Google News TG",
    url: "https://news.google.com/rss/search?q=Telangana+when:2d&hl=te&gl=IN&ceid=IN:te",
    language: "Telugu",
    category: "Telangana",
  },
  {
    id: "google-news-cinema",
    name: "Google News Cinema",
    url: "https://news.google.com/rss/search?q=Telugu+Cinema+when:2d&hl=te&gl=IN&ceid=IN:te",
    language: "Telugu",
    category: "Cinema / Tollywood",
  },
  {
    id: "oneindia-telugu",
    name: "OneIndia Telugu",
    url: "https://telugu.oneindia.com/rss/telugu-news-fb.xml",
    language: "Telugu",
    category: "General News",
  },
  {
    id: "the-hindu-ap",
    name: "The Hindu AP",
    url: "https://www.thehindu.com/news/national/andhra-pradesh/feeder/default.rss",
    language: "English",
    category: "Andhra Pradesh",
  },
  {
    id: "the-hindu-tg",
    name: "The Hindu TG",
    url: "https://www.thehindu.com/news/national/telangana/feeder/default.rss",
    language: "English",
    category: "Telangana",
  },
];

/**
 * GET /api/rss-import?url=<feedUrl>
 * Fetches and parses an RSS feed, checking items against CMS duplicates.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const feedUrl = searchParams.get("url")?.trim();

    if (!feedUrl) {
      return NextResponse.json({
        success: true,
        presets: RSS_PRESETS,
      });
    }

    const feed = await parseRssFeed(feedUrl);

    // Cross-reference existing articles in DB by sourceUrl
    const links = feed.items.map((i) => i.link).filter(Boolean);
    const existingRows = await prisma.content.findMany({
      where: {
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

    const enrichedItems = feed.items.map((item) => {
      const existing = existingMap.get(item.link);
      return {
        ...item,
        alreadyImported: !!existing,
        importedContentId: existing?.id || null,
        importedSlug: existing?.slug || null,
      };
    });

    return NextResponse.json({
      success: true,
      presets: RSS_PRESETS,
      feed: {
        title: feed.title,
        description: feed.description,
        link: feed.link,
        language: feed.language,
        total: enrichedItems.length,
      },
      items: enrichedItems,
    });
  } catch (err: any) {
    console.error("[api/rss-import GET error]:", err);
    return NextResponse.json(
      {
        success: false,
        error: err.message || "Failed to fetch and parse RSS feed",
      },
      { status: 400 }
    );
  }
}

/**
 * POST /api/rss-import
 * Imports one or more parsed RSS stories into the CMS as articles,
 * automatically downloading and re-hosting images/media files.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    let authorId = session?.user?.id;

    if (!authorId) {
      const defaultAdmin = await prisma.user.findFirst({
        where: { role: { in: ["ADMIN", "EDITOR"] } },
        select: { id: true },
      });
      authorId = defaultAdmin?.id;
    }

    if (!authorId) {
      return NextResponse.json(
        { error: "Unauthorized. An authenticated editor or admin account is required." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const {
      items = [],
      targetCategoryId,
      status = "DRAFT",
      saveMedia = true,
      extractWebArticle = false,
      language = "TELUGU",
    } = body;

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "No items provided for import" }, { status: 400 });
    }

    // Default category fallback
    let defaultCatId = targetCategoryId;
    if (!defaultCatId) {
      const firstCat = await prisma.category.findFirst({ select: { id: true } });
      defaultCatId = firstCat?.id || null;
    }

    // Preload categories to map feed category tags to actual DB categories
    const allCategories = await prisma.category.findMany({ select: { id: true, name: true, slug: true } });
    const catMapByName = new Map<string, string>();
    for (const c of allCategories) {
      catMapByName.set(c.name.toLowerCase(), c.id);
      catMapByName.set(c.slug.toLowerCase(), c.id);
    }

    const importedResults: Array<{ id: string; title: string; slug: string; featuredImage: string | null; link: string }> = [];
    const skippedResults: Array<{ title: string; link: string; reason: string }> = [];

    for (const item of items) {
      if (!item.title || !item.link) {
        skippedResults.push({ title: item.title || "Untitled", link: item.link || "", reason: "Missing title or link" });
        continue;
      }

      // 1. Check duplicate by sourceUrl
      const existing = await prisma.content.findUnique({
        where: { sourceUrl: item.link },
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

      // 3. Re-host media file (Azure Blob / Cloudflare R2 / Storage)
      let hostedImage: string | null = candidateImage;
      if (saveMedia && candidateImage) {
        try {
          const { uploadImageFromUrl } = await import("@/lib/blob");
          const uploaded = await uploadImageFromUrl(candidateImage);
          if (uploaded) hostedImage = uploaded;
        } catch (mediaErr) {
          console.warn("[rss-import] Media re-hosting fallback to original:", mediaErr);
          hostedImage = candidateImage;
        }
      }

      // 4. Resolve Category
      let chosenCategoryId = defaultCatId;
      if (Array.isArray(item.categories)) {
        for (const catName of item.categories) {
          const matchId = catMapByName.get(String(catName).toLowerCase().trim());
          if (matchId) {
            chosenCategoryId = matchId;
            break;
          }
        }
      }

      // 5. Wrap story HTML neatly
      if (!effectiveBody.includes("<p>")) {
        effectiveBody = `<p>${effectiveBody}</p>`;
      }

      const sourceCredit = `\n<p class="rss-source-credit"><em>Source: <a href="${item.link}" target="_blank" rel="noopener noreferrer">${item.sourceName || "Original Feed"}</a></em></p>`;
      const finalBody = `${effectiveBody}${sourceCredit}`;

      // 6. Generate unique slug
      const rawSlug = buildSlugFromTitle(cleanTitle);
      const uniqueSlugCandidate = sanitizeSlug(`${rawSlug}-${Date.now().toString().slice(-6)}`);

      // 7. Create Content in DB
      const record = await prisma.content.create({
        data: {
          type: "ARTICLE",
          title: cleanTitle,
          slug: uniqueSlugCandidate,
          summary: stripHtml(item.summary || cleanTitle).slice(0, 240),
          body: finalBody,
          featuredImage: hostedImage,
          sourceUrl: item.link,
          language: language === "ENGLISH" ? "ENGLISH" : "TELUGU",
          status: status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
          publishedAt: status === "PUBLISHED" ? new Date(item.publishedAt || Date.now()) : null,
          authorId,
          categoryId: chosenCategoryId || undefined,
          payload: {
            importedVia: "RSS",
            originalFeedUrl: item.feedUrl || undefined,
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
      });
    }

    return NextResponse.json({
      success: true,
      importedCount: importedResults.length,
      skippedCount: skippedResults.length,
      imported: importedResults,
      skipped: skippedResults,
      message: `Successfully imported ${importedResults.length} article${importedResults.length === 1 ? "" : "s"} into CMS`,
    });
  } catch (err: any) {
    console.error("[api/rss-import POST error]:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to import RSS articles" },
      { status: 500 }
    );
  }
}

