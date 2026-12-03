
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

  const rawHost = req.nextUrl.searchParams.get("host")?.trim().toLowerCase() || "";
  const cleanHost = rawHost.split(":")[0].replace(/^www\./, "");
  if (!cleanHost) {
    return screenPatchstackResponse((NextResponse.json({ slug: null, status: null }, { status: 400 })), req, psProtection);
  }

  try {
    const tenant = await prisma.tenant.findFirst({
      where: {
        customDomainVerified: true,
        OR: [
          { customDomain: cleanHost },
          { customDomain: `www.${cleanHost}` },
        ],
      },
      select: { slug: true, status: true, validUntil: true },
    });
    const effectiveStatus = tenant
      ? computeEffectiveTenantStatus(tenant.status, tenant.validUntil)
      : null;
    return screenPatchstackResponse((NextResponse.json({
      slug: tenant?.slug ?? null,
      status: tenant?.status ?? null,
      effectiveStatus,
    })), req, psProtection);
  } catch {
    return screenPatchstackResponse((NextResponse.json({ slug: null, status: null })), req, psProtection);
  }
}
