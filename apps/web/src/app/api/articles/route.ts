import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { sanitizeSlug } from "@/lib/slug";
import { resolveDeskId } from "@/lib/desk-resolver";

// GET /api/articles - supports both public reader feeds and admin management
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const idsParam = searchParams.get("ids");
  const search = searchParams.get("search");
  const status = searchParams.get("status");

  // If ids lookup (ePaper) or admin search/status filter is requested
  if (idsParam || search || (status && status !== "PUBLISHED")) {
    const session = await requireAuth();
    if (isAuthError(session) && !idsParam) return session;

    if (idsParam) {
      const ids = idsParam.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 500);
      const articles = await prisma.content.findMany({
        where: { type: "ARTICLE", id: { in: ids } },
        select: { id: true, title: true, slug: true, summary: true, featuredImage: true },
      });
      return NextResponse.json({ articles, total: articles.length });
    }

    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "10");
    const category = searchParams.get("category") || "";
    const offset = (page - 1) * limit;

    const where: any = { type: "ARTICLE" };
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

    return NextResponse.json({ articles, total, page, limit });
  }

  // Public reader feed
  const category = searchParams.get("category");
  const featured = searchParams.get("featured");
  const breaking = searchParams.get("breaking");
  const limit = parseInt(searchParams.get("limit") || "20");
  const offset = parseInt(searchParams.get("offset") || "0");

  const where: any = { type: "ARTICLE", status: "PUBLISHED" };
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

  return NextResponse.json({ articles, total, limit, offset }, {
    headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=30" },
  });
}

// POST /api/articles - admin creation
export async function POST(req: NextRequest) {
  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR", "REPORTER"]);
  if (isAuthError(session)) return session;
  try {
    const authorId = session.user.id;
    const body = await req.json();
    const { title, slug, summary, body: articleBody, categoryId, featuredImage, status, featured, constituencyId, deskId, scheduledAt, tagNames } = body;

    if (!title || !title.trim()) return NextResponse.json({ error: "Title is required" }, { status: 400 });
    if (!slug || !slug.trim()) return NextResponse.json({ error: "Slug is required" }, { status: 400 });
    if (!categoryId) return NextResponse.json({ error: "Category is required" }, { status: 400 });

    const cleanSlug = sanitizeSlug(slug);
    if (!cleanSlug) return NextResponse.json({ error: "Slug must contain at least one alphanumeric character" }, { status: 400 });

    const existing = await prisma.content.findUnique({ where: { slug: cleanSlug } });
    if (existing) return NextResponse.json({ error: "Slug already exists" }, { status: 400 });

    const scheduledDate = scheduledAt ? new Date(scheduledAt) : null;
    if (scheduledDate && isNaN(scheduledDate.getTime())) {
      return NextResponse.json({ error: "Invalid scheduledAt date" }, { status: 400 });
    }
    let finalStatus = status || "DRAFT";
    if (scheduledDate && scheduledDate.getTime() > Date.now()) finalStatus = "SCHEDULED";

    const resolvedDeskId = await resolveDeskId({ deskId: deskId || null, categoryId, constituencyId: constituencyId || null });

    let hostedImage = featuredImage?.trim() || null;
    if (hostedImage) {
      try {
        const { ensureBlobHosted } = await import("@/lib/blob");
        hostedImage = await ensureBlobHosted(hostedImage);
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
        publishedAt: finalStatus === "PUBLISHED" ? new Date() : null,
        scheduledAt: scheduledDate,
      },
    });

    if (Array.isArray(tagNames) && tagNames.length > 0) {
      const slugify = (s: string) => s.toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-").substring(0, 80);
      const seen = new Set<string>();
      for (const raw of tagNames) {
        const name = String(raw || "").trim();
        if (!name) continue;
        const tagSlug = slugify(name);
        if (!tagSlug || seen.has(tagSlug)) continue;
        seen.add(tagSlug);
        const tag = await prisma.tag.upsert({ where: { slug: tagSlug }, update: {}, create: { name, slug: tagSlug } });
        await prisma.contentTag.create({ data: { contentId: article.id, tagId: tag.id } }).catch(() => {});
      }
    }

    await logAudit({
      action: "content.create",
      resource: "content",
      resourceId: article.id,
      meta: { type: "ARTICLE", title: article.title, slug: article.slug, status: article.status, via: "compat:/api/articles" },
      actor: { id: session.user.id, email: session.user.email, role: (session.user as any).role },
      req,
    });

    return NextResponse.json(article, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
