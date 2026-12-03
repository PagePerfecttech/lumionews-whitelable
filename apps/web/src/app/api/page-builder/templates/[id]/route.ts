
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
// Page Builder (Spec #2) - single-template endpoint.
//
//   GET    → fetch (any signed-in session)
//   PUT    → rename / re-describe (ADMIN + EDITOR)
//   DELETE → delete (+ cascade assignments + versions) - ADMIN only

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), _req, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const t = await prisma.template.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      include: {
        _count: { select: { versions: true } },
        assignments: { orderBy: { priority: "desc" } },
      },
    });
    if (!t) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), _req, psProtection);
    return screenPatchstackResponse((NextResponse.json(t)), _req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), _req, psProtection);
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
    const existing = await prisma.template.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), req, psProtection);
    const body = await req.json();
    const data: { name?: string; description?: string | null } = {};
    if (typeof body.name === "string") data.name = body.name.trim();
    if (Object.prototype.hasOwnProperty.call(body, "description")) {
      data.description = body.description ? String(body.description) : null;
    }
    if (Object.keys(data).length === 0) {
      return screenPatchstackResponse((NextResponse.json({ error: "Nothing to update" }, { status: 400 })), req, psProtection);
    }
    const t = await prisma.template.update({ where: { id }, data });
    return screenPatchstackResponse((NextResponse.json(t)), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), _req, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const existing = await prisma.template.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), _req, psProtection);
    await prisma.template.delete({ where: { id } });
    return screenPatchstackResponse((NextResponse.json({ ok: true })), _req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), _req, psProtection);
  }
}
