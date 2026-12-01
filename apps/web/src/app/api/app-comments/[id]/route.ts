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
  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return session;
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const denied = await checkMobileFeature(tenantId);
    if (denied) return denied;

    const { hidden } = await req.json();
    if (typeof hidden !== "boolean") {
      return NextResponse.json({ error: "hidden must be a boolean" }, { status: 400 });
    }
    const existing = await prisma.appComment.findFirst({
      where: { id, content: tenantId ? { tenantId } : { tenantId: null } },
      select: { id: true },
    });
    if (!existing) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

    const comment = await prisma.appComment.update({ where: { id }, data: { hidden } });
    return NextResponse.json(comment);
  } catch (error) {
    return apiError(error);
  }
}

// DELETE - hard delete. Cascades to replies/likes/reports via schema FKs.
export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return session;
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const denied = await checkMobileFeature(tenantId);
    if (denied) return denied;

    const existing = await prisma.appComment.findFirst({
      where: { id, content: tenantId ? { tenantId } : { tenantId: null } },
      select: { id: true },
    });
    if (!existing) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

    await prisma.appComment.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiError(error);
  }
}
