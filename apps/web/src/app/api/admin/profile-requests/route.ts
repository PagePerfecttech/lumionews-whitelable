
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireCan, isAuthError, apiError } from "@/lib/api-utils";

// GET /api/admin/profile-requests?status=PENDING&reporterId=<id>
//
// Lists reporter-initiated profile-change requests for admin review. Defaults
// to PENDING; pass ?status=ALL to see history. Includes the reporter's
// basic identity so the admin UI can render rows without a second lookup.
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const auth = await requireCan("profile-request.review");
  if (isAuthError(auth)) return screenPatchstackResponse((auth), req, psProtection);

  try {
    const url = new URL(req.url);
    const statusParam = url.searchParams.get("status") || "PENDING";
    const reporterId = url.searchParams.get("reporterId");
    const limit = Math.min(Number(url.searchParams.get("limit")) || 100, 500);

    const tenantId: string | null = (auth.user as any)?.tenantId ?? null;
    const where: any = tenantId ? { reporterProfile: { user: { tenantId } } } : {};
    if (statusParam !== "ALL") where.status = statusParam;
    if (reporterId) where.reporterProfileId = reporterId;

    const requests = await prisma.profileUpdateRequest.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: limit,
      include: {
        reporterProfile: {
          select: {
            id: true, fullName: true, kycStatus: true,
            user: { select: { id: true, name: true, email: true, phone: true } },
          },
        },
        reviewedBy: { select: { id: true, name: true, email: true } },
      },
    });

    const pendingCount = await prisma.profileUpdateRequest.count({
      where: {
        status: "PENDING",
        ...(tenantId ? { reporterProfile: { user: { tenantId } } } : {}),
      },
    });

    return screenPatchstackResponse((NextResponse.json({ requests, pendingCount })), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}
