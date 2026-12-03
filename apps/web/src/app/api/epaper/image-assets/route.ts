
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

const CATEGORIES = ["CARTOON", "CLASSIFIED", "MASTHEAD", "PHOTO", "GRAPHIC", "OTHER"] as const;

// GET /api/epaper/image-assets?category=CARTOON&q=...&active=1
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
    const category = sp.get("category");
    const q = (sp.get("q") || "").trim();
    const activeOnly = sp.get("active") === "1";

    const userRole = (session.user as any)?.role;
    const userTenantId = (session.user as any)?.tenantId ?? null;
    const tenantSlug = sp.get("tenant") || req.headers.get("x-tenant-slug");

    let tenantWhere: any = {};
    if (userRole === "SUPER_ADMIN" && tenantSlug) {
      tenantWhere = { tenant: { slug: tenantSlug } };
    } else if (userRole === "SUPER_ADMIN" && !tenantSlug) {
      tenantWhere = {};
    } else {
      tenantWhere = userTenantId ? { tenantId: userTenantId } : { tenantId: null };
    }

    const where: any = { ...tenantWhere };
    if (category && CATEGORIES.includes(category as any)) where.category = category;
    if (activeOnly) where.active = true;
    if (q) where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { tags: { contains: q, mode: "insensitive" } },
    ];
    const rows = await prisma.epaperImageAsset.findMany({
      where, orderBy: { createdAt: "desc" }, take: 200,
    });
    return screenPatchstackResponse((NextResponse.json(rows)), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
}

// POST /api/epaper/image-assets - create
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
    const { category, title, imageUrl, caption, tags, active } = body;
    if (!title || !imageUrl) return screenPatchstackResponse((NextResponse.json({ error: "title + imageUrl required" }, { status: 400 })), req, psProtection);
    if (category && !CATEGORIES.includes(category)) {
      return screenPatchstackResponse((NextResponse.json({ error: "Invalid category" }, { status: 400 })), req, psProtection);
    }
    const userTenantId = (session.user as any)?.tenantId ?? null;

    const row = await prisma.epaperImageAsset.create({
      data: {
        category: category || "OTHER",
        title, imageUrl,
        tenantId: userTenantId,
        caption: caption || null,
        tags: tags || null,
        active: active !== false,
      },
    });
    return screenPatchstackResponse((NextResponse.json(row, { status: 201 })), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
}
