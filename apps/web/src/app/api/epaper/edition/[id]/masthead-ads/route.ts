
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

// PATCH /api/epaper/edition/[id]/masthead-ads
// Body: { slot: string, assetId: string }
//
// Sets EpaperEdition.mastheadAds[slot] = assetId for THIS edition. Render
// looks up the asset at render-time; falls back to auto-pick when null.
// #145.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const { id } = await params;
    const body = await req.json();
    const slot = (body?.slot as string || "").trim();
    const assetId = (body?.assetId as string || "").trim();
    if (!slot) return screenPatchstackResponse((NextResponse.json({ error: "slot required" }, { status: 400 })), req, psProtection);

    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const edition = await prisma.epaperEdition.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true, mastheadAds: true },
    });
    if (!edition) return screenPatchstackResponse((NextResponse.json({ error: "Edition not found" }, { status: 404 })), req, psProtection);

    const current = ((edition.mastheadAds as Record<string, string>) || {});
    if (!assetId) delete current[slot];
    else current[slot] = assetId;

    const updated = await prisma.epaperEdition.update({
      where: { id },
      data: { mastheadAds: current as any },
    });
    return screenPatchstackResponse((NextResponse.json({ ok: true, mastheadAds: updated.mastheadAds })), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
}
