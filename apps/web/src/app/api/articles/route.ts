
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { rateLimit } from "@/lib/rate-limit";
import { logAudit } from "@/lib/audit";
import { sanitizeSlug } from "@/lib/slug";
import { resolveDeskId } from "@/lib/desk-resolver";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";
import { canSetStatus } from "@/lib/permissions";

// GET /api/articles - supports both public reader feeds and admin management
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const { searchParams } = new URL(req.url);
  const idsParam = searchParams.get("ids");
  const search = searchParams.get("search");
  const status = searchParams.get("status");

  // If ids lookup (ePaper) or admin search/status filter is requested
  if (idsParam || search || (status && status !== "PUBLISHED")) {
    const session = await requireAuth();
    if (isAuthError(session) && !idsParam) return screenPatchstackResponse((session), req, psProtection);
    const reqTenant = await resolveRequestTenant();
    const tenantWhere =
      !isAuthError(session) && (session.user as any)?.tenantId
        ? { tenantId: (session.user as any).tenantId as string }
        : getTenantContentWhere(reqTenant);

    if (idsParam) {
      const ids = idsParam.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 500);
      const articles = await prisma.content.findMany({
        where: {
          type: "ARTICLE",
          id: { in: ids },
          deletedAt: null,
          ...(isAuthError(session) ? { status: "PUBLISHED" as const } : {}),
          ...tenantWhere,
        },
        select: { id: true, title: true, slug: true, summary: true, featuredImage: true },
      });
      return screenPatchstackResponse((NextResponse.json({ articles, total: articles.length })), req, psProtection);
    }

    const page = Math.max(1, parseInt(searchParams.get("page") || "1") || 1);
    const limit = Math.min(Math.max(parseInt(searchParams.get("limit") || "10") || 10, 1), 100);
    const category = searchParams.get("category") || "";
    const offset = (page - 1) * limit;

    const where: any = { type: "ARTICLE", deletedAt: null, ...tenantWhere };
    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { slug: { contains: search, mode: "insensitive" } },
        { summary: { contains: search, mode: "insensitive" } },
      ];
    }
    if (status) where.status = status;
    if (category) where.categoryId = category;

    const [articles, total] = await Promise.all([
      prisma.content.findMany({
        where,
        include: {
          category: { select: { name: true, nameEn: true, slug: true, color: true } },
          author: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: limit,
        skip: offset,
      }),
      prisma.content.count({ where }),
    ]);

    return screenPatchstackResponse((NextResponse.json({ articles, total, page, limit })), req, psProtection);
  }

  // Public reader feed - add rate limiting
  const limited = await rateLimit(req, { maxRequests: 100, windowMs: 60_000, prefix: "articles-feed" });
  if (limited) return screenPatchstackResponse((limited), req, psProtection);

  const category = searchParams.get("category");
  const featured = searchParams.get("featured");
  const breaking = searchParams.get("breaking");
  const explicitTenant = searchParams.get("tenant");
  const reqTenant = await resolveRequestTenant(explicitTenant);
  const tenantWhere = getTenantContentWhere(reqTenant);
  const limit = Math.min(Math.max(parseInt(searchParams.get("limit") || "20") || 20, 1), 100);
  const offset = Math.max(0, parseInt(searchParams.get("offset") || "0") || 0);

  const where: any = { type: "ARTICLE", status: "PUBLISHED", deletedAt: null, ...tenantWhere };
  if (category) where.category = { slug: category };
  if (featured === "true") where.featured = true;
  if (breaking === "1" || breaking === "true") {
    where.breaking = true;
    where.publishedAt = { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) };
  }

  const [rows, total] = await Promise.all([
    prisma.content.findMany({
      where,
      include: {
        category: { select: { id: true, name: true, nameEn: true, slug: true, color: true } },
        author: { select: { id: true, name: true } },
      },
      orderBy: { publishedAt: "desc" },
      take: limit,
      skip: offset,
    }),
    prisma.content.count({ where }),
  ]);

  const articles = rows.map((a: any) => ({ ...a, isBreaking: !!a.breaking }));

  return screenPatchstackResponse((NextResponse.json({ articles, total, limit, offset }, {
    headers: {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=30",
      Vary: "Host, x-tenant-slug",
    },
  })), req, psProtection);
}

