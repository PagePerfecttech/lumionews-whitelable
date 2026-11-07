import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { cleanHeadline } from "@/lib/slug";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    // Find all published articles
    const articles = await prisma.content.findMany({
      select: { id: true, title: true, summary: true },
      take: 2000,
      orderBy: { createdAt: "desc" },
    });

    let updatedCount = 0;
    for (const a of articles) {
      const cleanTitle = cleanHeadline(a.title);
      const cleanSummary = a.summary ? cleanHeadline(a.summary) : a.summary;

      if (cleanTitle !== a.title || cleanSummary !== a.summary) {
        await prisma.content.update({
          where: { id: a.id },
          data: {
            title: cleanTitle,
            summary: cleanSummary,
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
