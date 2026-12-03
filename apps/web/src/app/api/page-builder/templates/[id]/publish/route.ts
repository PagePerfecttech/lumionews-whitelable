
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../../patchstack.next";
// Page Builder (Spec #2) - publish draft.
//
//   POST /api/page-builder/templates/[id]/publish   { editNote? }
//
// 1. Re-validates the draft (or current layout if no draft) against the
//    shared Zod schema. Refuses to publish a malformed layout.
// 2. Snapshots the soon-to-be-published layout into TemplateVersion so
//    history (G1 #170) gets the entry automatically.
// 3. Copies draftLayout → layout, clears draftLayout, sets isPublished +
//    publishedAt.
// All three writes happen in a single Prisma transaction so a partial
// failure can't leave the template half-published.

import { NextRequest, NextResponse } from "next/server";
import { prisma, layoutSchema, Prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const editNote = body?.editNote ? String(body.editNote) : null;

    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const tpl = await prisma.template.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
    });
    if (!tpl) return screenPatchstackResponse((NextResponse.json({ error: "Template not found" }, { status: 404 })), req, psProtection);

    const candidate = tpl.draftLayout ?? tpl.layout;
    const parsed = layoutSchema.safeParse(candidate);
    if (!parsed.success) {
      return screenPatchstackResponse((NextResponse.json(
        { error: "Cannot publish - layout is invalid", details: parsed.error.flatten() },
        { status: 400 },
      )), req, psProtection);
    }

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      await tx.templateVersion.create({
        data: {
          templateId: id,
          layout: parsed.data as unknown as object,
          editedById: session.user.id,
          editNote,
        },
      });
      return tx.template.update({
        where: { id },
        data: {
          layout: parsed.data as unknown as object,
          draftLayout: Prisma.DbNull,
          isPublished: true,
          publishedAt: now,
        },
      });
    });

    return screenPatchstackResponse((NextResponse.json({ ok: true, publishedAt: updated.publishedAt })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
