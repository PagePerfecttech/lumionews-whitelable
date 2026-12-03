
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { rateLimit } from "@/lib/rate-limit";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";

// Sanitize search input to prevent injection
function sanitizeSearchInput(input: string): string {
  return input
    .trim()
    .slice(0, 200) // Limit length
    .replace(/[\\%_]/g, "\\$&"); // Escape SQL wildcards
}

export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const limited = await rateLimit(req, { maxRequests: 10, windowMs: 60_000, prefix: "search" }); if (limited) return screenPatchstackResponse((limited), req, psProtection);
  const q = req.nextUrl.searchParams.get("q")?.trim();
  if (!q || q.length < 2) return screenPatchstackResponse((NextResponse.json({ articles: [], total: 0 })), req, psProtection);

  const reqTenant = await resolveRequestTenant();
  const tWhere = getTenantContentWhere(reqTenant);
  const sanitizedQ = sanitizeSearchInput(q);

  const page = Math.max(1, parseInt(req.nextUrl.searchParams.get("page") || "1") || 1);
  const limit = 15;
  const offset = (page - 1) * limit;

  const where = {
    type: "ARTICLE" as const,
    status: "PUBLISHED" as const,
    deletedAt: null,
    ...tWhere,
    OR: [
      { title: { contains: sanitizedQ, mode: "insensitive" as const } },
      { summary: { contains: sanitizedQ, mode: "insensitive" as const } },
      { body: { contains: sanitizedQ, mode: "insensitive" as const } },
    ],
  };

  const [articles, total] = await Promise.all([
    prisma.content.findMany({
      where,
      select: {
        id: true, title: true, slug: true, summary: true, featuredImage: true, publishedAt: true,
        category: { select: { name: true, nameEn: true, slug: true, color: true } },
      },
      orderBy: { publishedAt: "desc" },
      take: limit,
      skip: offset,
    }),
    prisma.content.count({ where }),
  ]);

  return screenPatchstackResponse((NextResponse.json({ articles, total, page }, {
    headers: {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=30",
      Vary: "Host, x-tenant-slug",
    },
  })), req, psProtection);
}
