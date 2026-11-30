import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { computeEffectiveTenantStatus } from "@/lib/saas-license";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("slug")?.trim().toLowerCase();
  if (!slug) {
    return NextResponse.json({ status: null }, { status: 400 });
  }
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { slug },
      select: { status: true, validUntil: true, planId: true },
    });
    if (!tenant) {
      return NextResponse.json({ status: null, exists: false });
    }
    const effectiveStatus = computeEffectiveTenantStatus(tenant.status, tenant.validUntil);
    return NextResponse.json({
      exists: true,
      status: tenant.status,
      effectiveStatus,
      validUntil: tenant.validUntil ? tenant.validUntil.toISOString() : null,
      planId: tenant.planId,
    });
  } catch {
    return NextResponse.json({ status: null });
  }
}
