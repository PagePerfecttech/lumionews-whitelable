
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";

// GET /api/articles/:id - full published article (including the HTML body) for
// the reader app's native article screen. Looks up by id OR slug so the app can
// open either. Returns 404 for missing / unpublished / non-article content.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const { id } = await params;
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);

  const article = await prisma.content.findFirst({
    where: {
      OR: [{ id }, { slug: id }],
      type: "ARTICLE",
      status: "PUBLISHED",
      deletedAt: null,
      ...tenantWhere,
    },
    select: {
      id: true,
      title: true,
      slug: true,
      summary: true,
      body: true,
      featuredImage: true,
      publishedAt: true,
      viewCount: true,
      category: { select: { id: true, name: true, nameEn: true, slug: true, color: true } },
      author: { select: { id: true, name: true } },
    },
  });

  if (!article) {
    return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), req, psProtection);
  }

  return screenPatchstackResponse((NextResponse.json(article, {
    headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=30" },
  })), req, psProtection);
}
