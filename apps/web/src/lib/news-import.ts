/**
 * Shared news-ingestion primitives. Used by both:
 *   - /api/auto-fetch (NewsData.io per-category pipeline)
 *   - /api/auto-fetch-pti (PTI wire pipeline)
 *
 * Keeping importOneArticle in one place means the Eenadu-grade 3-step
 * pipeline, dedup, slug-collision retries, and image rehosting all stay
 * in lockstep across providers.
 */

import { prisma, deriveIndexTier } from "@rayalaseema/db";
import { buildSlugFromTitle, uniqueSlug, cleanHeadline } from "./slug";
import { runPipeline } from "./ai/pipeline";
import { AIContentFilterError } from "./ai/client";

// Sentinel thrown by importOneArticle when Azure's content filter blocked
// the article. Callers catch it to bump per-category `blocked` counters
// without polluting the success/failure paths.
export class ArticleBlockedByFilter extends Error {
  readonly categories: string[];
  constructor(categories: string[]) {
    super(`blocked by AI content filter (${categories.join(", ") || "unknown"})`);
    this.name = "ArticleBlockedByFilter";
    this.categories = categories;
  }
}

// Common shape consumed by importOneArticle. NewsData.io callers map
// their raw response into this; PTI callers do the same. `link` is the
// dedup key against Content.sourceUrl.
export interface RawArticle {
  article_id?: string;
  title?: string;
  description?: string;
  content?: string;
  image_url?: string | null;
  link?: string;
  source_id?: string;
  pubDate?: string;
}

// Generate a unique slug, mutating the passed-in set so subsequent calls
// in the same batch don't collide with siblings.
export function generateSlug(title: string, existingSlugs: Set<string>): string {
  const base = buildSlugFromTitle(title);
  const final = uniqueSlug(base, existingSlugs);
  existingSlugs.add(final);
  return final;
}

// Import one article into Content. Returns true on success, false on
// skip (dedup miss / too-short / slug retries exhausted / sourceUrl
// uniqueness collision against a soft-deleted row).
//
// Throws ArticleBlockedByFilter when Azure Responsible AI rejects the
// source - callers count these separately and surface in results.
export async function importOneArticle(
  article: RawArticle,
  categoryId: string,
  constituencyId: string | undefined,
  existingSourceSet: Set<unknown>,
  existingSlugs: Set<string>,
  adminId: string,
  forceReimport: boolean,
  tenantId?: string | null,
): Promise<boolean> {
  const cleanTitle = cleanHeadline(article.title || "");
  const content = article.content || article.description || cleanTitle || "";
  if (!cleanTitle || content.length < 20) return false;

  // Dedup. Skip (default) or hard-delete + recreate (forceReimport).
  if (article.link && existingSourceSet.has(article.link)) {
    if (!forceReimport) return false;
    const existing = await prisma.content.findFirst({
      where: {
        sourceUrl: article.link,
        deletedAt: { not: undefined },
        ...(tenantId ? { tenantId } : {}),
      },
      select: { id: true, slug: true },
    });
    if (existing) {
      await prisma.content.delete({ where: { id: existing.id } });
      existingSourceSet.delete(article.link);
      if (existing.slug) existingSlugs.delete(existing.slug);
    }
  }

  // Eenadu-grade 3-step pipeline. body_html_te already opens with the
  // <p class="dek"> per compose's HTML rule, so no extra prepend.
  const sourceForPipeline = `${cleanTitle}\n\n${content}`;
  let translated: { title: string; summary: string; body: string };
  try {
    const result = await runPipeline(sourceForPipeline);
    translated = {
      title: cleanHeadline(result.article.title_te || cleanTitle),
      summary: result.article.summary_te || content.substring(0, 200),
      body: result.article.body_html_te,
    };
  } catch (e) {
    if (e instanceof AIContentFilterError) {
      console.warn("[news-import] content filter blocked:", e.categories.join(", "));
      throw new ArticleBlockedByFilter(e.categories);
    }
    // Other pipeline failures (rate limit, transient model error) - fall
    // back to a minimal English-as-Telugu placeholder so the row at least
    // lands in DRAFT and the editor can fix it manually.
    console.error("[news-import] pipeline failed:", e);
    translated = { title: cleanTitle, summary: content.substring(0, 200), body: `<p>${content}</p>` };
  }
  const slug = generateSlug(cleanTitle, existingSlugs);
  // Skip tiny thumbnails as the hero - they look blurry shown large.
  let heroImg: { url: string; width: number; height: number } | null = null;
  if (article.image_url) {
    try {
      const { uploadImageFromUrlWithMeta } = await import("./blob");
      heroImg = await uploadImageFromUrlWithMeta(article.image_url, tenantId);
    } catch (uploadErr) {
      console.warn("[news-import] Image upload warning:", uploadErr);
      heroImg = null;
    }
  }
  let hostedImage = heroImg?.url || null;
  if (!hostedImage) {
    const logoKey = tenantId ? `${tenantId}:logo_url` : "logo_url";
    const siteConfig = await prisma.siteConfig.findFirst({
      where: {
        ...(tenantId ? { tenantId } : {}),
        key: { in: [logoKey, "logo_url"] },
      },
    }).catch(() => null);
    hostedImage = siteConfig?.value || null;
  }

  // Auto index tier from the translated Telugu title + category. Editors can
  // override in the content editor; FLAGSHIP is editor-only.
  const cat = await prisma.category.findUnique({ where: { id: categoryId }, select: { slug: true } });
  const indexTier = deriveIndexTier(translated.title, cat?.slug);

  let finalSlug = slug;
  let created = false;
  let createdId: string | null = null;
  for (let attempt = 0; attempt < 3 && !created; attempt++) {
    try {
      const row = await prisma.content.create({
        data: {
          type: "ARTICLE",
          title: translated.title,
          slug: finalSlug,
          summary: translated.summary,
          body: translated.body,
          categoryId,
          authorId: adminId,
          tenantId: tenantId ?? null,
          featuredImage: hostedImage,
          sourceUrl: article.link || null,
          status: "DRAFT",
          indexTier,
          featured: false,
          language: "TELUGU",
          publishedAt: null,
          constituencyId: constituencyId || null,
        },
        select: { id: true },
      });
      created = true;
      createdId = row.id;
    } catch (e: any) {
      const msg = String(e?.message || "");
      if (msg.includes("Unique constraint") && msg.includes("slug")) {
        finalSlug = `${slug}-${Date.now()}-${attempt + 1}`;
        continue;
      }
      if (msg.includes("Unique constraint") && msg.includes("sourceUrl")) {
        return false;
      }
      throw e;
    }
  }
  if (created && article.link) existingSourceSet.add(article.link);
  // Mirror the featured image into SharePoint once we know the Content
  // row's id (the SP filename depends on the article slug). Fire-and-
  // forget - never blocks the bulk import path.
  if (created && createdId && hostedImage) {
    try {
      const { queueMirror } = await import("./sharepoint");
      void queueMirror({
        blobUrl: hostedImage,
        contentId: createdId,
        role: "cover",
        mimeType: "image/webp",
        sizeBytes: 0,
      }).catch((e) => console.warn("[news-import] sp mirror enqueue failed:", e));
    } catch { }
  }
  return created;
}

