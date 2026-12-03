
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { getTenantLicenseStatus } from "@/lib/saas-license";

export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    if (tenantId) {
      const license = await getTenantLicenseStatus(tenantId, "id");
      if (license?.features && !license.features.enableMobileApi) {
        return screenPatchstackResponse((NextResponse.json({ error: "Mobile app comments require the Bundle plan." }, { status: 403 })), req, psProtection);
      }
    }

    const view = req.nextUrl.searchParams.get("view") === "reported" ? "reported" : "all";
    const page = Math.max(1, Number(req.nextUrl.searchParams.get("page")) || 1);
    const pageSize = 50;
    const tenantFilter = tenantId ? { content: { tenantId } } : {};

    if (view === "reported") {
      const rows = await prisma.appComment.findMany({
        where: { reports: { some: {} }, ...tenantFilter },
        include: {
          user: { select: { id: true, name: true, email: true, blocked: true } },
          content: { select: { title: true, slug: true } },
          reports: { select: { reason: true } },
          _count: { select: { reports: true } },
        },
        orderBy: { reports: { _count: "desc" } },
        take: 200,
      });
      const comments = rows.map(({ _count, reports, ...rest }) => ({
        ...rest,
        reportCount: _count.reports,
        reasons: reports.map((r) => r.reason).filter(Boolean),
      }));
      return screenPatchstackResponse((NextResponse.json({ comments, total: comments.length })), req, psProtection);
    }

    const [rows, total] = await Promise.all([
      prisma.appComment.findMany({
        where: tenantFilter,
        include: {
          user: { select: { id: true, name: true, email: true, blocked: true } },
          content: { select: { title: true, slug: true } },
          _count: { select: { reports: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.appComment.count({ where: tenantFilter }),
    ]);
    const comments = rows.map(({ _count, ...rest }) => ({ ...rest, reportCount: _count.reports }));
    return screenPatchstackResponse((NextResponse.json({ comments, total, page, pageSize })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
