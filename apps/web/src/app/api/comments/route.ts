
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { rateLimit } from "@/lib/rate-limit";
import { requireAuth, isAuthError } from "@/lib/api-utils";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";

// GET comments:
// - Public `?contentId=`: returns approved comments for that tenant-owned article.
// - Authenticated admin/editor without `contentId`: moderation list scoped strictly to tenantId.
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const sp = req.nextUrl.searchParams;
  const contentId = sp.get("contentId") || sp.get("articleId");
  if (!contentId) {
    const session = await requireAuth(["ADMIN", "EDITOR"]);
    if (isAuthError(session)) return screenPatchstackResponse((NextResponse.json([])), req, psProtection);
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const filter = sp.get("status") || "all";

    const tenantArticles = await prisma.content.findMany({
      where: { deletedAt: null, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true, title: true, slug: true },
      take: 2000,
    });
    const artMap = new Map(tenantArticles.map((a) => [a.id, a]));
    const artIds = tenantArticles.map((a) => a.id);
    if (artIds.length === 0) return screenPatchstackResponse((NextResponse.json({ comments: [] })), req, psProtection);

    const where: any = {
      contentId: { in: artIds },
      ...(filter === "pending" ? { approved: false } : filter === "approved" ? { approved: true } : {}),
    };
    const rows = await prisma.comment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return screenPatchstackResponse((NextResponse.json({
      comments: rows.map((r) => ({ ...r, article: artMap.get(r.contentId) || null })),
    })), req, psProtection);
  }

  const reqTenant = await resolveRequestTenant();
  const tWhere = getTenantContentWhere(reqTenant);
  const content = await prisma.content.findFirst({
    where: { id: contentId, deletedAt: null, ...tWhere },
    select: { id: true },
  });
  if (!content) return screenPatchstackResponse((NextResponse.json([])), req, psProtection);

  const comments = await prisma.comment.findMany({
    where: { contentId, approved: true },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return screenPatchstackResponse((NextResponse.json(comments, {
    headers: {
      "Cache-Control": "public, s-maxage=30, stale-while-revalidate=15",
      Vary: "Host, x-tenant-slug",
    },
  })), req, psProtection);
}

// POST a new comment (public reader submission, scoped by article existence).
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const limited = await rateLimit(req, { maxRequests: 5, windowMs: 60_000, prefix: "comment" });
  if (limited) return screenPatchstackResponse((limited), req, psProtection);
  const body = await req.json();
  const contentId: string | undefined = body.contentId || body.articleId;
  const { name, email, content } = body;

  if (!contentId || !name?.trim() || !content?.trim()) {
    return screenPatchstackResponse((NextResponse.json({ error: "Name and comment are required" }, { status: 400 })), req, psProtection);
  }
  if (content.length > 2000) {
    return screenPatchstackResponse((NextResponse.json({ error: "Comment too long (max 2000 chars)" }, { status: 400 })), req, psProtection);
  }

  const { resolveRequestTenant, getTenantContentWhere } = await import("@/lib/request-tenant");
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);

  const target = await prisma.content.findFirst({
    where: { id: contentId, deletedAt: null, status: "PUBLISHED", ...tenantWhere },
    select: { id: true, tenantId: true },
  });
  if (!target) {
    return screenPatchstackResponse((NextResponse.json({ error: "Article not found" }, { status: 404 })), req, psProtection);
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

  return screenPatchstackResponse((NextResponse.json({ success: true, message: "Comment submitted for moderation" })), req, psProtection);
}

// PATCH /api/comments - approve/unapprove comment for tenant admin/editor
export async function PATCH(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  const tenantId: string | null = (session.user as any)?.tenantId ?? null;
  const body = await req.json();
  const id = String(body.id || "");
  if (!id) return screenPatchstackResponse((NextResponse.json({ error: "Comment id required" }, { status: 400 })), req, psProtection);
  const existing = await prisma.comment.findUnique({ where: { id }, select: { id: true, contentId: true } });
  if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Comment not found" }, { status: 404 })), req, psProtection);
  const owner = await prisma.content.findFirst({
    where: { id: existing.contentId, ...(tenantId ? { tenantId } : { tenantId: null }) },
    select: { id: true },
  });
  if (!owner) return screenPatchstackResponse((NextResponse.json({ error: "Comment not found" }, { status: 404 })), req, psProtection);

  const updated = await prisma.comment.update({
    where: { id },
    data: { approved: Boolean(body.approved) },
  });
  return screenPatchstackResponse((NextResponse.json(updated)), req, psProtection);
}

// DELETE /api/comments?id=... - remove comment for tenant admin/editor
export async function DELETE(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  const tenantId: string | null = (session.user as any)?.tenantId ?? null;
  const id = req.nextUrl.searchParams.get("id") || "";
  if (!id) return screenPatchstackResponse((NextResponse.json({ error: "Comment id required" }, { status: 400 })), req, psProtection);
  const existing = await prisma.comment.findUnique({ where: { id }, select: { id: true, contentId: true } });
  if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Comment not found" }, { status: 404 })), req, psProtection);
  const owner = await prisma.content.findFirst({
    where: { id: existing.contentId, ...(tenantId ? { tenantId } : { tenantId: null }) },
    select: { id: true },
  });
  if (!owner) return screenPatchstackResponse((NextResponse.json({ error: "Comment not found" }, { status: 404 })), req, psProtection);
  await prisma.comment.delete({ where: { id } });
  return screenPatchstackResponse((NextResponse.json({ success: true })), req, psProtection);
}
