import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireSuperAdmin } from "@/lib/superadmin-guard";
import { signMasterSsoToken } from "@/lib/saas-license";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireSuperAdmin(req);
  if (denied) return denied;

  try {
    const { id } = await context.params;
    const tenant = await prisma.tenant.findUnique({
      where: { id },
      select: { id: true, slug: true, name: true },
    });
    if (!tenant) {
      return NextResponse.json({ success: false, error: "Tenant not found" }, { status: 404 });
    }

    const token = signMasterSsoToken({
      email: "superadmin@newslinks.in",
      name: "NewsLinks Super Admin",
    });

    const url = `/api/auth/master-sso?token=${encodeURIComponent(token)}&tenant=${encodeURIComponent(
      tenant.slug
    )}&redirect=/admin`;

    return NextResponse.json({ success: true, url, slug: tenant.slug });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to generate 1-click SSO link" },
      { status: 500 }
    );
  }
}
