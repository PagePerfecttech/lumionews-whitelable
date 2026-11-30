import { prisma } from "@rayalaseema/db";

// Dashboard stats - scoped strictly to tenantId so no publisher ever sees global SaaS counts.
export async function getDashboardStats(tenantId?: string | null) {
  const tenantWhere = tenantId ? { tenantId } : { tenantId: null };
  const activeContentWhere = { ...tenantWhere, deletedAt: null };
  try {
    const [
      totalArticles,
      publishedArticles,
      draftArticles,
      scheduledArticles,
      pendingApprovals,
      inReviewArticles,
      totalCategories,
      totalUsers,
      totalReporters,
      activeReporters,
      breakingNewsCount,
      totalVideos,
      totalStories,
      totalReels,
      totalCartoons,
      totalAds,
      viewAgg,
    ] = await Promise.all([
      prisma.content.count({ where: { ...activeContentWhere, type: "ARTICLE" } }).catch(() => 0),
      prisma.content.count({ where: { ...activeContentWhere, type: "ARTICLE", status: "PUBLISHED" } }).catch(() => 0),
      prisma.content.count({ where: { ...activeContentWhere, type: "ARTICLE", status: "DRAFT" } }).catch(() => 0),
      prisma.content.count({ where: { ...activeContentWhere, type: "ARTICLE", status: "SCHEDULED" } }).catch(() => 0),
      prisma.content.count({ where: { ...activeContentWhere, type: "ARTICLE", status: { in: ["SUBMITTED", "IN_REVIEW"] } } }).catch(() => 0),
      prisma.content.count({ where: { ...activeContentWhere, type: "ARTICLE", status: "IN_REVIEW" } }).catch(() => 0),
      prisma.category.count({ where: tenantWhere }).catch(() => 0),
      prisma.user.count({ where: tenantWhere }).catch(() => 0),
      prisma.user.count({ where: { ...tenantWhere, role: "REPORTER" } }).catch(() => 0),
      prisma.user.count({ where: { ...tenantWhere, role: "REPORTER", active: true } }).catch(() => 0),
      prisma.content.count({ where: { ...activeContentWhere, type: "BREAKING_NEWS", status: "PUBLISHED" } }).catch(() => 0),
      prisma.content.count({ where: { ...activeContentWhere, type: "VIDEO" } }).catch(() => 0),
      prisma.content.count({ where: { ...activeContentWhere, type: "WEB_STORY" } }).catch(() => 0),
      prisma.content.count({ where: { ...activeContentWhere, type: "REEL" } }).catch(() => 0),
      prisma.content.count({ where: { ...activeContentWhere, type: "CARTOON" } }).catch(() => 0),
      prisma.ad.count({ where: { ...tenantWhere, active: true } }).catch(() => 0),
      prisma.content.aggregate({
        where: { ...activeContentWhere, status: "PUBLISHED" },
        _sum: { viewCount: true },
      }).catch(() => ({ _sum: { viewCount: 0 } })),
    ]);

    const [recentArticles, topArticles] = await Promise.all([
      prisma.content.findMany({
        where: { ...activeContentWhere, type: "ARTICLE" },
        include: {
          category: { select: { name: true, nameEn: true, slug: true, color: true } },
          author: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 10,
      }).catch(() => []),
      prisma.content.findMany({
        where: { ...activeContentWhere, type: "ARTICLE", status: "PUBLISHED" },
        select: {
          id: true,
          title: true,
          slug: true,
          viewCount: true,
          publishedAt: true,
          category: { select: { name: true, slug: true } },
        },
        orderBy: { viewCount: "desc" },
        take: 5,
      }).catch(() => []),
    ]);

    return {
      totalArticles,
      publishedArticles,
      draftArticles,
      scheduledArticles,
      pendingApprovals,
      inReviewArticles,
      totalCategories,
      totalUsers,
      totalReporters,
      activeReporters,
      totalViews: viewAgg?._sum?.viewCount ?? 0,
      breakingNewsCount,
      totalVideos,
      totalStories,
      totalReels,
      totalCartoons,
      totalAds,
      recentArticles,
      topArticles,
    };
  } catch (err) {
    console.error("[getDashboardStats] DB error, using safe fallback:", err);
    return {
      totalArticles: 0,
      publishedArticles: 0,
      draftArticles: 0,
      scheduledArticles: 0,
      pendingApprovals: 0,
      inReviewArticles: 0,
      totalCategories: 0,
      totalUsers: 0,
      totalReporters: 0,
      activeReporters: 0,
      totalViews: 0,
      breakingNewsCount: 0,
      totalVideos: 0,
      totalStories: 0,
      totalReels: 0,
      totalCartoons: 0,
      totalAds: 0,
      recentArticles: [],
      topArticles: [],
    };
  }
}

export async function getAllCategories(tenantId?: string | null) {
  return prisma.category.findMany({
    where: tenantId !== undefined ? (tenantId ? { tenantId } : { tenantId: null }) : undefined,
    orderBy: { sortOrder: "asc" },
    include: { _count: { select: { contents: true } } },
  });
}

export async function getAllArticles(page = 1, limit = 20, tenantId?: string | null) {
  const offset = (page - 1) * limit;
  const where = {
    type: "ARTICLE" as const,
    deletedAt: null,
    ...(tenantId !== undefined ? (tenantId ? { tenantId } : { tenantId: null }) : {}),
  };
  const [articles, total] = await Promise.all([
    prisma.content.findMany({
      where,
      include: {
        category: { select: { name: true, nameEn: true, slug: true, color: true } },
        author: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    }),
    prisma.content.count({ where }),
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
