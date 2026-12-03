
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
// Page Builder (Spec #2) - assignments collection endpoint.
//   GET  → list (joined with template name + publish state) - any session
//   POST → create - ADMIN + EDITOR
//          body: { templateId, pattern, priority?, active? }

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), psRequest, psProtection);
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const rows = await prisma.templateAssignment.findMany({
      where: tenantId ? { tenantId } : { tenantId: null },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      include: {
        template: { select: { id: true, name: true, slug: true, isPublished: true } },
      },
    });
    return screenPatchstackResponse((NextResponse.json(rows)), psRequest, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), psRequest, psProtection);
  }
}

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
    const body = await req.json();
    const templateId = String(body.templateId || "");
    const pattern = String(body.pattern || "").trim();
    if (!templateId || !pattern) {
      return screenPatchstackResponse((NextResponse.json(
        { error: "templateId and pattern are required" },
        { status: 400 },
      )), req, psProtection);
    }

    const tpl = await prisma.template.findFirst({
      where: { id: templateId, ...(tenantId ? { tenantId } : { tenantId: null }) },
    });
    if (!tpl) return screenPatchstackResponse((NextResponse.json({ error: "Template not found" }, { status: 404 })), req, psProtection);

    const a = await prisma.templateAssignment.create({
      data: {
        templateId,
        pattern,
        priority: Number.isFinite(Number(body.priority)) ? Number(body.priority) : 10,
        active: body.active ?? true,
        tenantId,
      },
    });
    return screenPatchstackResponse((NextResponse.json(a, { status: 201 })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
