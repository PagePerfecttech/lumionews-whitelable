
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

// PATCH /api/epaper/comments/[id] - toggle resolved or edit text
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const existing = await prisma.epaperComment.findFirst({
      where: { id, edition: tenantId ? { tenantId } : { tenantId: null } },
      select: { id: true },
    });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Comment not found" }, { status: 404 })), req, psProtection);
    const body = await req.json();
    const data: any = {};
    if (typeof body.resolved === "boolean") data.resolved = body.resolved;
    if (typeof body.text === "string" && body.text.trim()) data.text = body.text.trim();
    if (Object.keys(data).length === 0) return screenPatchstackResponse((NextResponse.json({ error: "Nothing to update" }, { status: 400 })), req, psProtection);
    const c = await prisma.epaperComment.update({ where: { id }, data });
    return screenPatchstackResponse((NextResponse.json(c)), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
}

// DELETE /api/epaper/comments/[id]
export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), _, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const existing = await prisma.epaperComment.findFirst({
      where: { id, edition: tenantId ? { tenantId } : { tenantId: null } },
      select: { id: true },
    });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Comment not found" }, { status: 404 })), _, psProtection);
    await prisma.epaperComment.delete({ where: { id } });
    return screenPatchstackResponse((NextResponse.json({ ok: true })), _, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), _, psProtection); }
}
