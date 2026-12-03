
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireSuperAdmin } from "@/lib/superadmin-guard";
import { signMasterSsoToken } from "@/lib/saas-license";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const denied = await requireSuperAdmin(req);
  if (denied) return screenPatchstackResponse((denied), req, psProtection);

  try {
    const { id } = await context.params;
    const tenant = await prisma.tenant.findUnique({
      where: { id },
      select: { id: true, slug: true, name: true },
    });
    if (!tenant) {
      return screenPatchstackResponse((NextResponse.json({ success: false, error: "Tenant not found" }, { status: 404 })), req, psProtection);
    }

    const token = signMasterSsoToken({
      email: "superadmin@newslinks.in",
      name: "NewsLinks Super Admin",
      tenantSlug: tenant.slug,
    });

    const url = `/api/auth/master-sso?token=${encodeURIComponent(token)}&tenant=${encodeURIComponent(
      tenant.slug
    )}&redirect=/admin`;

    return screenPatchstackResponse((NextResponse.json({ success: true, url, slug: tenant.slug })), req, psProtection);
  } catch (err: any) {
    console.error("[SuperAdmin SSO Error]:", err?.message);
    return screenPatchstackResponse((NextResponse.json(
      { success: false, error: "Failed to generate 1-click SSO link" },
      { status: 500 }
    )), req, psProtection);
  }
}
