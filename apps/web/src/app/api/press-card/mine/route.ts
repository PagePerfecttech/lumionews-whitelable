
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { resolveHolderId } from "@/lib/press-card/holder";
import { getUserPressCard, issuableReason } from "@/lib/press-card/service";
import { createDownloadToken } from "@/lib/press-card/download-token";
import { getExternalOrigin } from "@/lib/request-origin";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const userId = await resolveHolderId(req);
  if (!userId) return screenPatchstackResponse((NextResponse.json({ error: "Unauthorized" }, { status: 401 })), req, psProtection);
  const [card, user] = await Promise.all([
    getUserPressCard(userId),
    prisma.user.findUnique({ where: { id: userId }, select: { reporterProfile: { select: { kycStatus: true, photoUrl: true } } } }),
  ]);
  const reason = issuableReason(user?.reporterProfile ?? null, card);
  const origin = process.env.NEXTAUTH_URL || getExternalOrigin(req);
  const downloadUrl = card && card.liveStatus === "ACTIVE" ? `${origin}/api/press-card/${card.id}/pdf?t=${createDownloadToken(card.id)}` : null;
  return screenPatchstackResponse((NextResponse.json({ card, issuable: { ok: !reason, reason: reason ?? undefined }, downloadUrl })), req, psProtection);
}
