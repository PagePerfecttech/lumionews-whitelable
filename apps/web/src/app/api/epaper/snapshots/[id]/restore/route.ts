
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { restoreSnapshot } from "@/lib/epaper/snapshots";

// POST /api/epaper/snapshots/[id]/restore
// Rollback the edition this snapshot belongs to back to its state at snap time.
// A "pre-restore" snapshot of the current state is written first so the
// rollback itself is undoable.
export async function POST(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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
    const snap = await prisma.epaperEditionSnapshot.findFirst({
      where: { id, edition: tenantId ? { tenantId } : { tenantId: null } },
      select: { id: true },
    });
    if (!snap) return screenPatchstackResponse((NextResponse.json({ error: "Snapshot not found" }, { status: 404 })), _, psProtection);
    await restoreSnapshot(id, session.user.id);
    return screenPatchstackResponse((NextResponse.json({ ok: true })), _, psProtection);
  } catch (e: any) {
    if (e?.message?.includes("not found")) {
      return screenPatchstackResponse((NextResponse.json({ error: "Snapshot not found" }, { status: 404 })), _, psProtection);
    }
    return screenPatchstackResponse((apiError(e)), _, psProtection);
  }
}
