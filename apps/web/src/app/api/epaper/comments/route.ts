
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

// GET /api/epaper/comments?editionId=...&unresolvedOnly=1
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const sp = req.nextUrl.searchParams;
    const editionId = sp.get("editionId");
    if (!editionId) return screenPatchstackResponse((NextResponse.json({ error: "editionId required" }, { status: 400 })), req, psProtection);
    const unresolvedOnly = sp.get("unresolvedOnly") === "1";

    const userRole = (session.user as any)?.role;
    const userTenantId = (session.user as any)?.tenantId ?? null;
    const edition = await prisma.epaperEdition.findUnique({
      where: { id: editionId },
      select: { tenantId: true },
    });
    if (!edition) return screenPatchstackResponse((NextResponse.json({ error: "Edition not found" }, { status: 404 })), req, psProtection);
    if (userRole !== "SUPER_ADMIN" && edition.tenantId !== userTenantId) {
      return screenPatchstackResponse((NextResponse.json({ error: "Forbidden: cross-tenant access denied" }, { status: 403 })), req, psProtection);
    }

    const rows = await prisma.epaperComment.findMany({
      where: {
        editionId,
        ...(unresolvedOnly ? { resolved: false } : {}),
      },
      orderBy: { createdAt: "desc" },
      include: { author: { select: { id: true, name: true } } },
      take: 500,
    });
    return screenPatchstackResponse((NextResponse.json({ comments: rows })), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
}

// POST /api/epaper/comments
// Body: { editionId, pageId, blockId?, text }
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const body = await req.json();
    const { editionId, pageId, blockId, text } = body;
    if (!editionId || !pageId || !text?.trim()) {
      return screenPatchstackResponse((NextResponse.json({ error: "editionId + pageId + text required" }, { status: 400 })), req, psProtection);
    }
    const userRole = (session.user as any)?.role;
    const userTenantId = (session.user as any)?.tenantId ?? null;
    const edition = await prisma.epaperEdition.findUnique({
      where: { id: editionId },
      select: { tenantId: true },
    });
    if (!edition) return screenPatchstackResponse((NextResponse.json({ error: "Edition not found" }, { status: 404 })), req, psProtection);
    if (userRole !== "SUPER_ADMIN" && edition.tenantId !== userTenantId) {
      return screenPatchstackResponse((NextResponse.json({ error: "Forbidden: cross-tenant access denied" }, { status: 403 })), req, psProtection);
    }
    const c = await prisma.epaperComment.create({
      data: {
        editionId, pageId,
        blockId: blockId || null,
        text: String(text).trim(),
        authorId: session.user.id,
      },
      include: { author: { select: { id: true, name: true } } },
    });
    return screenPatchstackResponse((NextResponse.json(c, { status: 201 })), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
}
