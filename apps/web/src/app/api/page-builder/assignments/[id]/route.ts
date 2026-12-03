
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
// Page Builder (Spec #2) - single-assignment endpoint.
//   PUT    → edit pattern / priority / active / templateId (ADMIN + EDITOR)
//   DELETE → remove                                        (ADMIN + EDITOR)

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
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const tenantFilter = tenantId ? { tenantId } : { tenantId: null };
    const owner = await prisma.templateAssignment.findFirst({ where: { id, ...tenantFilter }, select: { id: true } });
    if (!owner) return screenPatchstackResponse((NextResponse.json({ error: "Assignment not found" }, { status: 404 })), req, psProtection);

    const body = await req.json();
    const data: {
      pattern?: string;
      priority?: number;
      active?: boolean;
      templateId?: string;
    } = {};
    if (typeof body.pattern === "string") data.pattern = body.pattern.trim();
    if (Number.isFinite(Number(body.priority))) data.priority = Number(body.priority);
    if (typeof body.active === "boolean") data.active = body.active;
    if (typeof body.templateId === "string") {
      const tpl = await prisma.template.findFirst({ where: { id: body.templateId, ...tenantFilter }, select: { id: true } });
      if (!tpl) return screenPatchstackResponse((NextResponse.json({ error: "Template not found" }, { status: 404 })), req, psProtection);
      data.templateId = body.templateId;
    }
    if (Object.keys(data).length === 0) {
      return screenPatchstackResponse((NextResponse.json({ error: "Nothing to update" }, { status: 400 })), req, psProtection);
    }
    const a = await prisma.templateAssignment.update({ where: { id }, data });
    return screenPatchstackResponse((NextResponse.json(a)), req, psProtection);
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
    const owner = await prisma.templateAssignment.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!owner) return screenPatchstackResponse((NextResponse.json({ error: "Assignment not found" }, { status: 404 })), _req, psProtection);
    await prisma.templateAssignment.delete({ where: { id } });
    return screenPatchstackResponse((NextResponse.json({ ok: true })), _req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), _req, psProtection);
  }
}
