
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

// PATCH /api/precious-metals/[id]
// Accepts any subset of { active, pricePerGram, source } so the admin row
// actions (eye toggle, inline price edit) reuse one route.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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
    const owner = await prisma.preciousMetalRate.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!owner) return screenPatchstackResponse((NextResponse.json({ error: "Rate not found" }, { status: 404 })), req, psProtection);
    const body = await req.json();
    const data: { active?: boolean; pricePerGram?: number; source?: string | null } = {};

    if (typeof body.active === "boolean") data.active = body.active;
    if (body.pricePerGram !== undefined) {
      const p = Number(body.pricePerGram);
      if (!Number.isFinite(p) || p <= 0) {
        return screenPatchstackResponse((NextResponse.json({ error: "Price must be a positive number" }, { status: 400 })), req, psProtection);
      }
      data.pricePerGram = p;
    }
    if (body.source !== undefined) {
      data.source = body.source ? String(body.source).trim() : null;
    }
    if (Object.keys(data).length === 0) {
      return screenPatchstackResponse((NextResponse.json({ error: "No editable fields provided" }, { status: 400 })), req, psProtection);
    }
    const updated = await prisma.preciousMetalRate.update({ where: { id }, data });
    return screenPatchstackResponse((NextResponse.json(updated)), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}

// DELETE /api/precious-metals/[id] - ADMIN only (same gate as /api/mandi/[id]).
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
    const owner = await prisma.preciousMetalRate.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!owner) return screenPatchstackResponse((NextResponse.json({ error: "Rate not found" }, { status: 404 })), _, psProtection);
    await prisma.preciousMetalRate.delete({ where: { id } });
    return screenPatchstackResponse((NextResponse.json({ success: true })), _, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), _, psProtection);
  }
}
