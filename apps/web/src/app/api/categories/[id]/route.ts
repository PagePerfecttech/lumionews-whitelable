
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma, categoryUpdateSchema } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { pingWebRevalidate } from "@/lib/revalidate-web";
import { categoriesTag, categoryTag } from "@/lib/cache-utils";
import { sanitizeSlug } from "@/lib/slug";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const tenantSlug = req.headers.get("x-tenant-slug");
    const existing = await prisma.category.findFirst({
      where: { id, ...(tenantId ? { tenantId } : {}) },
      select: { id: true, slug: true, tenantId: true },
    });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Category not found" }, { status: 404 })), req, psProtection);

    const rawBody = await req.json();
    const parsed = categoryUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return screenPatchstackResponse((NextResponse.json(
        {
          error: "Invalid request body",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      )), req, psProtection);
    }
    const b = parsed.data as Record<string, any>;
    const data: any = {};
    for (const key of ["name", "nameEn", "slug", "color", "description", "sortOrder", "active", "parentId"] as const) {
      if (b[key] !== undefined) data[key] = b[key];
    }
    if (typeof data.slug === "string") {
      data.slug = sanitizeSlug(data.slug);
      if (!data.slug) return screenPatchstackResponse((NextResponse.json({ error: "Invalid slug" }, { status: 400 })), req, psProtection);
      const dupe = await prisma.category.findFirst({
        where: { slug: data.slug, tenantId: existing.tenantId, id: { not: id } },
        select: { id: true },
      });
      if (dupe) return screenPatchstackResponse((NextResponse.json({ error: "Slug already exists" }, { status: 409 })), req, psProtection);
    }
    const cat = await prisma.category.update({ where: { id }, data });
    pingWebRevalidate([`/${cat.slug}`], tenantSlug, [
      categoriesTag(tenantSlug),
      categoryTag(cat.slug, tenantSlug),
    ]);
    return screenPatchstackResponse((NextResponse.json(cat)), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const tenantSlug = req.headers.get("x-tenant-slug");
    const existing = await prisma.category.findFirst({
      where: { id, ...(tenantId ? { tenantId } : {}) },
      select: { id: true, slug: true },
    });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Category not found" }, { status: 404 })), req, psProtection);
    await prisma.category.delete({ where: { id } });
    pingWebRevalidate([], tenantSlug, [categoriesTag(tenantSlug), categoryTag(existing.slug, tenantSlug)]);
    return screenPatchstackResponse((NextResponse.json({ success: true })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
