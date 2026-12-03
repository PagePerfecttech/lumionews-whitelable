
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../../../patchstack.next";
// Page Builder (Spec #2) - restore a TemplateVersion into the template's
// draftLayout (NOT the published layout). The operator reviews the
// restored draft in the editor and then publishes when ready.
//
//   POST /api/page-builder/templates/[id]/restore/[versionId]

import { NextRequest, NextResponse } from "next/server";
import { prisma, layoutSchema } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; versionId: string }> },
) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), _req, psProtection);
  try {
    const { id, versionId } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const owner = await prisma.template.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!owner) return screenPatchstackResponse((NextResponse.json({ error: "Template not found" }, { status: 404 })), _req, psProtection);
    const version = await prisma.templateVersion.findUnique({ where: { id: versionId } });
    if (!version || version.templateId !== id) {
      return screenPatchstackResponse((NextResponse.json({ error: "Version not found for this template" }, { status: 404 })), _req, psProtection);
    }
    const parsed = layoutSchema.safeParse(version.layout);
    if (!parsed.success) {
      return screenPatchstackResponse((NextResponse.json(
        { error: "Stored snapshot is malformed and cannot be restored", details: parsed.error.flatten() },
        { status: 400 },
      )), _req, psProtection);
    }
    await prisma.template.update({
      where: { id },
      data: { draftLayout: parsed.data as unknown as object },
    });
    return screenPatchstackResponse((NextResponse.json({ ok: true })), _req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), _req, psProtection);
  }
}
