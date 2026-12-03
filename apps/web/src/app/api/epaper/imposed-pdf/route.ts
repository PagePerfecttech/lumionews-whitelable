
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { imposePdf, impositionInfo, type FoldType } from "@/lib/epaper/imposition";
import { uploadBuffer, resolveTenantStorageOverrides } from "@/lib/blob";

// POST /api/epaper/imposed-pdf - body { editionId, foldType: "2up" | "4up" }
//
// Builds a press-ready imposed PDF from the edition's rendered pdfUrl.
// Press operator prints double-sided, folds in signatures, trims pages off
// the spine, and the booklet reads in reader order 1..N.
// #71.
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const body = await req.json();
    const editionId = body?.editionId as string;
    const foldType = (body?.foldType || "2up") as FoldType;
    if (!editionId) return screenPatchstackResponse((NextResponse.json({ error: "editionId required" }, { status: 400 })), req, psProtection);
    if (foldType !== "2up" && foldType !== "4up") {
      return screenPatchstackResponse((NextResponse.json({ error: "foldType must be '2up' or '4up'" }, { status: 400 })), req, psProtection);
    }

    const edition = await prisma.epaperEdition.findFirst({
      where: { id: editionId, ...(tenantId ? { tenantId } : { tenantId: null }) },
    });
    if (!edition) return screenPatchstackResponse((NextResponse.json({ error: "Edition not found" }, { status: 404 })), req, psProtection);
    if (!edition.pdfUrl) {
      return screenPatchstackResponse((NextResponse.json({ error: "Render the edition first (no pdfUrl yet)" }, { status: 400 })), req, psProtection);
    }

    const res = await fetch(edition.pdfUrl);
    if (!res.ok) return screenPatchstackResponse((NextResponse.json({ error: "Failed to fetch source PDF" }, { status: 502 })), req, psProtection);
    const srcBytes = new Uint8Array(await res.arrayBuffer());

    const imposed = await imposePdf(srcBytes, foldType);
    const info = impositionInfo(edition.pageCount || 1, foldType);
    const tenantOverrides = await resolveTenantStorageOverrides(edition.tenantId);
    const url = await uploadBuffer(Buffer.from(imposed), "pdf", "application/pdf", tenantOverrides);

    return screenPatchstackResponse((NextResponse.json({ ok: true, url, foldType, info })), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
}
