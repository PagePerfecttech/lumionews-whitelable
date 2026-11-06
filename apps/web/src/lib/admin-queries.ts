import { prisma } from "@rayalaseema/db";

// Dashboard stats - Spec #1 A1C (#189): every count reads Content with a type
// filter. Replaces the per-table counts (prisma.article.count, prisma.video.count, ...).
export async function getDashboardStats() {
  try {
    const [
      totalArticles,
      publishedArticles,
      draftArticles,
      inReviewArticles,
      totalCategories,
      totalUsers,
      breakingNewsCount,
      totalVideos,
      totalStories,
      totalReels,
      totalCartoons,
      totalAds,
    ] = await Promise.all([
      prisma.content.count({ where: { type: "ARTICLE" } }).catch(() => 0),
      prisma.content.count({ where: { type: "ARTICLE", status: "PUBLISHED" } }).catch(() => 0),
      prisma.content.count({ where: { type: "ARTICLE", status: "DRAFT" } }).catch(() => 0),
      prisma.content.count({ where: { type: "ARTICLE", status: "IN_REVIEW" } }).catch(() => 0),
      prisma.category.count().catch(() => 0),
      prisma.user.count().catch(() => 0),
      prisma.content.count({ where: { type: "BREAKING_NEWS", status: "PUBLISHED" } }).catch(() => 0),
      prisma.content.count({ where: { type: "VIDEO" } }).catch(() => 0),
      prisma.content.count({ where: { type: "WEB_STORY" } }).catch(() => 0),
      prisma.content.count({ where: { type: "REEL" } }).catch(() => 0),
      prisma.content.count({ where: { type: "CARTOON" } }).catch(() => 0),
      prisma.ad.count({ where: { active: true } }).catch(() => 0),
    ]);

    const recentArticles = await prisma.content.findMany({
      where: { type: "ARTICLE" },
      include: {
        category: { select: { name: true, nameEn: true, slug: true, color: true } },
        author: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    }).catch(() => []);

    return {
      totalArticles,
      publishedArticles,
      draftArticles,
      inReviewArticles,
      totalCategories,
      totalUsers,
      breakingNewsCount,
      totalVideos,
      totalStories,
      totalReels,
      totalCartoons,
      totalAds,
      recentArticles,
    };
  } catch (err) {
    console.error("[getDashboardStats] DB error, using safe fallback:", err);
    return {
      totalArticles: 0,
      publishedArticles: 0,
      draftArticles: 0,
      inReviewArticles: 0,
      totalCategories: 0,
      totalUsers: 0,
      breakingNewsCount: 0,
      totalVideos: 0,
      totalStories: 0,
      totalReels: 0,
      totalCartoons: 0,
      totalAds: 0,
      recentArticles: [],
    };
  }
}

export async function getAllCategories() {
  return prisma.category.findMany({
    orderBy: { sortOrder: "asc" },
    include: { _count: { select: { contents: true } } },
  });
}

export async function getAllArticles(page = 1, limit = 20) {
  const offset = (page - 1) * limit;
  const [articles, total] = await Promise.all([
    prisma.content.findMany({
      where: { type: "ARTICLE" },
      include: {
        category: { select: { name: true, nameEn: true, slug: true, color: true } },
        author: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    }),
    prisma.content.count({ where: { type: "ARTICLE" } }),
  ]);
  return { articles, total, page, limit };
}

// Breaking ticker list for admin dashboard - reads Content where type=BREAKING_NEWS,
// sorts by payload.priority ASC (matches old BreakingNews.priority).
export async function getBreakingNewsList() {
  const rows = await prisma.content.findMany({
    where: { type: "BREAKING_NEWS" },
    orderBy: { createdAt: "desc" },
  });
  return rows
    .map((r) => {
      const p = (r.payload as Record<string, unknown> | null) || {};
      return {
        id: r.id,
        headline: r.title,
        priority: typeof p.priority === "number" ? p.priority : 0,
        active: r.status === "PUBLISHED",
        expiresAt: p.expiresAt ? new Date(p.expiresAt as string) : null,
        createdAt: r.createdAt,
      };
    })
    .sort((a, b) => a.priority - b.priority);
}
