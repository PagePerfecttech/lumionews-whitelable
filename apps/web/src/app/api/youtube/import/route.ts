import { NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { auth } from "@/lib/auth";

// Regex extracting YouTube 11-char video ID from any standard or Shorts URL
const YT_REGEX = /(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/;

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized. Please login to CMS." }, { status: 401 });
    }

    const body = await req.json();
    const { url, categoryId, deskId, status = "DRAFT", type = "VIDEO" } = body;

    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "YouTube URL is required." }, { status: 400 });
    }

    const match = url.match(YT_REGEX);
    if (!match || !match[1]) {
      return NextResponse.json(
        { error: "Invalid YouTube URL. Please provide a valid YouTube video or Shorts link." },
        { status: 400 }
      );
    }

    const videoId = match[1];
    const canonicalYtUrl = `https://www.youtube.com/watch?v=${videoId}`;

    // Query official YouTube oEmbed endpoint (no API key required)
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalYtUrl)}&format=json`
    );

    if (!oembedRes.ok) {
      return NextResponse.json(
        { error: `Failed to fetch YouTube metadata (Status ${oembedRes.status}). Ensure the video is public.` },
        { status: 400 }
      );
    }

    const meta = await oembedRes.json();
    const title = meta.title || `YouTube Video (${videoId})`;
    const authorName = meta.author_name || "YouTube";
    const highResThumb = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    const thumbUrl = meta.thumbnail_url || highResThumb;

    // Generate URL-friendly slug
    const cleanTitle = title
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 70);
    const slug = `${cleanTitle || "video"}-${videoId}`;

    // Resolve category (use requested or first existing category)
    let targetCatId = categoryId;
    if (!targetCatId) {
      const defaultCategory = await prisma.category.findFirst({
        select: { id: true },
      });
      targetCatId = defaultCategory?.id;
    }

    if (!targetCatId) {
      // Create a default "వీడియోలు / Videos" category if none exists
      const newCat = await prisma.category.create({
        data: {
          name: "వీడియోలు",
          nameTe: "వీడియోలు",
          slug: "videos",
        },
      });
      targetCatId = newCat.id;
    }

    // Check if content with this slug already exists
    const existing = await prisma.content.findUnique({
      where: { slug },
      select: { id: true },
    });

    if (existing) {
      return NextResponse.json({
        success: true,
        message: "This video has already been imported.",
        contentId: existing.id,
        editUrl: `/admin/content/${existing.id}`,
      });
    }

    const contentType = type === "ARTICLE" ? "ARTICLE" : "VIDEO";

    const content = await prisma.content.create({
      data: {
        type: contentType,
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
        },
        categoryId: targetCatId,
        deskId: deskId || null,
        authorId: session.user.id,
        status: status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
        publishedAt: status === "PUBLISHED" ? new Date() : null,
      },
    });

    return NextResponse.json({
      success: true,
      message: "YouTube video imported successfully!",
      contentId: content.id,
      title: content.title,
      thumbnail: thumbUrl,
      editUrl: `/admin/content/${content.id}`,
    });
  } catch (err: any) {
    console.error("YouTube import error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to import YouTube video." },
      { status: 500 }
    );
  }
}

