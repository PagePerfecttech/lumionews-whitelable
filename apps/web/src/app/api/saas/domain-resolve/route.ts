import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { computeEffectiveTenantStatus } from "@/lib/saas-license";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const rawHost = req.nextUrl.searchParams.get("host")?.trim().toLowerCase() || "";
  const cleanHost = rawHost.split(":")[0].replace(/^www\./, "");
  if (!cleanHost) {
    return NextResponse.json({ slug: null, status: null }, { status: 400 });
  }

  try {
    const tenant = await prisma.tenant.findFirst({
      where: {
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
    return NextResponse.json({
      slug: tenant?.slug ?? null,
      status: tenant?.status ?? null,
      effectiveStatus,
    });
  } catch {
    return NextResponse.json({ slug: null, status: null });
  }
}
