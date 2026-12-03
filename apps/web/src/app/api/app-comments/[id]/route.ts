
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { getTenantLicenseStatus } from "@/lib/saas-license";

async function checkMobileFeature(tenantId: string | null) {
  if (!tenantId) return null;
  const license = await getTenantLicenseStatus(tenantId, "id");
  if (license?.features && !license.features.enableMobileApi) {
    return NextResponse.json({ error: "Mobile app comments require the Bundle plan." }, { status: 403 });
  }
  return null;
}

// PATCH { hidden: boolean } - toggle hide/unhide on a mobile app comment.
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
    const denied = await checkMobileFeature(tenantId);
    if (denied) return screenPatchstackResponse((denied), req, psProtection);

    const { hidden } = await req.json();
    if (typeof hidden !== "boolean") {
      return screenPatchstackResponse((NextResponse.json({ error: "hidden must be a boolean" }, { status: 400 })), req, psProtection);
    }
    const existing = await prisma.appComment.findFirst({
      where: { id, content: tenantId ? { tenantId } : { tenantId: null } },
      select: { id: true },
    });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Comment not found" }, { status: 404 })), req, psProtection);

    const comment = await prisma.appComment.update({ where: { id }, data: { hidden } });
    return screenPatchstackResponse((NextResponse.json(comment)), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}

// DELETE - hard delete. Cascades to replies/likes/reports via schema FKs.
export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), _, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const denied = await checkMobileFeature(tenantId);
    if (denied) return screenPatchstackResponse((denied), _, psProtection);

    const existing = await prisma.appComment.findFirst({
      where: { id, content: tenantId ? { tenantId } : { tenantId: null } },
      select: { id: true },
    });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Comment not found" }, { status: 404 })), _, psProtection);

    await prisma.appComment.delete({ where: { id } });
    return screenPatchstackResponse((NextResponse.json({ success: true })), _, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), _, psProtection);
  }
}
