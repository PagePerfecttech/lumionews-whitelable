
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { convertPdfToCmyk, isCmykEnabled } from "@/lib/epaper/cmyk-pipe";
import { uploadBuffer, resolveTenantStorageOverrides } from "@/lib/blob";

// POST /api/epaper/cmyk - body { editionId }
//
// Converts edition.pdfUrl (sRGB from web render) to CMYK with optional press
// ICC profile via Ghostscript. Returns the CMYK PDF blob URL. #101.
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    if (!isCmykEnabled()) {
      return screenPatchstackResponse((NextResponse.json({
        error: "CMYK pipeline not enabled",
        detail: "Set GHOSTSCRIPT_BIN env to /usr/bin/gs (apt install ghostscript). Optionally CMYK_ICC_PROFILE for press-grade gamut.",
      }, { status: 503 })), req, psProtection);
    }
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const body = await req.json();
    const editionId = body?.editionId as string;
    if (!editionId) return screenPatchstackResponse((NextResponse.json({ error: "editionId required" }, { status: 400 })), req, psProtection);

    const edition = await prisma.epaperEdition.findFirst({
      where: { id: editionId, ...(tenantId ? { tenantId } : { tenantId: null }) },
    });
    if (!edition?.pdfUrl) return screenPatchstackResponse((NextResponse.json({ error: "Render the edition first" }, { status: 400 })), req, psProtection);

    const res = await fetch(edition.pdfUrl);
    if (!res.ok) return screenPatchstackResponse((NextResponse.json({ error: "Failed to fetch source PDF" }, { status: 502 })), req, psProtection);
    const srcBytes = new Uint8Array(await res.arrayBuffer());

    const cmykBytes = await convertPdfToCmyk(srcBytes);
    const tenantOverrides = await resolveTenantStorageOverrides(edition.tenantId);
    const url = await uploadBuffer(Buffer.from(cmykBytes), "pdf", "application/pdf", tenantOverrides);
    return screenPatchstackResponse((NextResponse.json({ ok: true, url, iccProfile: process.env.CMYK_ICC_PROFILE || "default" })), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
}
