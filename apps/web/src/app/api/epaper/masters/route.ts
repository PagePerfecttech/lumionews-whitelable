
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

// GET /api/epaper/masters - list all masters (lightweight; no layout payload).
// POST /api/epaper/masters - create new master { slug, name, layout, geometryOverride? }.

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), psRequest, psProtection);
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const masters = await prisma.epaperMaster.findMany({
      where: tenantId ? { tenantId } : { tenantId: null },
      select: { id: true, slug: true, name: true, version: true, updatedAt: true },
      orderBy: { slug: "asc" },
    });
    return screenPatchstackResponse((NextResponse.json({ masters })), psRequest, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), psRequest, psProtection); }
}

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const body = await req.json();
    const slug = (body?.slug as string || "").trim();
    const name = (body?.name as string || "").trim();
    if (!slug || !name) return screenPatchstackResponse((NextResponse.json({ error: "slug + name required" }, { status: 400 })), req, psProtection);
    if (!/^[a-z0-9-]+$/.test(slug)) return screenPatchstackResponse((NextResponse.json({ error: "slug must be lowercase + dashes" }, { status: 400 })), req, psProtection);
    const layout = body?.layout ?? { blocks: [] };
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const master = await prisma.epaperMaster.create({
      data: {
        slug, name,
        layout,
        geometryOverride: body?.geometryOverride ?? undefined,
        tenantId,
      },
    });
    return screenPatchstackResponse((NextResponse.json({ master }, { status: 201 })), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
}
