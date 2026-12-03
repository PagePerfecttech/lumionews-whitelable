
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

// GET /api/headline-test - list recent tests with status + variant click counts.
// POST /api/headline-test - body { articleId, variantA, variantB } - create test.
// Push send + click tracking + promote-winner live on separate routes.

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), psRequest, psProtection);
  try {
    const tenantId = session.user.tenantId ?? null;
    const tenantArticles = await prisma.content.findMany({
      where: { tenantId, type: "ARTICLE" },
      select: { id: true },
    });
    const contentIds = tenantArticles.map((c) => c.id);
    const tests = contentIds.length
      ? await prisma.headlineTest.findMany({
          where: { contentId: { in: contentIds } },
          orderBy: { createdAt: "desc" },
          take: 50,
        })
      : [];
    return screenPatchstackResponse((NextResponse.json({ tests })), psRequest, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), psRequest, psProtection); }
}

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const body = await req.json();
    // Spec #1 A1B (#188) - column renamed articleId -> contentId. Accept the
    // old `articleId` key as an alias so any in-flight client code still works.
    const contentId: string | undefined = body.contentId || body.articleId;
    const { variantA, variantB } = body as { variantA?: string; variantB?: string };
    if (!contentId || !variantA?.trim() || !variantB?.trim()) {
      return screenPatchstackResponse((NextResponse.json({ error: "contentId + variantA + variantB required" }, { status: 400 })), req, psProtection);
    }
    if (variantA.trim() === variantB.trim()) {
      return screenPatchstackResponse((NextResponse.json({ error: "Variants must differ" }, { status: 400 })), req, psProtection);
    }
    const tenantId = session.user.tenantId ?? null;
    const content = await prisma.content.findFirst({ where: { id: contentId, tenantId }, select: { id: true, type: true } });
    if (!content || content.type !== "ARTICLE") return screenPatchstackResponse((NextResponse.json({ error: "Article not found" }, { status: 404 })), req, psProtection);

    const test = await prisma.headlineTest.create({
      data: {
        contentId,
        variantA: variantA.trim(),
        variantB: variantB.trim(),
        createdById: session.user.id,
      },
    });
    return screenPatchstackResponse((NextResponse.json({ test })), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
}
