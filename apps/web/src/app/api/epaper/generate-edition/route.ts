
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma, seedEpaperTemplates } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { requireKyc } from "@/lib/kyc-guard";
import { autofillTemplate, type BlockSlot } from "@/lib/epaper/autofill";
import { autoAdjustEditionPages } from "@/lib/epaper/auto-adjust";
import { buildContinuations } from "@/lib/epaper/continuation";
import { createSnapshot } from "@/lib/epaper/snapshots";
import { computeVolumeIssue } from "@/lib/epaper/numbering";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

// POST /api/epaper/generate-edition
// Body: { date: "YYYY-MM-DD" }
//
// Creates (or overwrites) the EpaperEdition for `date` by running the auto-fill
// engine across every active template, in template `sortOrder` order:
//   1. front
//   2. district-{kurnool, nandyal, ananthapuramu, sri-sathya-sai, ysr-kadapa,
//                annamayya, tirupati, chittoor}
//   3. section-{sports, cinema, editorial, classifieds}
//
// Each template → one EpaperPage with the populated layout JSON. Articles are
// not reused across pages.
//
// Operator then reviews the edition in the drag-swap editor and clicks
// Publish (which calls the existing render endpoint to produce the final PDF).
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  // KYC gate - generating an edition is an editorial-publishing action.
  // ADMIN bypasses; everyone else must be VERIFIED. Returns 403 with
  // { kycRequired: true } which the client surfaces as a red toast.
  {
    const block = await requireKyc(
      { id: session.user.id, role: session.user.role },
      "generate the edition",
    );
    if (block) return screenPatchstackResponse((block), req, psProtection);
  }
  try {
    const body = await req.json().catch(() => ({}));
    const dateStr = (body?.date as string) || new Date().toISOString().slice(0, 10);
    const date = new Date(`${dateStr}T00:00:00.000Z`);
    if (isNaN(date.getTime())) {
      return screenPatchstackResponse((NextResponse.json({ error: "Invalid date" }, { status: 400 })), req, psProtection);
    }
    // No future-dated editions: an edition is filled from already-published
    // articles, so a future date would silently fill with today's news.
    const todayUtc = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
    if (date.getTime() > todayUtc.getTime()) {
      return screenPatchstackResponse((NextResponse.json({ error: "Cannot create a future-dated edition. Pick today or an earlier date." }, { status: 400 })), req, psProtection);
    }

    // Content window for this edition: the cover date's calendar day in IST
    // (UTC+5:30). The e-paper dated D contains only news PUBLISHED during that
    // IST day, [D 00:00 IST, D+1 00:00 IST). The "+05:30" makes JS resolve the
    // string to the right UTC instant. referenceTime = window end so freshness
    // scoring is relative to the edition's own day, not the real-world clock.
    // To switch to the print-paper model (D carries the previous day's news),
    // subtract one day from both bounds.
    const winSince = new Date(`${dateStr}T00:00:00.000+05:30`);
    const winUntil = new Date(winSince.getTime() + 24 * 60 * 60 * 1000);
    const contentWindow = { since: winSince, until: winUntil };
    const referenceTime = winUntil.getTime();

    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const tenantWhere = tenantId ? { tenantId } : { tenantId: null };

    let templates = await prisma.epaperTemplate.findMany({
      where: { active: true, ...tenantWhere },
      orderBy: { sortOrder: "asc" },
    });
    if (templates.length === 0 && !tenantId) {
      try {
        await seedEpaperTemplates(prisma);
        templates = await prisma.epaperTemplate.findMany({
          where: { active: true, ...tenantWhere },
          orderBy: { sortOrder: "asc" },
        });
      } catch (err) {
        console.error("Auto-seeding epaper templates failed:", err);
      }
    }
    if (templates.length === 0 && tenantId) {
      // Fallback read of system templates if tenant hasn't customized templates yet
      templates = await prisma.epaperTemplate.findMany({
        where: { active: true, tenantId: null },
        orderBy: { sortOrder: "asc" },
      });
    }
    if (templates.length === 0) {
      return screenPatchstackResponse((NextResponse.json({ error: "No active templates found. Please seed templates first." }, { status: 400 })), req, psProtection);
    }

    const { volumeNumber, issueNumber } = await computeVolumeIssue(date, tenantId);
    const existingEd = await prisma.epaperEdition.findFirst({
      where: { date, edition: "main", ...tenantWhere },
      select: { id: true },
    });
    const edition = existingEd
      ? await prisma.epaperEdition.update({
          where: { id: existingEd.id },
          data: { status: "draft", pageCount: templates.length, volumeNumber, issueNumber },
        })
      : await prisma.epaperEdition.create({
          data: {
            date,
            edition: "main",
            tenantId,
            status: "draft",
            pageCount: templates.length,
            title: `${dateStr} Edition`,
            volumeNumber,
            issueNumber,
          },
        });

    // If pages already exist, snapshot before wiping so a re-generate is
    // reversible from the History panel.
    const existingPageCount = await prisma.epaperPage.count({ where: { editionId: edition.id } });
    if (existingPageCount > 0) {
      await createSnapshot(edition.id, "pre-regenerate", { snappedById: session.user.id });
    }

    // Wipe any existing pages from a previous generate run.
    await prisma.epaperPage.deleteMany({ where: { editionId: edition.id } });

    // Owner decision 2026-08-11: generate EVERY template page even when its
    // slots are mostly empty. Empty slots render as visible "వార్త కావాలి"
    // placeholders, so the newsroom can SEE how many stories each section
    // still needs before the paper can go out. (The old behaviour pruned
    // pages below 3 filled stories, which hid the demand signal.)
    const usedArticles = new Set<string>();
    const summary: Array<{ pageNumber: number; templateSlug: string; label: string; filled: number; unfilled: number }> = [];
    const skipped: Array<{ templateSlug: string; filled: number }> = [];
    let pageNumber = 0;

    for (let i = 0; i < templates.length; i++) {
      const t = templates[i];
      let rawLayout = t.layout;
      if (typeof rawLayout === "string") {
        try { rawLayout = JSON.parse(rawLayout); } catch { }
      }
      const rawBlocks = (rawLayout as any)?.blocks;
      const blocks: BlockSlot[] = Array.isArray(rawBlocks) ? rawBlocks : [];

      const result = await autofillTemplate({
        templateSlug: t.slug,
        templateLayout: { blocks },
        templateRules: (t.fillRules as Record<string, unknown> | null) ?? undefined,
        excludeArticleIds: usedArticles,
        window: contentWindow,
        referenceTime,
        tenantId,
      });

      for (const id of result.usedArticleIds) usedArticles.add(id);
      pageNumber++;

      await prisma.epaperPage.create({
        data: {
          editionId: edition.id,
          pageNumber,
          label: t.defaultLabel || t.name,
          templateSlug: t.slug,
          layout: { blocks: result.blocks } as any,
          imageUrl: "", // populated on render
        },
      });

      summary.push({
        pageNumber,
        templateSlug: t.slug,
        label: t.defaultLabel || t.name,
        filled: result.filledCount,
        unfilled: result.unfilledSlotIds.length,
      });
    }

    // Final page count reflects the pruned set (not template count).
    await prisma.epaperEdition.update({ where: { id: edition.id }, data: { pageCount: pageNumber } });

    // Post-process: scan the freshly autofilled pages, wire continuation
    // blocks on later pages for lead/major articles that overflow their slots.
    // Runs BEFORE the reflow so empty slots can still become continuation
    // targets - the reflow then drops whatever empties remain.
    const continuationsCreated = await buildContinuations(edition.id);

    // Top-up: any story slot STILL empty after continuations claimed theirs is
    // filled with a same-category/district article, relaxing only the quality
    // gates (minImages/minWords). Keeps every page on-topic and complete - "a
    // full newspaper, no empty blocks" - without the historical general-pool
    // top-up that starved later sections.
    const pagesForTopUp = await prisma.epaperPage.findMany({
      where: { editionId: edition.id, pageNumber: { gt: 1 } },
      orderBy: { pageNumber: "asc" },
      select: { id: true, templateSlug: true, layout: true },
    });
    let toppedUp = 0;
    const STORY = new Set(["lead", "major", "secondary", "brief"]);
    for (const p of pagesForTopUp) {
      let rawLayout = p.layout;
      if (typeof rawLayout === "string") {
        try { rawLayout = JSON.parse(rawLayout); } catch { }
      }
      const blocks: BlockSlot[] = Array.isArray((rawLayout as any)?.blocks) ? (rawLayout as any).blocks : [];
      if (!blocks.some((b) => STORY.has(b.type) && !b.articleId && !b.locked)) continue;
      const tpl = templates.find((x) => x.slug === p.templateSlug);
      const r = await autofillTemplate({
        templateSlug: p.templateSlug ?? "",
        templateLayout: { blocks },
        templateRules: (tpl?.fillRules as Record<string, unknown> | null) ?? undefined,
        excludeArticleIds: usedArticles,
        window: contentWindow,
        referenceTime,
        topUpOnly: true,
        tenantId,
      });
      if (r.filledCount > 0) {
        for (const id of r.usedArticleIds) usedArticles.add(id);
        await prisma.epaperPage.update({
          where: { id: p.id },
          data: { layout: { blocks: r.blocks } as any },
        });
        toppedUp += r.filledCount;
      }
    }

    // Content-aware reflow for inner pages: drop unfilled slots, size blocks
    // to their article's copy, re-tile the grid so no gaps remain. The front
    // page always fills and is operator-tuned, so it's skipped - and so is any
    // page that STILL has empty story slots after top-up: those pages must
    // keep their template geometry so the "వార్త కావాలి" placeholders stay
    // visible as the newsroom's demand signal (reflow would silently delete
    // the empty slots and hide how much copy the page still needs).
    const pagesAfterTopUp = await prisma.epaperPage.findMany({
      where: { editionId: edition.id },
      select: { templateSlug: true, layout: true },
    });
    const slugsWithEmpties = pagesAfterTopUp
      .filter((p) => {
        let rawLayout = p.layout;
        if (typeof rawLayout === "string") {
          try { rawLayout = JSON.parse(rawLayout); } catch { }
        }
        const blocks: BlockSlot[] = Array.isArray((rawLayout as any)?.blocks) ? (rawLayout as any).blocks : [];
        return blocks.some((b) => STORY.has(b.type) && !b.articleId && !b.locked);
      })
      .map((p) => p.templateSlug ?? "")
      .filter(Boolean);
    const pagesAdjusted = await autoAdjustEditionPages(edition.id, { skipTemplateSlugs: ["front", ...slugsWithEmpties] });
    // Blocks were resized - re-sync each continuation's split point with its
    // source block's new capacity (buildContinuations's refresh pass).
    if (pagesAdjusted > 0) await buildContinuations(edition.id);

    return screenPatchstackResponse((NextResponse.json({
      editionId: edition.id,
      date: dateStr,
      pageCount: pageNumber,
      templatesEvaluated: templates.length,
      skipped,
      usedArticles: usedArticles.size,
      continuationsCreated,
      pagesAdjusted,
      pages: summary,
    })), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}
