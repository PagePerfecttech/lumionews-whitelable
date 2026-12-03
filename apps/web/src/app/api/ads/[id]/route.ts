
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { getAdsByPosition } from "@/lib/db-queries";

// GET /api/ads/[id] - serves public slot ads by position name or returns ad by id
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const { id } = await params;
  const path = new URL(req.url).searchParams.get("path");
  const ads = await getAdsByPosition(id, path);
  const ad = ads[0] ?? null;
  return screenPatchstackResponse((NextResponse.json(
    { ad },
    {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
        Vary: "Host, x-tenant-slug, x-tenant-custom-domain",
      },
    },
  )), req, psProtection);
}

async function updateAd(req: NextRequest, params: Promise<{ id: string }>) {
  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return session;
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const owner = await prisma.ad.findFirst({
      where: { id, ...(tenantId ? { tenantId } : {}) },
      select: { id: true },
    });
    if (!owner) return NextResponse.json({ error: "Ad not found" }, { status: 404 });

    const b = await req.json();
    const data: any = {};
    for (const key of ["name", "position", "imageUrl", "linkUrl", "htmlContent", "bgColor", "textColor", "active"] as const) {
      if (b[key] !== undefined) data[key] = b[key];
    }
    if (b.targetPath !== undefined) data.targetPath = b.targetPath?.trim() || null;
    const startDate = b.startDate ? new Date(b.startDate) : null;
    const endDate = b.endDate ? new Date(b.endDate) : null;

    if (startDate && endDate && endDate < startDate) {
      return NextResponse.json(
        { error: "End date must be after start date" },
        { status: 400 }
      );
    }

    if (b.startDate !== undefined) data.startDate = startDate;
    if (b.endDate !== undefined) data.endDate = endDate;

    return NextResponse.json(await prisma.ad.update({ where: { id }, data }));
  } catch (error) {
    return apiError(error);
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  return screenPatchstackResponse((updateAd(req, params)), req, psProtection);
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  return screenPatchstackResponse((updateAd(req, params)), req, psProtection);
}

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), _, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const owner = await prisma.ad.findFirst({
      where: { id, ...(tenantId ? { tenantId } : {}) },
      select: { id: true },
    });
    if (!owner) return screenPatchstackResponse((NextResponse.json({ error: "Ad not found" }, { status: 404 })), _, psProtection);
    await prisma.ad.delete({ where: { id } });
    return screenPatchstackResponse((NextResponse.json({ success: true })), _, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), _, psProtection);
  }
}
