import { NextRequest, NextResponse } from "next/server";
import { prisma, categoryUpdateSchema } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { pingWebRevalidate } from "@/lib/revalidate-web";
import { categoriesTag, categoryTag } from "@/lib/cache-utils";
import { sanitizeSlug } from "@/lib/slug";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return session;
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const tenantSlug = req.headers.get("x-tenant-slug");
    const existing = await prisma.category.findFirst({
      where: { id, ...(tenantId ? { tenantId } : {}) },
      select: { id: true, slug: true, tenantId: true },
    });
    if (!existing) return NextResponse.json({ error: "Category not found" }, { status: 404 });

    const rawBody = await req.json();
    const parsed = categoryUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid request body",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }
    const b = parsed.data as Record<string, any>;
    const data: any = {};
    for (const key of ["name", "nameEn", "slug", "color", "description", "sortOrder", "active", "parentId"] as const) {
      if (b[key] !== undefined) data[key] = b[key];
    }
    if (typeof data.slug === "string") {
      data.slug = sanitizeSlug(data.slug);
      if (!data.slug) return NextResponse.json({ error: "Invalid slug" }, { status: 400 });
      const dupe = await prisma.category.findFirst({
        where: { slug: data.slug, tenantId: existing.tenantId, id: { not: id } },
        select: { id: true },
      });
      if (dupe) return NextResponse.json({ error: "Slug already exists" }, { status: 409 });
    }
    const cat = await prisma.category.update({ where: { id }, data });
    pingWebRevalidate([`/${cat.slug}`], tenantSlug, [
      categoriesTag(tenantSlug),
      categoryTag(cat.slug, tenantSlug),
    ]);
    return NextResponse.json(cat);
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return session;
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const tenantSlug = req.headers.get("x-tenant-slug");
    const existing = await prisma.category.findFirst({
      where: { id, ...(tenantId ? { tenantId } : {}) },
      select: { id: true, slug: true },
    });
    if (!existing) return NextResponse.json({ error: "Category not found" }, { status: 404 });
    await prisma.category.delete({ where: { id } });
    pingWebRevalidate([], tenantSlug, [categoriesTag(tenantSlug), categoryTag(existing.slug, tenantSlug)]);
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiError(error);
  }
}
