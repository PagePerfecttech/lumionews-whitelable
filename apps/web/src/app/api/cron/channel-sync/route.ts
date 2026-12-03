
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { CHANNEL_ID, getYouTube, youtubeConfigured } from "@/lib/video-iq/youtube";
import { syncChannel } from "@/lib/video-iq/catalog";
import { timingSafeBearerMatch } from "@/lib/timing-safe";

// POST /api/cron/channel-sync
// Refreshes the channel catalog (ChannelVideo) from the Data API: ~12 units
// per 250 videos. Called every 30 minutes by the PM2 cron runner and after a
// publish. Auth: Bearer <CRON_SECRET>.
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
  if (!youtubeConfigured()) return screenPatchstackResponse((NextResponse.json({ error: "YouTube credentials not configured" }, { status: 503 })), req, psProtection);
  try {
    const result = await syncChannel({ prisma, youtube: getYouTube(prisma), channelId: CHANNEL_ID });
    return screenPatchstackResponse((NextResponse.json(result)), req, psProtection);
  } catch (e) {
    console.error("[cron/channel-sync]", e);
    return screenPatchstackResponse((NextResponse.json({ error: (e as Error).message }, { status: 500 })), req, psProtection);
  }
}
