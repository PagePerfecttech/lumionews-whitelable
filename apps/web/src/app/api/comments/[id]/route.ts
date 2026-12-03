
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const existing = await prisma.comment.findUnique({ where: { id }, select: { id: true, contentId: true } });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Comment not found" }, { status: 404 })), req, psProtection);
    if (tenantId) {
      const owner = await prisma.content.findFirst({ where: { id: existing.contentId, tenantId }, select: { id: true } });
      if (!owner) return screenPatchstackResponse((NextResponse.json({ error: "Comment not found" }, { status: 404 })), req, psProtection);
    }
    const { approved } = await req.json();
    if (typeof approved !== "boolean") {
      return screenPatchstackResponse((NextResponse.json({ error: "approved must be a boolean" }, { status: 400 })), req, psProtection);
    }
    const comment = await prisma.comment.update({ where: { id }, data: { approved } });
    return screenPatchstackResponse((NextResponse.json(comment)), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), _, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const existing = await prisma.comment.findUnique({ where: { id }, select: { id: true, contentId: true } });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Comment not found" }, { status: 404 })), _, psProtection);
    if (tenantId) {
      const owner = await prisma.content.findFirst({ where: { id: existing.contentId, tenantId }, select: { id: true } });
      if (!owner) return screenPatchstackResponse((NextResponse.json({ error: "Comment not found" }, { status: 404 })), _, psProtection);
    }
    await prisma.comment.delete({ where: { id } });
    return screenPatchstackResponse((NextResponse.json({ success: true })), _, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), _, psProtection);
  }
}
