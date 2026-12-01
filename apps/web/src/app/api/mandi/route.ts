import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { auth } from "@/lib/auth";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth();
    if (session?.user) {
      const tenantId: string | null = (session.user as any)?.tenantId ?? null;
      const prices = await prisma.mandiPrice.findMany({
        where: tenantId ? { tenantId } : { tenantId: null },
        orderBy: [{ date: "desc" }, { commodity: "asc" }],
        take: 250,
      });
      return NextResponse.json(prices);
    }

    const reqTenant = await resolveRequestTenant();
    const tWhere = getTenantContentWhere(reqTenant);
    const prices = await prisma.mandiPrice.findMany({
      where: { active: true, ...tWhere },
      orderBy: [{ date: "desc" }, { commodity: "asc" }],
      take: 20,
    });

    return NextResponse.json(prices, {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=60",
        Vary: "Host, x-tenant-slug, x-tenant-custom-domain",
      },
    });
  } catch {
    return NextResponse.json([]);
  }
}

export async function POST(req: NextRequest) {
  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return session;
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const b = await req.json();
    const commodity = typeof b?.commodity === "string" ? b.commodity.trim() : "";
    const commodityEn = typeof b?.commodityEn === "string" ? b.commodityEn.trim() : "";
    const market = typeof b?.market === "string" ? b.market.trim() : "";
    const marketEn = typeof b?.marketEn === "string" ? b.marketEn.trim() : "";
    const price = Number(b?.price);
    const change = b?.change !== undefined ? Number(b.change) : 0;
    const unit = typeof b?.unit === "string" && b.unit.trim() ? b.unit.trim() : "క్వింటల్";

    if (!commodity || !commodityEn || !market || !marketEn) {
      return NextResponse.json({ error: "Commodity and market names are required" }, { status: 400 });
    }
    if (!Number.isFinite(price) || price <= 0) {
      return NextResponse.json({ error: "Price must be a positive number" }, { status: 400 });
    }
    if (!Number.isFinite(change)) {
      return NextResponse.json({ error: "Invalid change value" }, { status: 400 });
    }

    const created = await prisma.mandiPrice.create({
      data: {
        commodity,
        commodityEn,
        market,
        marketEn,
        price,
        change,
        unit,
        active: b?.active === undefined ? true : Boolean(b.active),
        tenantId,
      },
    });
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
