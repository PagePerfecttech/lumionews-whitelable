
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { uploadBuffer, blobConfigured } from "@/lib/blob";

const EXT: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
};

async function findEdition(req: NextRequest, tenantId: string | null) {
  const sp = new URL(req.url).searchParams;
  const dateParam = sp.get("date");
  if (!dateParam) return null;
  const editionKey = sp.get("edition") || "main";
  const date = new Date(dateParam);
  date.setHours(0, 0, 0, 0);
  return prisma.epaperEdition.findFirst({
    where: { date, edition: editionKey, ...(tenantId ? { tenantId } : { tenantId: null }) },
  });
}

// GET /api/epaper/ads?date=&edition= - list ads for the edition
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const edition = await findEdition(req, tenantId);
    if (!edition) return screenPatchstackResponse((NextResponse.json([])), req, psProtection);
    const ads = await prisma.epaperAd.findMany({ where: { editionId: edition.id }, orderBy: { pageNumber: "asc" } });
    return screenPatchstackResponse((NextResponse.json(ads)), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}

// POST /api/epaper/ads?date=&edition= - upload an ad (formData: file, pageNumber, slot, linkUrl)
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  if (!blobConfigured()) return screenPatchstackResponse((NextResponse.json({ error: "Storage not configured" }, { status: 503 })), req, psProtection);
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const edition = await findEdition(req, tenantId);
    if (!edition) return screenPatchstackResponse((NextResponse.json({ error: "Edition not found" }, { status: 404 })), req, psProtection);

    const form = await req.formData();
    const file = form.get("file") as File;
    const pageNumber = parseInt(String(form.get("pageNumber") || "1"));
    const slot = String(form.get("slot") || "top");
    const linkUrl = String(form.get("linkUrl") || "") || null;
    if (!file || !EXT[file.type]) return screenPatchstackResponse((NextResponse.json({ error: "Image file required" }, { status: 400 })), req, psProtection);
    if (file.size > 4 * 1024 * 1024) return screenPatchstackResponse((NextResponse.json({ error: "Ad too large (max 4MB)" }, { status: 400 })), req, psProtection);

    const { resolveTenantStorageOverrides } = await import("@/lib/blob");
    const tenantOverrides = await resolveTenantStorageOverrides(tenantId);
    const buffer = Buffer.from(await file.arrayBuffer());
    const imageUrl = await uploadBuffer(buffer, EXT[file.type], file.type, tenantOverrides);

    const ad = await prisma.epaperAd.create({
      data: { editionId: edition.id, pageNumber, slot, imageUrl, linkUrl },
    });
    return screenPatchstackResponse((NextResponse.json(ad, { status: 201 })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}

// DELETE /api/epaper/ads?id= - remove an ad
export async function DELETE(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return screenPatchstackResponse((NextResponse.json({ error: "id required" }, { status: 400 })), req, psProtection);
    await prisma.epaperAd.delete({ where: { id } });
    return screenPatchstackResponse((NextResponse.json({ success: true })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
