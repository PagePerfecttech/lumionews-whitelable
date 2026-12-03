
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { auth } from "@/lib/auth";
import {
  isYouTubeChannel,
  isYouTubeVideo,
  fetchSingleVideoPreview,
  fetchChannelVideosAndShorts,
  extractVideoId,
  type YouTubeItemPreview,
} from "@/lib/youtube-importer";

export const dynamic = "force-dynamic";

/**
 * GET /api/youtube/import?url=...
 * Live preview inspector: auto-detects whether the URL is a single video/short or a YouTube Channel,
 * and returns the parsed metadata and list of items to import.
 */
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    const session = await auth();
    if (!session?.user?.id) {
      return screenPatchstackResponse((NextResponse.json({ error: "Unauthorized. Please login to CMS." }, { status: 401 })), req, psProtection);
    }

    const url = req.nextUrl.searchParams.get("url")?.trim();
    if (!url) {
      return screenPatchstackResponse((NextResponse.json({ error: "YouTube URL is required." }, { status: 400 })), req, psProtection);
    }

    if (isYouTubeVideo(url)) {
      const item = await fetchSingleVideoPreview(url);
      if (!item) {
        return screenPatchstackResponse((NextResponse.json({ error: "Unable to inspect video. Please verify the URL." }, { status: 400 })), req, psProtection);
      }
      return screenPatchstackResponse((NextResponse.json({
        kind: "video",
        item,
      })), req, psProtection);
    }

    if (isYouTubeChannel(url)) {
      const channel = await fetchChannelVideosAndShorts(url);
      if (!channel || channel.items.length === 0) {
        return screenPatchstackResponse((NextResponse.json(
          { error: "No public videos or shorts found for this channel. Please verify the channel handle/URL." },
          { status: 404 }
        )), req, psProtection);
      }
      return screenPatchstackResponse((NextResponse.json({
        kind: "channel",
        channelTitle: channel.channelTitle,
        channelAvatar: channel.channelAvatar,
        channelUrl: channel.channelUrl,
        items: channel.items,
        total: channel.items.length,
        videoCount: channel.items.filter((i) => !i.isShort).length,
        shortsCount: channel.items.filter((i) => i.isShort).length,
      })), req, psProtection);
    }

    return screenPatchstackResponse((NextResponse.json(
      { error: "Invalid YouTube link. Please provide a video, shorts, or channel URL (e.g. @ChannelName)." },
      { status: 400 }
    )), req, psProtection);
  } catch (err: any) {
    console.error("[api/youtube/import] GET error:", err);
    return screenPatchstackResponse((NextResponse.json({ error: err.message || "Failed to inspect YouTube URL" }, { status: 500 })), req, psProtection);
  }
}

/**
 * POST /api/youtube/import
 * Imports a single video OR a batch of channel videos/shorts into the CMS.
 */
