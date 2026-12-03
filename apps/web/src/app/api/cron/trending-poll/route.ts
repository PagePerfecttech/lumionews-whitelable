
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { getYouTube, youtubeConfigured } from "@/lib/video-iq/youtube";
import { pollCompetitors, breakouts } from "@/lib/video-iq/trending";
import { timingSafeBearerMatch } from "@/lib/timing-safe";

// POST /api/cron/trending-poll
// Polls the watched competitor channels' RSS feeds (spec 12.11). Called every
// 15 minutes by apps/admin/scripts/cron-runner.ts. Auth: Bearer <CRON_SECRET>.
export const maxDuration = 120;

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
    const result = await pollCompetitors({ prisma, youtube: youtubeConfigured() ? getYouTube(prisma) : null });
    const alerts = await breakouts(prisma);
    return screenPatchstackResponse((NextResponse.json({ ...result, breakouts: alerts })), req, psProtection);
  } catch (e) {
    console.error("[cron/trending-poll]", e);
    return screenPatchstackResponse((NextResponse.json({ error: (e as Error).message }, { status: 500 })), req, psProtection);
  }
}
