
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const { id } = await params;
    const userRole = (session.user as any)?.role;
    const userTenantId = (session.user as any)?.tenantId ?? null;

    const existing = await prisma.epaperAdAsset.findUnique({
      where: { id },
      select: { tenantId: true },
    });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Ad asset not found" }, { status: 404 })), req, psProtection);
    if (userRole !== "SUPER_ADMIN" && existing.tenantId !== userTenantId) {
      return screenPatchstackResponse((NextResponse.json({ error: "Forbidden: cross-tenant access denied" }, { status: 403 })), req, psProtection);
    }

    const body = await req.json();
    const data: any = {};
    for (const k of ["advertiser", "imageUrl", "linkUrl", "price", "notes", "active"]) {
      if (body[k] !== undefined) data[k] = body[k];
    }
    if (body.validFrom !== undefined) data.validFrom = body.validFrom ? new Date(body.validFrom) : null;
    if (body.validTo !== undefined) data.validTo = body.validTo ? new Date(body.validTo) : null;
    const row = await prisma.epaperAdAsset.update({ where: { id }, data });
    return screenPatchstackResponse((NextResponse.json(row)), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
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
    const userRole = (session.user as any)?.role;
    const userTenantId = (session.user as any)?.tenantId ?? null;

    const existing = await prisma.epaperAdAsset.findUnique({
      where: { id },
      select: { tenantId: true },
    });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Ad asset not found" }, { status: 404 })), _, psProtection);
    if (userRole !== "SUPER_ADMIN" && existing.tenantId !== userTenantId) {
      return screenPatchstackResponse((NextResponse.json({ error: "Forbidden: cross-tenant access denied" }, { status: 403 })), _, psProtection);
    }

    await prisma.epaperAdAsset.delete({ where: { id } });
    return screenPatchstackResponse((NextResponse.json({ ok: true })), _, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), _, psProtection); }
}
