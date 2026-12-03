
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { createSnapshot } from "@/lib/epaper/snapshots";

// GET /api/epaper/snapshots?editionId=...
// Lists snapshots for the editor's History panel, newest first.
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const editionId = req.nextUrl.searchParams.get("editionId");
    if (!editionId) return screenPatchstackResponse((NextResponse.json({ error: "editionId required" }, { status: 400 })), req, psProtection);
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const edition = await prisma.epaperEdition.findFirst({
      where: { id: editionId, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!edition) return screenPatchstackResponse((NextResponse.json({ error: "Edition not found" }, { status: 404 })), req, psProtection);
    const rows = await prisma.epaperEditionSnapshot.findMany({
      where: { editionId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        reason: true,
        note: true,
        createdAt: true,
        snappedBy: { select: { id: true, name: true } },
      },
      take: 100,
    });
    return screenPatchstackResponse((NextResponse.json({ snapshots: rows })), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}

// POST /api/epaper/snapshots
// Body: { editionId, note? }
// Manual snapshot from the History panel's "Snapshot now" button.
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const body = await req.json();
    const editionId = body?.editionId as string;
    if (!editionId) return screenPatchstackResponse((NextResponse.json({ error: "editionId required" }, { status: 400 })), req, psProtection);
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const edition = await prisma.epaperEdition.findFirst({
      where: { id: editionId, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!edition) return screenPatchstackResponse((NextResponse.json({ error: "Edition not found" }, { status: 404 })), req, psProtection);
    const snap = await createSnapshot(editionId, "manual", {
      note: body.note,
      snappedById: session.user.id,
    });
    return screenPatchstackResponse((NextResponse.json(snap, { status: 201 })), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}
