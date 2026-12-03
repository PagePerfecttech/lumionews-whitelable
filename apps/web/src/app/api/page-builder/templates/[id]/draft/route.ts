
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../../patchstack.next";
// Page Builder (Spec #2) - save draft layout. Zod-validates the incoming
// layout JSON; rejects with 400 + zod issues on shape errors so the editor
// can surface them inline.
//
//   PUT /api/page-builder/templates/[id]/draft   { draftLayout }

import { NextRequest, NextResponse } from "next/server";
import { prisma, layoutSchema } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

// (touch) layoutSchema now includes the Columns container block.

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
    if (!body || typeof body !== "object" || body.draftLayout === undefined) {
      return screenPatchstackResponse((NextResponse.json({ error: "draftLayout required" }, { status: 400 })), req, psProtection);
    }

    const parsed = layoutSchema.safeParse(body.draftLayout);
    if (!parsed.success) {
      return screenPatchstackResponse((NextResponse.json(
        { error: "Invalid layout", details: parsed.error.flatten() },
        { status: 400 },
      )), req, psProtection);
    }

    const t = await prisma.template.update({
      where: { id },
      data: { draftLayout: parsed.data as unknown as object },
    });
    return screenPatchstackResponse((NextResponse.json({ ok: true, updatedAt: t.updatedAt })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