// POST /api/articles - admin creation
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR", "REPORTER"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const authorId = session.user.id;
    const resolvedTenantId: string | null = (session.user as any)?.tenantId ?? null;
    const body = await req.json();
    const { title, slug, summary, body: articleBody, categoryId, featuredImage, status, featured, constituencyId, deskId, scheduledAt, tagNames } = body;

    if (!title || !title.trim()) return screenPatchstackResponse((NextResponse.json({ error: "Title is required" }, { status: 400 })), req, psProtection);
    if (title.trim().length > 300) return screenPatchstackResponse((NextResponse.json({ error: "Title too long (max 300 characters)" }, { status: 400 })), req, psProtection);
    if (!slug || !slug.trim()) return screenPatchstackResponse((NextResponse.json({ error: "Slug is required" }, { status: 400 })), req, psProtection);
    if (!categoryId) return screenPatchstackResponse((NextResponse.json({ error: "Category is required" }, { status: 400 })), req, psProtection);

    const cleanSlug = sanitizeSlug(slug);
    if (!cleanSlug) return screenPatchstackResponse((NextResponse.json({ error: "Slug must contain at least one alphanumeric character" }, { status: 400 })), req, psProtection);

    const existing = await prisma.content.findFirst({
      where: { slug: cleanSlug, tenantId: resolvedTenantId },
      select: { id: true },
    });
    if (existing) return screenPatchstackResponse((NextResponse.json({ error: "Slug already exists" }, { status: 400 })), req, psProtection);

    const scheduledDate = scheduledAt ? new Date(scheduledAt) : null;
    if (scheduledDate && isNaN(scheduledDate.getTime())) {
      return screenPatchstackResponse((NextResponse.json({ error: "Invalid scheduledAt date" }, { status: 400 })), req, psProtection);
    }
    let finalStatus = status || "DRAFT";
    if (scheduledDate && scheduledDate.getTime() > Date.now()) finalStatus = "SCHEDULED";
    if (!canSetStatus(session.user.role, finalStatus)) {
      return screenPatchstackResponse((NextResponse.json({ error: `Role ${session.user.role} cannot set status ${finalStatus}` }, { status: 403 })), req, psProtection);
    }

    const resolvedDeskId = await resolveDeskId({
      deskId: deskId || null,
      categoryId,
      constituencyId: constituencyId || null,
      tenantId: resolvedTenantId,
    });

    let hostedImage = featuredImage?.trim() || null;
    if (hostedImage) {
      try {
        const { ensureBlobHosted } = await import("@/lib/blob");
        hostedImage = await ensureBlobHosted(hostedImage, resolvedTenantId);
      } catch (imgErr) {
        console.warn("[articles] ensureBlobHosted warning:", imgErr);
      }
    }

    const article = await prisma.content.create({
      data: {
        type: "ARTICLE",
        title: title.trim(),
        slug: cleanSlug,
        summary: summary?.trim() || null,
        body: articleBody || "",
        categoryId,
        featuredImage: hostedImage,
        status: finalStatus,
        featured: featured || false,
        constituencyId: constituencyId || null,
        deskId: resolvedDeskId,
        language: "TELUGU",
        authorId,
        tenantId: resolvedTenantId,
        publishedAt: finalStatus === "PUBLISHED" ? new Date() : null,
        scheduledAt: scheduledDate,
      },
    });

    if (Array.isArray(tagNames) && tagNames.length > 0) {
      const slugify = (s: string) => s.toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-").substring(0, 80);
      
      // Batch tag operations in a transaction instead of creating each tag sequentially.
      // This reduces queries from 2N (N upserts + N inserts) to ~2-3 total queries.
      await prisma.$transaction(async (tx) => {
        const seen = new Set<string>();
        const tagIds: string[] = [];

        // Phase 1: Find or create all tags (scoped by tenantId)
        const articleTenantId = (article as any).tenantId ?? null;
        for (const raw of tagNames) {
          const name = String(raw || "").trim();
          if (!name) continue;
          const tagSlug = slugify(name);
          if (!tagSlug || seen.has(tagSlug)) continue;
          seen.add(tagSlug);
          
          let tag = await tx.tag.findFirst({
            where: { tenantId: articleTenantId, OR: [{ slug: tagSlug }, { name }] },
          });
          if (!tag) {
            tag = await tx.tag.create({
              data: { name, slug: tagSlug, tenantId: articleTenantId },
            });
          }
          tagIds.push(tag.id);
        }

        // Phase 2: Batch insert all contentTag links (single INSERT statement)
        if (tagIds.length > 0) {
          await tx.contentTag.createMany({
            data: tagIds.map(tagId => ({ contentId: article.id, tagId })),
            skipDuplicates: true
          });
        }
      });
    }

    await logAudit({
      action: "content.create",
      resource: "content",
      resourceId: article.id,
      meta: { type: "ARTICLE", title: article.title, slug: article.slug, status: article.status, via: "compat:/api/articles" },
      actor: { id: session.user.id, email: session.user.email, role: (session.user as any).role },
      req,
    });

    return screenPatchstackResponse((NextResponse.json(article, { status: 201 })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
