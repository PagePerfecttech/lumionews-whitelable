
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { SITE } from "@/lib/video-iq/chosen";
import { descriptionWithArticleLink } from "@/lib/video-iq/studio";
import { getYouTube, youtubeConfigured } from "@/lib/video-iq/youtube";
import { classifyPublishError } from "@/lib/video-iq/publish";

// POST /api/video-iq/[id]/article-link
// Once the linked website article is PUBLISHED, add its URL to the YouTube
// description (one videos.update, 50 units). Idempotent.
type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: Ctx) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const auth = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(auth)) return screenPatchstackResponse((auth), req, psProtection);
  try {
    const { id } = await ctx.params;
    const tenantId = auth.user.tenantId ?? null;
    const row = await prisma.videoOptimization.findUnique({ where: { id }, include: { content: { select: { slug: true, status: true } } } });
    if (!row || row.tenantId !== tenantId) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), req, psProtection);
    if (row.status !== "APPLIED" || !row.videoId) return screenPatchstackResponse((NextResponse.json({ error: "publish the video to YouTube first" }, { status: 409 })), req, psProtection);
    if (!row.content?.slug || row.content.status !== "PUBLISHED") return screenPatchstackResponse((NextResponse.json({ error: "publish the website article first" }, { status: 409 })), req, psProtection);
    if (!youtubeConfigured()) return screenPatchstackResponse((NextResponse.json({ error: "YouTube credentials not configured on server" }, { status: 503 })), req, psProtection);

    const url = `${SITE}/videos/${row.content.slug}`;
    const yt = getYouTube(prisma);
    const { items } = await yt.getVideos([row.videoId]);
    const v = items?.[0];
    if (!v) return screenPatchstackResponse((NextResponse.json({ error: "video not found on YouTube" }, { status: 404 })), req, psProtection);
    const next = descriptionWithArticleLink(String(v.snippet?.description ?? ""), url);
    if (!next) return screenPatchstackResponse((NextResponse.json({ url, already: true })), req, psProtection);

    await yt.updateSnippetStatus(row.videoId, {
      title: v.snippet.title,
      description: next,
      tags: v.snippet.tags ?? [],
      categoryId: "25",
      defaultLanguage: "te",
      defaultAudioLanguage: "te",
    });
    const applied = { ...((row.applied as Record<string, unknown>) ?? {}), articleLink: url };
    await prisma.videoOptimization.update({ where: { id }, data: { applied } });
    await logAudit({ action: "youtube.run.article_link", resource: "video_optimization", resourceId: id, meta: { videoId: row.videoId, url }, actor: auth.user, req });
    return screenPatchstackResponse((NextResponse.json({ url })), req, psProtection);
  } catch (e) {
    const { status } = classifyPublishError(e);
    if (status !== 500) return screenPatchstackResponse((NextResponse.json({ error: (e as Error).message }, { status })), req, psProtection);
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}