export async function POST(req: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    const session = await auth();
    if (!session?.user?.id) {
      return screenPatchstackResponse((NextResponse.json({ error: "Unauthorized. Please login to CMS." }, { status: 401 })), req, psProtection);
    }
    const role = (session.user as any).role as string | undefined;
    const tenantId: string | null = (session.user as any).tenantId ?? null;
    const tenantWhere = tenantId ? { tenantId } : { tenantId: null };

    const body = await req.json();
    const { url, items, categoryId, deskId, status = "DRAFT", type = "VIDEO" } = body;
    const canPublish = role === "ADMIN" || role === "EDITOR";
    const safeStatus = status === "PUBLISHED" && canPublish ? "PUBLISHED" : "DRAFT";

    // Resolve or create default category scoped to this tenant
    let targetCatId = categoryId;
    if (!targetCatId) {
      const defaultCategory = await prisma.category.findFirst({
        where: { active: true, ...tenantWhere },
        select: { id: true },
      });
      targetCatId = defaultCategory?.id;
    }

    if (!targetCatId) {
      const newCat = await prisma.category.create({
        data: {
          name: "వీడియోలు",
          nameEn: "Videos",
          slug: "videos",
          tenantId,
        },
      });
      targetCatId = newCat.id;
    }

    // --- BATCH IMPORT MODE ---
    if (Array.isArray(items) && items.length > 0) {
      const toImport: YouTubeItemPreview[] = items;
      let importedCount = 0;
      let skippedCount = 0;
      const createdIds: string[] = [];

      for (const it of toImport) {
        const vid = it.videoId || extractVideoId(it.url);
        if (!vid) continue;

        const canonicalYtUrl = it.isShort
          ? `https://www.youtube.com/shorts/${vid}`
          : `https://www.youtube.com/watch?v=${vid}`;
        const thumbUrl = it.thumbnail || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
        const title = it.title?.trim() || `YouTube Video (${vid})`;

        const cleanTitle = title
          .toLowerCase()
          .replace(/[^\w\s-]/g, "")
          .trim()
          .replace(/\s+/g, "-")
          .slice(0, 60);
        const slug = `${cleanTitle || "video"}-${vid}`;

        // Deduplication check scoped to tenant
        const existing = await prisma.content.findFirst({
          where: { slug, ...tenantWhere },
          select: { id: true },
        });

        if (existing) {
          skippedCount++;
          continue;
        }

        const isShort = Boolean(it.isShort);
        const resolvedType = isShort ? "REEL" : type === "ARTICLE" ? "ARTICLE" : "VIDEO";

        const content = await prisma.content.create({
          data: {
            type: resolvedType,
            title,
            slug,
            summary: `${isShort ? "Shorts" : "వీడియో"}: ${title}`,
            body: `<p>వీడియో చూడండి:</p><p><iframe src="https://www.youtube.com/embed/${vid}" width="100%" height="450" frameborder="0" allowfullscreen></iframe></p>`,
            featuredImage: thumbUrl,
            payload: {
              videoUrl: canonicalYtUrl,
              featuredVideo: canonicalYtUrl,
              thumbnailUrl: thumbUrl,
              source: "youtube",
              videoId: vid,
              isShort,
            },
            categoryId: targetCatId,
            deskId: deskId || null,
            authorId: session.user.id,
            tenantId,
            status: safeStatus,
            publishedAt: safeStatus === "PUBLISHED" ? new Date() : null,
          },
        });

        createdIds.push(content.id);
        importedCount++;
      }

      return screenPatchstackResponse((NextResponse.json({
        success: true,
        importedCount,
        skippedCount,
        total: toImport.length,
        createdIds,
        message: `Import complete: ${importedCount} items imported${skippedCount > 0 ? `, ${skippedCount} already existed` : ""}.`,
      })), req, psProtection);
    }

    // --- SINGLE VIDEO IMPORT MODE ---
    if (!url || typeof url !== "string") {
      return screenPatchstackResponse((NextResponse.json({ error: "YouTube URL or items array is required." }, { status: 400 })), req, psProtection);
    }

    const videoId = extractVideoId(url);
    if (!videoId) {
      return screenPatchstackResponse((NextResponse.json(
        { error: "Invalid YouTube URL. Please provide a valid YouTube video or Shorts link." },
        { status: 400 }
      )), req, psProtection);
    }

    const isShort = url.includes("/shorts/");
    const canonicalYtUrl = isShort
      ? `https://www.youtube.com/shorts/${videoId}`
      : `https://www.youtube.com/watch?v=${videoId}`;

    // Query official YouTube oEmbed endpoint (no API key required)
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalYtUrl)}&format=json`
    ).catch(() => null);

    let title = `YouTube Video (${videoId})`;
    let authorName = "YouTube";
    let thumbUrl = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    if (oembedRes && oembedRes.ok) {
      const meta = await oembedRes.json().catch(() => ({}));
      if (meta.title) title = meta.title;
      if (meta.author_name) authorName = meta.author_name;
      if (meta.thumbnail_url) thumbUrl = meta.thumbnail_url;
    }

    // Generate URL-friendly slug
    const cleanTitle = title
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 70);
    const slug = `${cleanTitle || "video"}-${videoId}`;

    // Check if content with this slug already exists for tenant
    const existing = await prisma.content.findFirst({
      where: { slug, ...tenantWhere },
      select: { id: true },
    });

    if (existing) {
      return screenPatchstackResponse((NextResponse.json({
        success: true,
        message: "This video has already been imported.",
        contentId: existing.id,
        editUrl: `/admin/content/${existing.id}`,
      })), req, psProtection);
    }

    const resolvedType = isShort ? "REEL" : type === "ARTICLE" ? "ARTICLE" : "VIDEO";

    const content = await prisma.content.create({
      data: {
        type: resolvedType,
        title,
        slug,
        summary: `చూడండి: ${title} (${authorName})`,
        body: `<p>వీడియో చూడండి:</p><p><iframe src="https://www.youtube.com/embed/${videoId}" width="100%" height="450" frameborder="0" allowfullscreen></iframe></p>`,
        featuredImage: thumbUrl,
        payload: {
          videoUrl: canonicalYtUrl,
          featuredVideo: canonicalYtUrl,
          thumbnailUrl: thumbUrl,
          authorName,
          source: "youtube",
          videoId,
          isShort,
        },
        categoryId: targetCatId,
        deskId: deskId || null,
        authorId: session.user.id,
        tenantId,
        status: safeStatus,
        publishedAt: safeStatus === "PUBLISHED" ? new Date() : null,
      },
    });

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      message: "YouTube video imported successfully!",
      contentId: content.id,
      title: content.title,
      thumbnail: thumbUrl,
      editUrl: `/admin/content/${content.id}`,
    })), req, psProtection);
  } catch (err: any) {
    console.error("[api/youtube/import] POST error:", err);
    return screenPatchstackResponse((NextResponse.json(
      { error: err?.message || "Failed to import YouTube video." },
      { status: 500 }
    )), req, psProtection);
  }
}
