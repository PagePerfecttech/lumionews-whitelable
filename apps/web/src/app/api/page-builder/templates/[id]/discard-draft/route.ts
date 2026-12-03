
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../../patchstack.next";
// Page Builder (Spec #2) - clear the in-progress draft. The next time the
// editor opens this template it sees the published layout again.

import { NextRequest, NextResponse } from "next/server";
import { prisma, Prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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
    const existing = await prisma.template.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), _req, psProtection);
    await prisma.template.update({ where: { id }, data: { draftLayout: Prisma.DbNull } });
    return screenPatchstackResponse((NextResponse.json({ ok: true })), _req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), _req, psProtection);
  }
}
