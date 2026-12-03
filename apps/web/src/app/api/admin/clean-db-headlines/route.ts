
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { cleanHeadline } from "@/lib/slug";
import { requireAuth, isAuthError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);

  try {
    const tenantId = session.user.tenantId ?? null;
    const articles = await prisma.content.findMany({
      where: { tenantId },
      select: { id: true, title: true, summary: true, featuredImage: true },
      take: 2000,
      orderBy: { createdAt: "desc" },
    });

    let updatedCount = 0;
    for (const a of articles) {
      const cleanTitle = cleanHeadline(a.title);
      const cleanSummary = a.summary ? cleanHeadline(a.summary) : a.summary;
      const isLegacyImg =
        a.featuredImage &&
        (a.featuredImage.toLowerCase().includes("rsn") ||
          a.featuredImage.includes("logo.png") ||
          a.featuredImage.includes("logo-icon.png") ||
          a.featuredImage.includes("rsn-icon"));
      const cleanImg = isLegacyImg ? null : a.featuredImage;

      if (cleanTitle !== a.title || cleanSummary !== a.summary || cleanImg !== a.featuredImage) {
        await prisma.content.update({
          where: { id: a.id },
          data: {
            title: cleanTitle,
            summary: cleanSummary,
            featuredImage: cleanImg,
          },
        });
        updatedCount++;
      }
    }

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      scanned: articles.length,
      updated: updatedCount,
      message: `Cleaned ${updatedCount} articles with provider suffixes.`,
    })), req, psProtection);
  } catch (err: any) {
    console.error("[clean-db-headlines] error:", err);
    return screenPatchstackResponse((NextResponse.json({ error: "Failed to clean headlines" }, { status: 500 })), req, psProtection);
  }
}

export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  return screenPatchstackResponse((NextResponse.json({ error: "Method Not Allowed. Use POST." }, { status: 405 })), req, psProtection);
}
