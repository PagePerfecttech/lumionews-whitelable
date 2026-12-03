
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
// GET /api/users/[id]/profile
//
// Single-user fetch used by the KYC review dialog on /users. Returns the
// full ReporterProfile (decrypted PII) + activity counts so the dialog
// can render documents, banking, KYC decision controls without a second
// round-trip. The /users list endpoint keeps a slim profile select to
// avoid loading every user's PII into memory.
//
// Returns `reporterProfile: null` when the user has no profile row yet
// (older accounts created before the auto-profile rule landed). The
// dialog renders a "No KYC profile yet" message in that case.

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireCan, isAuthError, apiError } from "@/lib/api-utils";
import { decryptProfileFields } from "@/lib/crypto/kyc";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireCan("user.manage");
  if (isAuthError(session)) return screenPatchstackResponse((session), _req, psProtection);
  try {
    const { id } = await params;
    const tenantId = session.user.tenantId ?? null;
    const user = await prisma.user.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      include: {
        reporterProfile: {
          include: {
            _count: {
              select: { profileUpdateRequests: { where: { status: "PENDING" as const } } },
            },
          },
        },
        _count: { select: { contents: true, contentPayments: true } },
      },
    });
    if (!user) return screenPatchstackResponse((NextResponse.json({ error: "User not found" }, { status: 404 })), _req, psProtection);
    const { passwordHash: _passwordHash, ...safeUser } = user;
    return screenPatchstackResponse((NextResponse.json({
      ...safeUser,
      reporterProfile: user.reporterProfile ? decryptProfileFields(user.reporterProfile) : null,
    })), _req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), _req, psProtection);
  }
}
