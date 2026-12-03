
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

// POST /api/headline-test/[id]/promote
//
// Decides the winner of a headline A/B test by click count and promotes
// the winning variant to Article.title. Stamps winnerVariant + winnerAt so
// the test row is closed. Ties: variant A wins (incumbent).
//
// Operator-triggered for now - cron loop is a follow-up.
export async function POST(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), _, psProtection);
  try {
    const { id } = await params;
    const tenantId = session.user.tenantId ?? null;
    const test = await prisma.headlineTest.findUnique({ where: { id } });
    if (!test) return screenPatchstackResponse((NextResponse.json({ error: "Test not found" }, { status: 404 })), _, psProtection);
    const targetContent = await prisma.content.findFirst({
      where: { id: test.contentId, tenantId },
      select: { id: true },
    });
    if (!targetContent) return screenPatchstackResponse((NextResponse.json({ error: "Test not found" }, { status: 404 })), _, psProtection);
    if (test.winnerVariant) return screenPatchstackResponse((NextResponse.json({ error: "Already promoted", winnerVariant: test.winnerVariant }, { status: 409 })), _, psProtection);

    const winner = test.clicksB > test.clicksA ? "B" : "A";
    const newTitle = winner === "A" ? test.variantA : test.variantB;

    // Spec #1 A1B (#188) - column renamed articleId -> contentId. Promotes
    // the winning headline onto the Content row (type=ARTICLE).
    await prisma.$transaction([
      prisma.content.update({ where: { id: test.contentId }, data: { title: newTitle } }),
      prisma.headlineTest.update({
        where: { id }, data: { winnerVariant: winner, winnerAt: new Date() },
      }),
    ]);

    return screenPatchstackResponse((NextResponse.json({ ok: true, winnerVariant: winner, promotedTitle: newTitle, clicksA: test.clicksA, clicksB: test.clicksB })), _, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), _, psProtection); }
}
