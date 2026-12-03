
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { buildDeps } from "@/lib/video-iq/deps";
import { processQueue } from "@/lib/video-iq/worker";
import { timingSafeBearerMatch } from "@/lib/timing-safe";

// POST /api/cron/video-iq
//
// Advances queued Video IQ rows (up to 3 per call, each carried through all
// its stages). Called every 2 minutes by apps/admin/scripts/cron-runner.ts
// under PM2; fresh runs are also kicked off right away by the create route.
// Auth: Bearer <CRON_SECRET>, same as publish-scheduled.
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const secret = process.env.CRON_SECRET;
  if (!secret) return screenPatchstackResponse((NextResponse.json({ error: "CRON_SECRET not configured on server" }, { status: 503 })), req, psProtection);
  if (!timingSafeBearerMatch(req.headers.get("authorization"), secret)) {
    return screenPatchstackResponse((NextResponse.json({ error: "Unauthorized" }, { status: 401 })), req, psProtection);
  }
  try {
    const result = await processQueue(buildDeps());
    return screenPatchstackResponse((NextResponse.json(result)), req, psProtection);
  } catch (e) {
    console.error("[cron/video-iq]", e);
    return screenPatchstackResponse((NextResponse.json({ error: (e as Error).message }, { status: 500 })), req, psProtection);
  }
}
