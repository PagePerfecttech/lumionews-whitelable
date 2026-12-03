
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { safeHref } from "@/lib/url-safety";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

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
    return screenPatchstackResponse((NextResponse.json(map, { headers: { Vary: "Host, x-tenant-slug" } })), req, psProtection);
  } catch {
    // Fail open - a redirects outage must never 500 the whole site.
    return screenPatchstackResponse((NextResponse.json({})), req, psProtection);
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
    const body = await req.json();
    const rawFrom = typeof body?.fromPath === "string" ? body.fromPath.trim() : "";
    const rawTo = typeof body?.toPath === "string" ? body.toPath.trim() : "";
    const note = typeof body?.note === "string" ? body.note.trim() || null : null;
    const statusCode = body?.statusCode === 307 || body?.statusCode === 301 || body?.statusCode === 302 ? Number(body.statusCode) : 308;

    if (!rawFrom || !rawTo) {
      return screenPatchstackResponse((NextResponse.json({ error: "fromPath and toPath are required" }, { status: 400 })), req, psProtection);
    }
    const fromPath = rawFrom.startsWith("/") ? rawFrom : `/${rawFrom}`;
    const candidateTo = rawTo.startsWith("/") || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawTo) ? rawTo : `/${rawTo}`;
    const toPath = safeHref(candidateTo);
    if (!toPath || toPath.startsWith("#")) {
      return screenPatchstackResponse((NextResponse.json({ error: "Invalid or unsafe redirect destination" }, { status: 400 })), req, psProtection);
    }
    if (fromPath === toPath) {
      return screenPatchstackResponse((NextResponse.json({ error: "fromPath and toPath cannot be identical" }, { status: 400 })), req, psProtection);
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
    return screenPatchstackResponse((NextResponse.json(row, { status: 201 })), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}
