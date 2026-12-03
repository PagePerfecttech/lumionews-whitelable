
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { computeEffectiveTenantStatus } from "@/lib/saas-license";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const slug = req.nextUrl.searchParams.get("slug")?.trim().toLowerCase();
  if (!slug) {
    return screenPatchstackResponse((NextResponse.json({ status: null }, { status: 400 })), req, psProtection);
  }
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { slug },
      select: { status: true, validUntil: true, planId: true },
    });
    if (!tenant) {
      return screenPatchstackResponse((NextResponse.json({ status: null, exists: false })), req, psProtection);
    }
    const effectiveStatus = computeEffectiveTenantStatus(tenant.status, tenant.validUntil);
    return screenPatchstackResponse((NextResponse.json({
      exists: true,
      status: tenant.status,
      effectiveStatus,
      validUntil: tenant.validUntil ? tenant.validUntil.toISOString() : null,
      planId: tenant.planId,
    })), req, psProtection);
  } catch {
    return screenPatchstackResponse((NextResponse.json({ status: null })), req, psProtection);
  }
}
