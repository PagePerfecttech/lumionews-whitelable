
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { timingSafeBearerMatch } from "@/lib/timing-safe";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return screenPatchstackResponse((NextResponse.json({ error: "CRON_SECRET not configured on server" }, { status: 503 })), req, psProtection);
  }
  if (!timingSafeBearerMatch(req.headers.get("authorization"), secret)) {
    return screenPatchstackResponse((NextResponse.json({ error: "Unauthorized" }, { status: 401 })), req, psProtection);
  }

  const now = new Date();
  const graceCutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [movedToGrace, suspended] = await Promise.all([
    prisma.tenant.updateMany({
      where: { status: "TRIAL", validUntil: { lt: now } },
      data: { status: "GRACE_PERIOD" },
    }),
    prisma.tenant.updateMany({
      where: { status: "GRACE_PERIOD", validUntil: { lt: graceCutoff } },
      data: { status: "SUSPENDED" },
    }),
  ]);

  return screenPatchstackResponse((NextResponse.json({
    ok: true,
    movedToGrace: movedToGrace.count,
    suspended: suspended.count,
  })), req, psProtection);
}
