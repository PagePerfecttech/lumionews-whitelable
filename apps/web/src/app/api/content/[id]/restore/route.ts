
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
// POST /api/content/[id]/restore - undo a soft-delete. Clears deletedAt +
// deletedById. Only ADMIN / EDITOR may restore.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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
    const existing = await prisma.content.findFirst({
      where: { id, ...(tenantId ? { tenantId } : {}) },
      select: { type: true, title: true, slug: true, status: true, deletedAt: true },
    });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), req, psProtection);
    if (!existing.deletedAt) return screenPatchstackResponse((NextResponse.json({ success: true, alreadyActive: true })), req, psProtection);

    await prisma.content.update({
      where: { id },
      data: { deletedAt: null, deletedById: null },
    });

    await logAudit({
      action: "content.restore",
      resource: "content",
      resourceId: id,
      meta: { type: existing.type, title: existing.title, slug: existing.slug },
      actor: { id: session.user.id, email: session.user.email, role: (session.user as any).role },
      req,
    });

    return screenPatchstackResponse((NextResponse.json({ success: true })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