// Prelude shared by both auto-fetch routes. Returns the admin author, the
// in-DB category slug→id map, and the dedup sets covering live + trashed
// Content rows.
export async function loadImportPrelude(tenantId?: string | null): Promise<{
  admin: { id: string };
  categoryMap: Record<string, string>;
  existingSlugs: Set<string>;
  existingSourceSet: Set<unknown>;
}> {
  const tenantFilter = tenantId ? { tenantId } : {};
  let admin = await prisma.user.findFirst({ where: { role: "ADMIN", ...tenantFilter } });
  if (!admin) {
    admin = await prisma.user.findFirst({ where: { role: { in: ["ADMIN", "EDITOR", "SUB_EDITOR"] }, ...tenantFilter } });
  }
  if (!admin) {
    admin = await prisma.user.findFirst({ where: { ...tenantFilter } });
  }
  if (!admin) {
    try {
      admin = await prisma.user.create({
        data: {
          email: tenantId ? `editor+${tenantId}@news.local` : "editor@news.local",
          name: "Desk Editor",
          role: "ADMIN",
          passwordHash: "",
          ...(tenantId ? { tenantId } : {}),
        },
      });
    } catch {
      // In case another request created it concurrently
      admin = await prisma.user.findFirst({ where: { ...tenantFilter } });
    }
  }
  const adminId = admin?.id || "system-editor";

  // Existing slugs + source URLs across ALL Content rows including trashed.
  let existingItems: { slug: string | null; sourceUrl: string | null }[] = [];
  try {
    const [activeItems, trashedItems] = await Promise.all([
      prisma.content.findMany({ where: { ...tenantFilter }, select: { slug: true, sourceUrl: true } }),
      prisma.content.findMany({
        where: { deletedAt: { not: null }, ...tenantFilter },
        select: { slug: true, sourceUrl: true },
      }),
    ]);
    existingItems = [...activeItems, ...trashedItems];
  } catch (err) {
    console.warn("[news-import] Failed to load existing content slugs for dedup:", err);
  }
  const existingSlugs = new Set(existingItems.map((a) => a.slug).filter(Boolean) as string[]);
  const existingSourceSet = new Set(existingItems.map((a) => a.sourceUrl).filter(Boolean));

  let dbCategories: { id: string; slug: string }[] = [];
  try {
    dbCategories = await prisma.category.findMany();
  } catch (err) {
    console.warn("[news-import] Failed to load categories:", err);
  }
  const categoryMap: Record<string, string> = {};
  dbCategories.forEach((c) => (categoryMap[c.slug] = c.id));

  return { admin: { id: adminId }, categoryMap, existingSlugs, existingSourceSet };
}
