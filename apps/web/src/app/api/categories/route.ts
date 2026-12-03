
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma, categoryCreateSchema } from "@rayalaseema/db";
import { getCachedActiveCategories, categoriesTag } from "@/lib/cache-utils";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { sanitizeSlug } from "@/lib/slug";
import { pingWebRevalidate } from "@/lib/revalidate-web";

// GET /api/categories - fetch all active categories for the active tenant
export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const reqTenant = await resolveRequestTenant();
  const categories = await getCachedActiveCategories(reqTenant.tenantId, reqTenant.slug);

  return screenPatchstackResponse((NextResponse.json(categories, {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=60",
      Vary: "Host, x-tenant-slug, x-tenant-custom-domain",
    },
  })), psRequest, psProtection);
}

// POST /api/categories - create a tenant-scoped category (ADMIN / EDITOR)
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
    const tenantSlug = req.headers.get("x-tenant-slug");
    const rawBody = await req.json();
    const parsed = categoryCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return screenPatchstackResponse((NextResponse.json(
        { error: "Invalid request body", fieldErrors: parsed.error.flatten().fieldErrors },
        { status: 400 },
      )), req, psProtection);
    }
    const { name, nameEn, slug, color, description, sortOrder, active, parentId } = parsed.data;
    const cleanSlug = sanitizeSlug(slug || nameEn || name);
    if (!cleanSlug) {
      return screenPatchstackResponse((NextResponse.json({ error: "Valid category slug is required" }, { status: 400 })), req, psProtection);
    }
    const existing = await prisma.category.findFirst({
      where: { slug: cleanSlug, tenantId },
      select: { id: true },
    });
    if (existing) {
      return screenPatchstackResponse((NextResponse.json({ error: `Category slug "${cleanSlug}" already exists` }, { status: 409 })), req, psProtection);
    }

    const cat = await prisma.category.create({
      data: {
        name: name.trim(),
        nameEn: nameEn?.trim() || cleanSlug,
        slug: cleanSlug,
        color: color || "#e01b1b",
        description: description?.trim() || null,
        sortOrder: sortOrder ?? 0,
        active: active !== false,
        parentId: parentId || null,
        tenantId,
      },
    });

    pingWebRevalidate([], tenantSlug, [categoriesTag(tenantSlug)]);
    return screenPatchstackResponse((NextResponse.json(cat, { status: 201 })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
