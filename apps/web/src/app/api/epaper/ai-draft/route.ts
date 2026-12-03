
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { requireKyc } from "@/lib/kyc-guard";
import { draftEdition } from "@/lib/epaper/ai-draft";

// POST /api/epaper/ai-draft
//   Body: { editionId } OR { date: "YYYY-MM-DD" }
//
// Runs the AI editorial pass over an already-generated edition: re-ranks the
// articles on each page so the strongest leads, and rewrites Telugu headlines
// to fit their slots. Mutates only articleId + overrideTitle on each block;
// the operator still reviews and renders (this is the "AI drafts, human
// approves" step, not auto-publish).
//
// Run order: generate-edition  ->  ai-draft  ->  (review)  ->  render-v2
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  {
    const block = await requireKyc(
      { id: session.user.id, role: session.user.role },
      "run the AI draft",
    );
    if (block) return screenPatchstackResponse((block), req, psProtection);
  }

  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const body = await req.json().catch(() => ({}));
    let editionId = (body?.editionId as string) || "";

    // Allow targeting by date too (matches generate-edition's contract).
    if (!editionId && body?.date) {
      const date = new Date(`${body.date}T00:00:00.000Z`);
      if (isNaN(date.getTime())) {
        return screenPatchstackResponse((NextResponse.json({ error: "Invalid date" }, { status: 400 })), req, psProtection);
      }
      const edition = await prisma.epaperEdition.findFirst({
        where: { date, edition: "main", ...(tenantId ? { tenantId } : { tenantId: null }) },
        select: { id: true },
      });
      if (!edition) {
        return screenPatchstackResponse((NextResponse.json({ error: "No edition for that date - generate it first." }, { status: 404 })), req, psProtection);
      }
      editionId = edition.id;
    }

    if (!editionId) {
      return screenPatchstackResponse((NextResponse.json({ error: "editionId or date is required" }, { status: 400 })), req, psProtection);
    }

    const exists = await prisma.epaperEdition.findFirst({
      where: { id: editionId, ...(tenantId ? { tenantId } : {}) },
      select: { id: true },
    });
    if (!exists) {
      return screenPatchstackResponse((NextResponse.json({ error: "Edition not found" }, { status: 404 })), req, psProtection);
    }

    const result = await draftEdition(editionId);

    return screenPatchstackResponse((NextResponse.json({
      ok: true,
      editionId: result.editionId,
      version: result.version,
      totalFilled: result.totalFilled,
      totalBodiesRewritten: result.totalBodiesRewritten,
      totalHeadlinesFitted: result.totalHeadlinesFitted,
      pages: result.pages,
    })), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}
