
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import {
  autoAdjustPageLayout,
  loadArticleStats,
  type AdjustableBlock,
} from "@/lib/epaper/auto-adjust";

// POST /api/epaper/page/[id]/auto-adjust
//
// Computes a content-aware reflow of the page's layout: drops unfilled story
// slots, sizes each block to how much copy its article actually has, and
// re-tiles the 12x30 grid so no gaps remain. Returns the adjusted blocks
// WITHOUT persisting - the editor applies them through its normal PATCH path
// so undo, autosave state and optimistic-concurrency versioning all work
// like any other edit.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), _req, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const page = await prisma.epaperPage.findFirst({
      where: { id, edition: tenantId ? { tenantId } : { tenantId: null } },
      select: { id: true, layout: true },
    });
    if (!page) return screenPatchstackResponse((NextResponse.json({ error: "Page not found" }, { status: 404 })), _req, psProtection);

    const layout = (page.layout as unknown as { coordSystem?: string; blocks?: AdjustableBlock[] }) ?? {};
    if (layout.coordSystem === "mm-v2") {
      return screenPatchstackResponse((NextResponse.json(
        { error: "Auto-adjust supports grid layouts only - this page uses the absolute mm layout." },
        { status: 400 },
      )), _req, psProtection);
    }
    const blocks = layout.blocks || [];
    if (blocks.length === 0) {
      return screenPatchstackResponse((NextResponse.json({ blocks, changed: false, removed: 0 })), _req, psProtection);
    }

    const stats = await loadArticleStats(
      blocks.map((b) => b.articleId).filter((x): x is string => !!x),
    );
    const result = autoAdjustPageLayout(blocks, stats);
    return screenPatchstackResponse((NextResponse.json(result)), _req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), _req, psProtection);
  }
}
