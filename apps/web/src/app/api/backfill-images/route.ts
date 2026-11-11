import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { uploadImageFromUrl, blobConfigured } from "@/lib/blob";

/**
 * Re-host existing articles' external (hotlink-blocked) images on Azure Blob.
 * Batched - call repeatedly with ?limit=N until done:0.
 * POST /api/backfill-images?limit=20
 */
export async function POST(req: NextRequest) {
  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return session;

  if (!blobConfigured()) {
    return NextResponse.json({ error: "AZURE_STORAGE_CONNECTION_STRING not configured" }, { status: 503 });
  }

  const limit = Math.min(parseInt(new URL(req.url).searchParams.get("limit") || "20"), 40);

  // Articles whose image is still an external URL (not yet on our blob)
  const pending = await prisma.content.findMany({
    where: {
      type: "ARTICLE",
      featuredImage: { not: null },
      NOT: { featuredImage: { contains: ".blob.core.windows.net/" } },
    },
    select: { id: true, featuredImage: true },
    take: limit,
  });

  let rehosted = 0;
  let failed = 0;

  // Batch uploads outside the transaction, then batch all updates in a single transaction.
  // This reduces N+1 queries: instead of N separate update() calls, we send all updates
  // as a single atomic batch. For 20 articles, this changes 20 UPDATE queries → 1 transaction.
  const updates: Array<{ id: string; featuredImage: string | null }> = [];
  for (const a of pending) {
    const hosted = await uploadImageFromUrl(a.featuredImage);
    if (hosted) {
      updates.push({ id: a.id, featuredImage: hosted });
      rehosted++;
    } else {
      // Source unreachable (403/expired) - null it so the UI shows a clean placeholder
      updates.push({ id: a.id, featuredImage: null });
      failed++;
    }
  }

  // Execute all updates in a single transaction (batch operation)
  if (updates.length > 0) {
    await prisma.$transaction(
      updates.map(({ id, featuredImage }) =>
        prisma.content.update({ where: { id }, data: { featuredImage } })
      )
    );
  }

  const remaining = await prisma.content.count({
    where: {
      type: "ARTICLE",
      featuredImage: { not: null },
      NOT: { featuredImage: { contains: ".blob.core.windows.net/" } },
    },
  });

  try {
    return NextResponse.json({ processed: pending.length, rehosted, failed, remaining });
  } catch (error) {
    return apiError(error);
  }
}
