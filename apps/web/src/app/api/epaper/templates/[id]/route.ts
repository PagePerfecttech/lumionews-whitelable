
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

const ALLOWED_TYPES = ["FRONT", "DISTRICT", "SECTION", "BACK"] as const;

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), _, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const t = await prisma.epaperTemplate.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
    });
    if (!t) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), _, psProtection);
    return screenPatchstackResponse((NextResponse.json(t)), _, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), _, psProtection);
  }
}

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
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const existing = await prisma.epaperTemplate.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), req, psProtection);
    const body = await req.json();
    const data: any = {};
    for (const k of ["slug", "name", "type", "defaultLabel", "fillRules", "layout", "sortOrder", "active"]) {
      if (body[k] !== undefined) data[k] = body[k];
    }
    if (data.type && !ALLOWED_TYPES.includes(data.type)) {
      return screenPatchstackResponse((NextResponse.json({ error: "Invalid type" }, { status: 400 })), req, psProtection);
    }
    const t = await prisma.epaperTemplate.update({ where: { id }, data });
    return screenPatchstackResponse((NextResponse.json(t)), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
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
    const existing = await prisma.epaperTemplate.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), _, psProtection);
    await prisma.epaperTemplate.delete({ where: { id } });
    return screenPatchstackResponse((NextResponse.json({ success: true })), _, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), _, psProtection);
  }
}
