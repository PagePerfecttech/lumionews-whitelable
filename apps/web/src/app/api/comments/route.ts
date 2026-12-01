import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { rateLimit } from "@/lib/rate-limit";
import { requireAuth, isAuthError } from "@/lib/api-utils";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";

// GET comments:
// - Public `?contentId=`: returns approved comments for that tenant-owned article.
// - Authenticated admin/editor without `contentId`: moderation list scoped strictly to tenantId.
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const contentId = sp.get("contentId") || sp.get("articleId");
  if (!contentId) {
    const session = await requireAuth(["ADMIN", "EDITOR"]);
    if (isAuthError(session)) return NextResponse.json([]);
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const filter = sp.get("status") || "all";

    const tenantArticles = await prisma.content.findMany({
      where: { deletedAt: null, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true, title: true, slug: true },
      take: 2000,
    });
    const artMap = new Map(tenantArticles.map((a) => [a.id, a]));
    const artIds = tenantArticles.map((a) => a.id);
    if (artIds.length === 0) return NextResponse.json({ comments: [] });

    const where: any = {
      contentId: { in: artIds },
      ...(filter === "pending" ? { approved: false } : filter === "approved" ? { approved: true } : {}),
    };
    const rows = await prisma.comment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return NextResponse.json({
      comments: rows.map((r) => ({ ...r, article: artMap.get(r.contentId) || null })),
    });
  }

  const reqTenant = await resolveRequestTenant();
  const tWhere = getTenantContentWhere(reqTenant);
  const content = await prisma.content.findFirst({
    where: { id: contentId, deletedAt: null, ...tWhere },
    select: { id: true },
  });
  if (!content) return NextResponse.json([]);

  const comments = await prisma.comment.findMany({
    where: { contentId, approved: true },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json(comments, {
    headers: {
      "Cache-Control": "public, s-maxage=30, stale-while-revalidate=15",
      Vary: "Host, x-tenant-slug",
    },
  });
}

// POST a new comment (public reader submission, scoped by article existence).
export async function POST(req: NextRequest) {
  const limited = await rateLimit(req, { maxRequests: 5, windowMs: 60_000, prefix: "comment" });
  if (limited) return limited;
  const body = await req.json();
  const contentId: string | undefined = body.contentId || body.articleId;
  const { name, email, content } = body;

  if (!contentId || !name?.trim() || !content?.trim()) {
    return NextResponse.json({ error: "Name and comment are required" }, { status: 400 });
  }
  if (content.length > 2000) {
    return NextResponse.json({ error: "Comment too long (max 2000 chars)" }, { status: 400 });
  }

  const { resolveRequestTenant, getTenantContentWhere } = await import("@/lib/request-tenant");
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);

  const target = await prisma.content.findFirst({
    where: { id: contentId, deletedAt: null, status: "PUBLISHED", ...tenantWhere },
    select: { id: true, tenantId: true },
  });
  if (!target) {
    return NextResponse.json({ error: "Article not found" }, { status: 404 });
  }

  await prisma.comment.create({
    data: {
      contentId,
      tenantId: target.tenantId ?? reqTenant.tenantId,
      name: name.trim(),
      email: email?.trim() || null,
      content: content.trim(),
      approved: false,
    },
  });

  return NextResponse.json({ success: true, message: "Comment submitted for moderation" });
}

// PATCH /api/comments - approve/unapprove comment for tenant admin/editor
export async function PATCH(req: NextRequest) {
  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return session;
  const tenantId: string | null = (session.user as any)?.tenantId ?? null;
  const body = await req.json();
  const id = String(body.id || "");
  if (!id) return NextResponse.json({ error: "Comment id required" }, { status: 400 });
  const existing = await prisma.comment.findUnique({ where: { id }, select: { id: true, contentId: true } });
  if (!existing) return NextResponse.json({ error: "Comment not found" }, { status: 404 });
  const owner = await prisma.content.findFirst({
    where: { id: existing.contentId, ...(tenantId ? { tenantId } : { tenantId: null }) },
    select: { id: true },
  });
  if (!owner) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

  const updated = await prisma.comment.update({
    where: { id },
    data: { approved: Boolean(body.approved) },
  });
  return NextResponse.json(updated);
}

// DELETE /api/comments?id=... - remove comment for tenant admin/editor
export async function DELETE(req: NextRequest) {
  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return session;
  const tenantId: string | null = (session.user as any)?.tenantId ?? null;
  const id = req.nextUrl.searchParams.get("id") || "";
  if (!id) return NextResponse.json({ error: "Comment id required" }, { status: 400 });
  const existing = await prisma.comment.findUnique({ where: { id }, select: { id: true, contentId: true } });
  if (!existing) return NextResponse.json({ error: "Comment not found" }, { status: 404 });
  const owner = await prisma.content.findFirst({
    where: { id: existing.contentId, ...(tenantId ? { tenantId } : { tenantId: null }) },
    select: { id: true },
  });
  if (!owner) return NextResponse.json({ error: "Comment not found" }, { status: 404 });
  await prisma.comment.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
