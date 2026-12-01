import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { getTenantLicenseStatus } from "@/lib/saas-license";

// PATCH { blocked: boolean } - block/unblock an AppUser (mobile app
// account). Scoped strictly to caller's tenantId.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return session;
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    if (tenantId) {
      const license = await getTenantLicenseStatus(tenantId, "id");
      if (license?.features && !license.features.enableMobileApi) {
        return NextResponse.json({ error: "Mobile app comments require the Bundle plan." }, { status: 403 });
      }
    }

    const { blocked } = await req.json();
    if (typeof blocked !== "boolean") {
      return NextResponse.json({ error: "blocked must be a boolean" }, { status: 400 });
    }
    const existing = await prisma.appUser.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!existing) return NextResponse.json({ error: "App user not found" }, { status: 404 });

    const user = await prisma.appUser.update({ where: { id }, data: { blocked } });
    return NextResponse.json(user);
  } catch (error) {
    return apiError(error);
  }
}
