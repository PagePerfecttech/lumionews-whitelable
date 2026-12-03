
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
// Page Builder (Spec #2) - single-composite endpoint.

import { NextRequest, NextResponse } from "next/server";
import { prisma, compositeBlocksSchema, Prisma } from "@rayalaseema/db";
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
    const c = await prisma.compositeBlock.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
    });
    if (!c) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), _req, psProtection);
    return screenPatchstackResponse((NextResponse.json(c)), _req, psProtection);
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
    const owner = await prisma.compositeBlock.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!owner) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), req, psProtection);
    const body = await req.json();
    const data: Prisma.CompositeBlockUpdateInput = {};
    if (typeof body.name === "string") data.name = body.name.trim();
    if (Object.prototype.hasOwnProperty.call(body, "description")) {
      data.description = body.description ? String(body.description) : null;
    }
    if (Array.isArray(body.blocks)) {
      const parsed = compositeBlocksSchema.safeParse(body.blocks);
      if (!parsed.success) {
        return screenPatchstackResponse((NextResponse.json(
          { error: "Invalid blocks payload", details: parsed.error.flatten() },
          { status: 400 },
        )), req, psProtection);
      }
      data.blocks = parsed.data as unknown as Prisma.InputJsonValue;
    }
    if (Object.keys(data).length === 0) {
      return screenPatchstackResponse((NextResponse.json({ error: "Nothing to update" }, { status: 400 })), req, psProtection);
    }
    const c = await prisma.compositeBlock.update({ where: { id }, data });
    return screenPatchstackResponse((NextResponse.json(c)), req, psProtection);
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

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), _req, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const owner = await prisma.compositeBlock.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!owner) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), _req, psProtection);
    await prisma.compositeBlock.delete({ where: { id } });
    return screenPatchstackResponse((NextResponse.json({ ok: true })), _req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), _req, psProtection);
  }
}
