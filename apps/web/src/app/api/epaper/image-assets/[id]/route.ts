import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR"]);
  if (isAuthError(session)) return session;
  try {
    const { id } = await params;
    const userRole = (session.user as any)?.role;
    const userTenantId = (session.user as any)?.tenantId ?? null;

    const existing = await prisma.epaperImageAsset.findUnique({
      where: { id },
      select: { tenantId: true },
    });
    if (!existing) return NextResponse.json({ error: "Image asset not found" }, { status: 404 });
    if (userRole !== "SUPER_ADMIN" && existing.tenantId !== userTenantId) {
      return NextResponse.json({ error: "Forbidden: cross-tenant access denied" }, { status: 403 });
    }

    const body = await req.json();
    const data: any = {};
    for (const k of ["category", "title", "imageUrl", "caption", "tags", "active"]) {
      if (body[k] !== undefined) data[k] = body[k];
    }
    const row = await prisma.epaperImageAsset.update({ where: { id }, data });
    return NextResponse.json(row);
  } catch (e) { return apiError(e); }
}

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return session;
  try {
    const { id } = await params;
    const userRole = (session.user as any)?.role;
    const userTenantId = (session.user as any)?.tenantId ?? null;

    const existing = await prisma.epaperImageAsset.findUnique({
      where: { id },
      select: { tenantId: true },
    });
    if (!existing) return NextResponse.json({ error: "Image asset not found" }, { status: 404 });
    if (userRole !== "SUPER_ADMIN" && existing.tenantId !== userTenantId) {
      return NextResponse.json({ error: "Forbidden: cross-tenant access denied" }, { status: 403 });
    }

    await prisma.epaperImageAsset.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) { return apiError(e); }
}
