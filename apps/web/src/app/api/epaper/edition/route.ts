
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

// GET /api/epaper/edition?date=YYYY-MM-DD&variant=main
// Returns the v2 e-paper edition for that date. `variant` defaults to "main";
// district variants use slugs like "district-kurnool" - created via the
// /clone-variant endpoint and listed via ?listVariants=1.
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const { searchParams } = new URL(req.url);
    const dateStr = searchParams.get("date");
    if (!dateStr) return screenPatchstackResponse((NextResponse.json({ error: "date required" }, { status: 400 })), req, psProtection);
    const date = new Date(`${dateStr}T00:00:00.000Z`);
    if (isNaN(date.getTime())) return screenPatchstackResponse((NextResponse.json({ error: "Invalid date" }, { status: 400 })), req, psProtection);

    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const tenantWhere = tenantId ? { tenantId } : { tenantId: null };

    // ?listVariants=1 - returns the set of edition variants that exist for
    // this date so the editor can populate a variant picker.
    if (searchParams.get("listVariants") === "1") {
      const variants = await prisma.epaperEdition.findMany({
        where: { date, ...tenantWhere },
        select: { id: true, edition: true, status: true, workflowState: true, pdfUrl: true, pageCount: true },
        orderBy: { edition: "asc" },
      });
      return screenPatchstackResponse((NextResponse.json({ date: dateStr, variants })), req, psProtection);
    }

    const variant = searchParams.get("variant") || "main";
    const edition = await prisma.epaperEdition.findFirst({
      where: { date, edition: variant, ...tenantWhere },
      include: { pages: { orderBy: { pageNumber: "asc" } } },
    });
    // "No edition for this date yet" is a normal state, not an error -
    // the editor mounts and fires this GET for whatever date is selected.
    // Returning 404 made every page load spit a red error into the
    // browser console even though the client already handles the empty
    // state via `if (!data.id) setEdition(null)`. Return 200 with a flag.
    if (!edition) return screenPatchstackResponse((NextResponse.json({ exists: false, date: dateStr })), req, psProtection);

    // Render freshness for the editor's Render button: a render is "current"
    // when it succeeded AND no page was edited afterwards. Also expose the
    // last render's duration so the UI can show an expected render time.
    const lastRender = await prisma.epaperRenderJob.findFirst({
      where: { editionId: edition.id, status: "succeeded" },
      orderBy: { completedAt: "desc" },
      select: { completedAt: true, durationMs: true },
    });
    const newestPageEdit = edition.pages.reduce<Date | null>(
      (max, p) => (!max || p.updatedAt > max ? p.updatedAt : max), null);
    const renderUpToDate =
      edition.status === "ready" &&
      !!lastRender?.completedAt &&
      (!newestPageEdit || newestPageEdit <= lastRender.completedAt);

    return screenPatchstackResponse((NextResponse.json({
      id: edition.id,
      date: dateStr,
      edition: edition.edition,
      status: edition.status,
      workflowState: edition.workflowState,
      workflowNote: edition.workflowNote,
      pdfUrl: edition.pdfUrl,
      pageCount: edition.pageCount,
      pages: edition.pages,
      renderUpToDate,
      lastRenderMs: lastRender?.durationMs ?? null,
    })), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}
