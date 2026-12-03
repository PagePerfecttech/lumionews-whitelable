
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";

// GET /api/headline-test/click?testId=<id>&v=A|B&slug=<slug>
//
// Redirect endpoint for headline-test push notifications. Push variants link
// here so click attribution lands in HeadlineTest.clicksA/B. After counting,
// 302s to the article page.
//
// Public - no auth.
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    const sp = req.nextUrl.searchParams;
    const testId = sp.get("testId");
    const v = sp.get("v");
    const slug = sp.get("slug");
    if (!slug) return screenPatchstackResponse((NextResponse.json({ error: "slug required" }, { status: 400 })), req, psProtection);

    if (testId && (v === "A" || v === "B")) {
      // Soft-fail - if the test row was deleted we still send the reader on.
      try {
        await prisma.headlineTest.update({
          where: { id: testId },
          data: v === "A" ? { clicksA: { increment: 1 } } : { clicksB: { increment: 1 } },
        });
      } catch { /* ignore */ }
    }
    return screenPatchstackResponse((NextResponse.redirect(new URL(`/article/${encodeURIComponent(slug)}`, req.url), 302)), req, psProtection);
  } catch {
    return screenPatchstackResponse((NextResponse.json({ error: "click track failed" }, { status: 500 })), req, psProtection);
  }
}
