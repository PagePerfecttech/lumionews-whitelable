
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { articleHref } from "@/lib/article-href";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";

export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const now = new Date();
  const dayAgo = new Date(now.getTime() - 24 * 3600 * 1000);
  const explicitSlug = req.nextUrl?.searchParams?.get("tenant");
  const reqTenant = await resolveRequestTenant(explicitSlug);
  const tenantWhere = getTenantContentWhere(reqTenant);
  const prefix = reqTenant.pathPrefix;

  let [flashes, breakingArticles] = await Promise.all([
    prisma.content.findMany({
      where: { type: "BREAKING_NEWS", status: "PUBLISHED", deletedAt: null, ...tenantWhere },
      orderBy: { createdAt: "desc" },
    }),
    prisma.content.findMany({
      where: { type: "ARTICLE", status: "PUBLISHED", deletedAt: null, breaking: true, publishedAt: { gte: dayAgo }, ...tenantWhere },
      orderBy: { publishedAt: "desc" },
      select: {
        id: true, title: true, slug: true,
        category: { select: { slug: true } },
        constituency: { select: { slug: true, district: { select: { slug: true } } } },
      },
    }),
  ]);

  // Read-only fallback when no explicit breaking flashes exist (never mutate on GET)
  if (flashes.length === 0 && breakingArticles.length === 0) {
    breakingArticles = await prisma.content.findMany({
      where: { type: "ARTICLE", status: "PUBLISHED", deletedAt: null, ...tenantWhere },
      orderBy: { publishedAt: "desc" },
      take: 10,
      select: {
        id: true, title: true, slug: true,
        category: { select: { slug: true } },
        constituency: { select: { slug: true, district: { select: { slug: true } } } },
      },
    });
  }

  const articleItems = breakingArticles.map((a) => {
    const rawHref = articleHref({ ...a, slug: a.slug || "" });
    return {
      id: a.id,
      headline: a.title,
      priority: -1,
      active: true,
      expiresAt: null,
      url: prefix && !rawHref.startsWith(prefix) ? `${prefix}${rawHref}` : rawHref,
    };
  });

  const flashItems = flashes
    .map((r) => {
      const p = (r.payload as Record<string, unknown> | null) || {};
      const expiresAt = p.expiresAt ? new Date(p.expiresAt as string) : null;
      const rawUrl = typeof p.url === "string" && p.url.trim() ? p.url.trim() : null;
      const url = rawUrl && prefix && rawUrl.startsWith("/") && !rawUrl.startsWith(prefix)
        ? `${prefix}${rawUrl}`
        : rawUrl;
      return {
        id: r.id,
        headline: r.title,
        priority: typeof p.priority === "number" ? p.priority : 0,
        active: true,
        expiresAt,
        url,
      };
    })
    .filter((b) => !b.expiresAt || b.expiresAt > now)
    .sort((a, b) => a.priority - b.priority);

  return screenPatchstackResponse((NextResponse.json([...articleItems, ...flashItems], {
    headers: {
      "Cache-Control": "public, s-maxage=15, stale-while-revalidate=10",
      Vary: "Host, x-tenant-slug",
    },
  })), req, psProtection);
}
