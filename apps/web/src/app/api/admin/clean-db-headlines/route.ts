import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { cleanHeadline } from "@/lib/slug";
import { requireAuth, isAuthError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return session;

  try {
    // Find all published articles
    const articles = await prisma.content.findMany({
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

    return NextResponse.json({
      success: true,
      scanned: articles.length,
      updated: updatedCount,
      message: `Cleaned ${updatedCount} articles with provider suffixes.`,
    });
  } catch (err: any) {
    console.error("[clean-db-headlines] error:", err);
    return NextResponse.json({ error: err?.message || "Internal error" }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return POST(req);
}
