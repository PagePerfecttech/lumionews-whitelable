
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

// GET /api/epaper/editions?limit=60
// Lists existing e-paper editions across ALL dates (newest first) so the editor
// can show a "Recent editions" panel instead of forcing the operator to guess a
// date in the picker. One row per [date, edition] variant.
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const { searchParams } = new URL(req.url);
    const limit = Math.min(Math.max(Number(searchParams.get("limit")) || 60, 1), 200);

    const tenantSlug = searchParams.get("tenant") || req.headers.get("x-tenant-slug");
    const userRole = (session.user as any)?.role;
    const userTenantId = (session.user as any)?.tenantId ?? null;

    let tenantFilter: any = {};
    if (userRole === "SUPER_ADMIN") {
      if (tenantSlug) {
        tenantFilter = { tenant: { slug: tenantSlug } };
      } else {
        tenantFilter = {};
      }
    } else {
      tenantFilter = userTenantId ? { tenantId: userTenantId } : { tenantId: null };
    }

    const rows = await prisma.epaperEdition.findMany({
      where: tenantFilter,
      select: {
        id: true,
        date: true,
        edition: true,
        status: true,
        workflowState: true,
        pageCount: true,
        pdfUrl: true,
        updatedAt: true,
      },
      orderBy: [{ date: "desc" }, { edition: "asc" }],
      take: limit,
    });

    const editions = rows.map((r) => ({
      id: r.id,
      // @db.Date → serialize as YYYY-MM-DD (UTC slice matches how the editor
      // keys editions by date everywhere else).
      date: r.date.toISOString().slice(0, 10),
      edition: r.edition.includes("_") ? r.edition.split("_").slice(1).join("_") : r.edition,
      status: r.status,
      workflowState: r.workflowState,
      pageCount: r.pageCount,
      pdfUrl: r.pdfUrl,
      updatedAt: r.updatedAt,
    }));

    return screenPatchstackResponse((NextResponse.json({ editions })), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}
