
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

// GET /api/epaper/ad-assets?active=1
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const activeOnly = req.nextUrl.searchParams.get("active") === "1";
    const userRole = (session.user as any)?.role;
    const userTenantId = (session.user as any)?.tenantId ?? null;
    const tenantSlug = req.nextUrl.searchParams.get("tenant") || req.headers.get("x-tenant-slug");

    let tenantWhere: any = {};
    if (userRole === "SUPER_ADMIN" && tenantSlug) {
      tenantWhere = { tenant: { slug: tenantSlug } };
    } else if (userRole === "SUPER_ADMIN" && !tenantSlug) {
      tenantWhere = {};
    } else {
      tenantWhere = userTenantId ? { tenantId: userTenantId } : { tenantId: null };
    }

    const rows = await prisma.epaperAdAsset.findMany({
      where: {
        ...(activeOnly ? { active: true } : {}),
        ...tenantWhere,
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return screenPatchstackResponse((NextResponse.json(rows)), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
}

// POST /api/epaper/ad-assets - create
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
    const { advertiser, imageUrl, linkUrl, validFrom, validTo, price, notes, active } = body;
    if (!advertiser || !imageUrl) return screenPatchstackResponse((NextResponse.json({ error: "advertiser + imageUrl required" }, { status: 400 })), req, psProtection);
    const userTenantId = (session.user as any)?.tenantId ?? null;

    const row = await prisma.epaperAdAsset.create({
      data: {
        advertiser, imageUrl,
        tenantId: userTenantId,
        linkUrl: linkUrl || null,
        validFrom: validFrom ? new Date(validFrom) : null,
        validTo: validTo ? new Date(validTo) : null,
        price: typeof price === "number" ? price : null,
        notes: notes || null,
        active: active !== false,
      },
    });
    return screenPatchstackResponse((NextResponse.json(row, { status: 201 })), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
}
