import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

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

export async function POST(req: NextRequest) {
  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return session;
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const body = await req.json();
    const rawFrom = typeof body?.fromPath === "string" ? body.fromPath.trim() : "";
    const rawTo = typeof body?.toPath === "string" ? body.toPath.trim() : "";
    const note = typeof body?.note === "string" ? body.note.trim() || null : null;
    const statusCode = body?.statusCode === 307 || body?.statusCode === 301 || body?.statusCode === 302 ? Number(body.statusCode) : 308;

    if (!rawFrom || !rawTo) {
      return NextResponse.json({ error: "fromPath and toPath are required" }, { status: 400 });
    }
    const fromPath = rawFrom.startsWith("/") ? rawFrom : `/${rawFrom}`;
    const toPath = rawTo.startsWith("/") || /^https?:\/\//i.test(rawTo) ? rawTo : `/${rawTo}`;
    if (fromPath === toPath) {
      return NextResponse.json({ error: "fromPath and toPath cannot be identical" }, { status: 400 });
    }

    const existing = await prisma.redirect.findFirst({
      where: { fromPath, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    const row = existing
      ? await prisma.redirect.update({
          where: { id: existing.id },
          data: { toPath, statusCode, note },
        })
      : await prisma.redirect.create({
          data: { fromPath, toPath, statusCode, note, tenantId },
        });
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return apiError(e);
  }
}
