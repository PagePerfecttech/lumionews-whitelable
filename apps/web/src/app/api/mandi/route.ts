
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { auth } from "@/lib/auth";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";

export const dynamic = "force-dynamic";

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    const session = await auth();
    if (session?.user) {
      const tenantId: string | null = (session.user as any)?.tenantId ?? null;
      const prices = await prisma.mandiPrice.findMany({
        where: tenantId ? { tenantId } : { tenantId: null },
        orderBy: [{ date: "desc" }, { commodity: "asc" }],
        take: 250,
      });
      return screenPatchstackResponse((NextResponse.json(prices)), psRequest, psProtection);
    }

    const reqTenant = await resolveRequestTenant();
    const tWhere = getTenantContentWhere(reqTenant);
    const prices = await prisma.mandiPrice.findMany({
      where: { active: true, ...tWhere },
      orderBy: [{ date: "desc" }, { commodity: "asc" }],
      take: 20,
    });

    return screenPatchstackResponse((NextResponse.json(prices, {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=60",
        Vary: "Host, x-tenant-slug, x-tenant-custom-domain",
      },
    })), psRequest, psProtection);
  } catch {
    return screenPatchstackResponse((NextResponse.json([])), psRequest, psProtection);
  }
}

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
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
      return screenPatchstackResponse((NextResponse.json({ error: "Commodity and market names are required" }, { status: 400 })), req, psProtection);
    }
    if (!Number.isFinite(price) || price <= 0) {
      return screenPatchstackResponse((NextResponse.json({ error: "Price must be a positive number" }, { status: 400 })), req, psProtection);
    }
    if (!Number.isFinite(change)) {
      return screenPatchstackResponse((NextResponse.json({ error: "Invalid change value" }, { status: 400 })), req, psProtection);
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
    return screenPatchstackResponse((NextResponse.json(created, { status: 201 })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
