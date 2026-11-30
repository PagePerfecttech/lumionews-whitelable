import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const slugParam = req.nextUrl.searchParams.get("tenant");
    const reqTenant = await resolveRequestTenant(slugParam);
    const tWhere = getTenantContentWhere(reqTenant);
    const rows = await prisma.redirect.findMany({
      where: tWhere,
      select: { fromPath: true, toPath: true, statusCode: true },
    });
    const map: Record<string, { to: string; status: number }> = {};
    for (const r of rows) map[r.fromPath] = { to: r.toPath, status: r.statusCode };
    return NextResponse.json(map, { headers: { Vary: "Host, x-tenant-slug" } });
  } catch {
    // Fail open - a redirects outage must never 500 the whole site.
    return NextResponse.json({});
  }
}
