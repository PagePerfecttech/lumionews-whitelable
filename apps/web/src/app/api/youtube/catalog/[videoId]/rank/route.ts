
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { createDataForSeo } from "@rayalaseema/youtube";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { rankCheck } from "@/lib/video-iq/catalog";

// POST /api/youtube/catalog/[videoId]/rank → DataForSEO YouTube SERP check for the title's English half.
type Ctx = { params: Promise<{ videoId: string }> };

export async function POST(_req: NextRequest, ctx: Ctx) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_req);
  if (psBlocked) return psBlocked;
  // #endregion

  const auth = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(auth)) return screenPatchstackResponse((auth), _req, psProtection);
  const { videoId } = await ctx.params;
  const video = await prisma.channelVideo.findFirst({
    where: {
      videoId,
      ...(auth.user.tenantId ? { tenantId: auth.user.tenantId } : { tenantId: null }),
    },
    select: { videoId: true },
  });
  if (!video) {
    return screenPatchstackResponse((NextResponse.json({ error: "Video not found" }, { status: 404 })), _req, psProtection);
  }
  if (!process.env.DATAFORSEO_LOGIN || !process.env.DATAFORSEO_PASSWORD) {
    return screenPatchstackResponse((NextResponse.json({ error: "DataForSEO not configured on server" }, { status: 503 })), _req, psProtection);
  }
  try {
    const dfs = createDataForSeo({ login: process.env.DATAFORSEO_LOGIN, password: process.env.DATAFORSEO_PASSWORD });
    const r = await rankCheck({ prisma, dfs }, videoId);
    return screenPatchstackResponse((NextResponse.json(r)), _req, psProtection);
  } catch (e) {
    const msg = (e as Error).message;
    if (/not whitelisted/i.test(msg)) return screenPatchstackResponse((NextResponse.json({ error: "DataForSEO refused this server's IP; add it at app.dataforseo.com/api-access" }, { status: 502 })), _req, psProtection);
    return screenPatchstackResponse((apiError(e)), _req, psProtection);
  }
}
