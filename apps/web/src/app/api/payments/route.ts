
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
// /api/payments - list ContentPayment rows for the admin /payments page.
// Admin-only. Optional `status` filter ("ALL" or any PaymentStatus value).
//
// Each row joins through Content so the table can show article title +
// category + reporter without N+1 lookups.
import { NextRequest, NextResponse } from "next/server";
import { prisma, PaymentStatus } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

const VALID_STATUSES = new Set(Object.values(PaymentStatus));

export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const { searchParams } = new URL(req.url);
    const statusParam = (searchParams.get("status") || "ALL").toUpperCase();
    const limit = Math.min(parseInt(searchParams.get("limit") || "100") || 100, 500);

    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const baseWhere: any = tenantId ? { tenantId } : { tenantId: null };
    const where: any = { ...baseWhere };
    if (statusParam !== "ALL") {
      if (!VALID_STATUSES.has(statusParam as any)) {
        return screenPatchstackResponse((NextResponse.json({ error: `Invalid status '${statusParam}'` }, { status: 400 })), req, psProtection);
      }
      where.status = statusParam;
    }

    const payments = await prisma.contentPayment.findMany({
      where,
      include: {
        content: {
          select: {
            id: true,
            title: true,
            slug: true,
            status: true,
            category: { select: { name: true, nameEn: true, slug: true, color: true } },
          },
        },
        journalist: { select: { id: true, name: true, email: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: limit,
    });

    const counts = await prisma.contentPayment.groupBy({
      by: ["status"],
      where: baseWhere,
      _count: true,
    });
    const countMap: Record<string, number> = {};
    counts.forEach((c) => (countMap[c.status] = c._count));

    return screenPatchstackResponse((NextResponse.json({ payments, counts: countMap })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
