import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { getReporterContext } from "@/lib/reporter-auth";
import { sanitizeSlug } from "@/lib/slug";
import { resolveDeskId } from "@/lib/desk-resolver";
import { pickLeastLoadedReviewer } from "@/lib/reviewer-assignment";

// Articles for the reporter (Expo) app - scoped to ONE reporter + tenant.
export async function GET(req: NextRequest) {
  try {
    const ctx = await getReporterContext(req);
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { userId: reporterId, tenantId } = ctx;
    const tenantWhere = tenantId ? { tenantId } : { tenantId: null };
    const { searchParams } = new URL(req.url);
    const limit = Math.min(parseInt(searchParams.get("limit") || "50") || 50, 100);

    const [rows, total] = await Promise.all([
      prisma.content.findMany({
        where: { type: "ARTICLE", authorId: reporterId, deletedAt: null, ...tenantWhere },
        // Explicit select - keeps the payload small and avoids any optional
        // columns (e.g. PIB workflow) that may not be present in every env.
        select: {
          id: true,
          title: true,
          slug: true,
          summary: true,
          status: true,
          featuredImage: true,
          rejectionNote: true,
          viewCount: true,
          createdAt: true,
          updatedAt: true,
          categoryId: true,
          category: { select: { name: true, nameEn: true, slug: true, color: true } },
          // Inline payment so the reporter's list shows ₹amount + status next
          // to each article. 1-1 in practice via contentId @unique.
          payments: {
            select: { totalAmount: true, status: true, currency: true, paidAt: true, paymentMethod: true },
            take: 1,
          },
        },
        orderBy: { createdAt: "desc" },
        take: limit,
      }),
      prisma.content.count({ where: { type: "ARTICLE", authorId: reporterId, deletedAt: null, ...tenantWhere } }),
    ]);

    // Flatten `payments[0]` to `payment` so callers don't deal with the
    // 1-to-many array shape that Prisma returns for a 1-1 relation.
    const articles = rows.map(({ payments, ...rest }) => ({
      ...rest,
      payment: payments[0] ?? null,
    }));

    return NextResponse.json({ articles, total });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to load articles" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const ctx = await getReporterContext(req);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { userId: reporterId, tenantId } = ctx;
  try {
    const body = await req.json();
    const { title, slug, summary, body: articleBody, categoryId, featuredImage, status } = body;

    if (!title || !String(title).trim()) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }
    if (!categoryId) {
      return NextResponse.json({ error: "Category is required" }, { status: 400 });
    }

    // Sanitize the slug; if it's taken in this tenant, suffix a timestamp
    let cleanSlug = sanitizeSlug(slug || title) || `news-${Date.now()}`;
    if (await prisma.content.findFirst({ where: { slug: cleanSlug, tenantId: tenantId ?? null }, select: { id: true } })) {
      cleanSlug = `${cleanSlug}-${Date.now()}`;
    }

    // A reporter may only save a draft or submit for review - not publish.
    const finalStatus = status === "SUBMITTED" ? "SUBMITTED" : "DRAFT";

    const jp = await prisma.reporterProfile.findUnique({
      where: { userId: reporterId },
      select: { kycStatus: true },
    });
    if (!jp || jp.kycStatus !== "VERIFIED") {
      return NextResponse.json(
        {
          error: "KYC not verified. You can create articles once admin verifies your documents.",
          code: "KYC_NOT_VERIFIED",
          kycStatus: jp?.kycStatus || "PENDING",
        },
        { status: 403 },
      );
    }

    // Auto-pick desk scoped to this tenant
    const resolvedDeskId = await resolveDeskId({
      categoryId,
      constituencyId: null,
      tenantId,
    });

    const assignedReviewerId =
      finalStatus === "SUBMITTED"
        ? await pickLeastLoadedReviewer(prisma, categoryId, { tenantId: tenantId ?? null })
        : null;

    const article = await prisma.content.create({
      data: {
        type: "ARTICLE",
        title: String(title).trim(),
        slug: cleanSlug,
        summary: summary ? String(summary).trim() : null,
        body: articleBody || "",
        categoryId,
        featuredImage: featuredImage ? String(featuredImage).trim() : null,
        status: finalStatus,
        deskId: resolvedDeskId,
        language: "TELUGU",
        authorId: reporterId,
        tenantId,
        assignedReviewerId,
      },
      // Narrow the RETURNING clause so callers (Expo + reporter web) never see
      // optional columns that aren't migrated in every environment.
      select: { id: true, title: true, slug: true, status: true, createdAt: true },
    });

    return NextResponse.json(article, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to create article" }, { status: 500 });
  }
}
