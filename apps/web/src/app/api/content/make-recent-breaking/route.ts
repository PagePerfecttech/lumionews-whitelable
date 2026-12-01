import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { auth } from "@/lib/auth";
import { pingWebRevalidate } from "@/lib/revalidate-web";

export const dynamic = "force-dynamic";

/**
 * POST /api/content/make-recent-breaking
 * GET /api/content/make-recent-breaking
 *
 * Finds the 10 most recent articles, marks them as breaking: true,
 * refreshes publishedAt to now so they stay within the 24h ticker window,
 * and invalidates the frontend ISR cache.
 */
async function handleMakeBreaking(req: NextRequest) {
  try {
    const session = await auth();
    const isStaff = session?.user && ["ADMIN", "EDITOR", "SUB_EDITOR"].includes((session.user as any)?.role);
    const authHeader = req.headers.get("authorization");
    const cronSecret = process.env.CRON_SECRET;
    const isCronAuthorized = cronSecret && authHeader === `Bearer ${cronSecret}`;

    if (!isStaff && !isCronAuthorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const sessionTenantId: string | null = (session?.user as any)?.tenantId ?? null;
    const tenantWhere = isCronAuthorized && !isStaff
      ? {}
      : sessionTenantId
        ? { tenantId: sessionTenantId }
        : { tenantId: null };

    const url = new URL(req.url);
    const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") || "10", 10), 1), 50);

    // 1. Fetch recent articles (preferring PUBLISHED, scoped to caller tenant)
    let candidates = await prisma.content.findMany({
      where: {
        ...tenantWhere,
        type: "ARTICLE",
        status: "PUBLISHED",
        deletedAt: null,
      },
      orderBy: {
        publishedAt: "desc",
      },
      take: limit,
      select: {
        id: true,
        title: true,
        slug: true,
        breaking: true,
        status: true,
      },
    });

    // If fewer than limit published articles exist, backfill from other articles
    if (candidates.length < limit) {
      const needed = limit - candidates.length;
      const existingIds = candidates.map((c) => c.id);
      const more = await prisma.content.findMany({
        where: {
          ...tenantWhere,
          type: "ARTICLE",
          id: { notIn: existingIds },
          deletedAt: null,
        },
        orderBy: {
          createdAt: "desc",
        },
        take: needed,
        select: {
          id: true,
          title: true,
          slug: true,
          breaking: true,
          status: true,
        },
      });
      candidates = [...candidates, ...more];
    }

    if (candidates.length === 0) {
      return NextResponse.json({
        success: false,
        message: "No articles found in database to mark as breaking news.",
        count: 0,
        articles: [],
      });
    }

    const now = new Date();
    const candidateIds = candidates.map((c) => c.id);

    // 2. Mark them as breaking news and refresh publishedAt so they stay fresh
    await prisma.content.updateMany({
      where: {
        id: { in: candidateIds },
      },
      data: {
        breaking: true,
        status: "PUBLISHED",
        publishedAt: now,
      },
    });

    // 3. Invalidate public ISR cache for instant reflection
    let tenantSlug: string | null = null;
    if (sessionTenantId) {
      const t = await prisma.tenant.findUnique({ where: { id: sessionTenantId }, select: { slug: true } }).catch(() => null);
      tenantSlug = t?.slug ?? null;
    }
    pingWebRevalidate(["/", "/breaking-news", "/latest-news-list"], tenantSlug);

    // Fetch updated details for response
    const updatedArticles = await prisma.content.findMany({
      where: {
        id: { in: candidateIds },
      },
      orderBy: {
        publishedAt: "desc",
      },
      select: {
        id: true,
        title: true,
        slug: true,
        breaking: true,
        publishedAt: true,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Successfully marked ${updatedArticles.length} recent articles as Breaking News.`,
      count: updatedArticles.length,
      articles: updatedArticles,
    });
  } catch (error: any) {
    console.error("[make-recent-breaking error]:", error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || "Failed to mark recent articles as breaking news",
      },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handleMakeBreaking(req);
}

export async function POST(req: NextRequest) {
  return handleMakeBreaking(req);
}

