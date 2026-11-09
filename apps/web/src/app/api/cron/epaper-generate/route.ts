import { NextRequest, NextResponse } from "next/server";
import { prisma, seedEpaperTemplates } from "@rayalaseema/db";
import { autofillTemplate, type BlockSlot } from "@/lib/epaper/autofill";
import { autoAdjustEditionPages } from "@/lib/epaper/auto-adjust";
import { buildContinuations } from "@/lib/epaper/continuation";
import { computeVolumeIssue } from "@/lib/epaper/numbering";
import { renderEdition } from "@/lib/epaper/render-edition";
import { requireAuth, isAuthError } from "@/lib/api-utils";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

const DISTRICT_EDITIONS = [
  { key: "kurnool", nameTe: "కర్నూలు", templateSlug: "district-kurnool" },
  { key: "nandyal", nameTe: "నంద్యాల", templateSlug: "district-nandyal" },
  { key: "ananthapuramu", nameTe: "అనంతపురం", templateSlug: "district-ananthapuramu" },
  { key: "kadapa", nameTe: "కడప", templateSlug: "district-ysr-kadapa" },
  { key: "tirupati", nameTe: "తిరుపతి", templateSlug: "district-tirupati" },
  { key: "chittoor", nameTe: "చిత్తూరు", templateSlug: "district-chittoor" },
  { key: "sri-sathya-sai", nameTe: "శ్రీ సత్యసాయి", templateSlug: "district-sri-sathya-sai" },
  { key: "annamayya", nameTe: "అన్నమయ్య", templateSlug: "district-annamayya" },
];

import crypto from "crypto";

function timingSafeMatch(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Validates request authorization:
 * Accepts Vercel Cron header (only when running on Vercel), Bearer CRON_SECRET,
 * query param ?secret=..., or an authenticated admin/editor session.
 */
async function authorizeCron(req: NextRequest): Promise<boolean> {
  const secret = process.env.CRON_SECRET;
  // Only honor x-vercel-cron header when running on Vercel platform to prevent header spoofing on VPS/Docker
  const isVercelRuntime = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);
  const isVercelCron = isVercelRuntime && req.headers.get("x-vercel-cron") === "1";
  if (isVercelCron) return true;

  const authHeader = req.headers.get("authorization") || "";
  if (secret && timingSafeMatch(authHeader, `Bearer ${secret}`)) return true;

  const spSecret = new URL(req.url).searchParams.get("secret");
  if (secret && timingSafeMatch(spSecret, secret)) return true;

  // Also allow logged-in Admin / Editor
  try {
    const session = await requireAuth(["ADMIN", "EDITOR"]);
    if (!isAuthError(session)) return true;
  } catch {}

  return false;
}

/**
 * GET & POST /api/cron/epaper-generate
 *
 * Midnight Automated ePaper Generation Pipeline (12:00 AM IST / 18:30 UTC):
 * 1. Resolves cover date (today in IST, e.g. 2026-11-10).
 * 2. Fetches all news articles published during the previous date (2026-11-09).
 *    Expands to 72 hours if previous day had fewer than 10 published articles.
 * 3. Generates the Main Broadsheet edition (Front, State, National, Cinema, Sports, Business, Editorial, District pages).
 * 4. Generates all District Editions (Kurnool, Nandyal, Anantapur, Kadapa, Tirupati, Chittoor, etc.).
 * 5. Renders every page with high-fidelity WebP images, vector PDF, and clickable hotspots.
 * 6. Sets status: "ready" and workflowState: "PUBLISHED" so it is immediately readable on /epaper.
 */
export async function GET(req: NextRequest) {
  return handleGenerate(req);
}

export async function POST(req: NextRequest) {
  return handleGenerate(req);
}

async function handleGenerate(req: NextRequest) {
  const isAuthorized = await authorizeCron(req);
  if (!isAuthorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const targetDateParam = url.searchParams.get("date");
  const force = url.searchParams.get("force") === "true";
  const singleEditionParam = url.searchParams.get("edition"); // e.g. "main" or "kurnool"

  // 1. Calculate Target Cover Date in IST (Asia/Kolkata)
  // When running at 00:00 IST on 10/11/2026, today's cover date is 2026-11-10.
  const nowIstStr = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const coverDateStr = targetDateParam && /^\d{4}-\d{2}-\d{2}$/.test(targetDateParam)
    ? targetDateParam
    : nowIstStr;

  const coverDate = new Date(`${coverDateStr}T00:00:00.000Z`);

  // Previous date calculation (e.g. 2026-11-09)
  const prevDate = new Date(coverDate.getTime() - 24 * 60 * 60 * 1000);
  const prevDateStr = prevDate.toISOString().slice(0, 10);

  // Content Window: Published news from previous date 00:00:00 IST to 23:59:59 IST
  let winSince = new Date(`${prevDateStr}T00:00:00.000+05:30`);
  let winUntil = new Date(`${coverDateStr}T00:00:00.000+05:30`);

  // Check article density in previous 24h window
  const countInWindow = await prisma.content.count({
    where: {
      type: "ARTICLE",
      status: "PUBLISHED",
      publishedAt: { gte: winSince, lte: winUntil },
    },
  });

  // If low article count, expand window back 72 hours so pages are always full of news
  if (countInWindow < 12) {
    winSince = new Date(winUntil.getTime() - 72 * 60 * 60 * 1000);
  }

  const contentWindow = { since: winSince, until: winUntil };
  const referenceTime = winUntil.getTime();

  // Ensure active templates exist
  let allTemplates = await prisma.epaperTemplate.findMany({
    where: { active: true },
    orderBy: { sortOrder: "asc" },
  });
  if (allTemplates.length === 0) {
    try {
      await seedEpaperTemplates(prisma);
      allTemplates = await prisma.epaperTemplate.findMany({
        where: { active: true },
        orderBy: { sortOrder: "asc" },
      });
    } catch (err) {
      console.error("[epaper-cron] Failed to seed templates:", err);
    }
  }

  if (allTemplates.length === 0) {
    return NextResponse.json({ error: "No active ePaper templates available" }, { status: 500 });
  }

  const results: Record<string, unknown> = {};

  // 2. Generate Main Newspaper Edition (Filter out district-specific templates so Main is a statewide broadsheet)
  if (!singleEditionParam || singleEditionParam === "main") {
    try {
      const mainTemplates = allTemplates.filter((t) => !t.slug.startsWith("district-"));
      const mainResult = await generateSingleEdition({
        date: coverDate,
        dateStr: coverDateStr,
        editionKey: "main",
        title: `${coverDateStr} ప్రధాన ఎడిషన్`,
        templates: mainTemplates.length > 0 ? mainTemplates : allTemplates,
        contentWindow,
        referenceTime,
      });
      results.main = mainResult;
    } catch (err: any) {
      console.error("[epaper-cron] Main edition generation failed:", err);
      results.main = { error: err?.message || String(err) };
    }
  }

  // 3. Generate District Editions
  const targetDistricts = singleEditionParam && singleEditionParam !== "main"
    ? DISTRICT_EDITIONS.filter((d) => d.key === singleEditionParam)
    : DISTRICT_EDITIONS;

  for (const dist of targetDistricts) {
    if (singleEditionParam && singleEditionParam !== dist.key && singleEditionParam !== "all") {
      continue;
    }
    try {
      // For district editions, prioritize the district template as Page 1
      const distTemplates = [
        allTemplates.find((t) => t.slug === dist.templateSlug),
        allTemplates.find((t) => t.slug === "front"),
        allTemplates.find((t) => t.slug === "section-cinema"),
        allTemplates.find((t) => t.slug === "section-sports"),
        allTemplates.find((t) => t.slug === "section-andhra-pradesh"),
      ].filter(Boolean) as typeof allTemplates;

      const distResult = await generateSingleEdition({
        date: coverDate,
        dateStr: coverDateStr,
        editionKey: dist.key,
        title: `${coverDateStr} ${dist.nameTe} ఎడిషన్`,
        templates: distTemplates.length > 0 ? distTemplates : allTemplates.slice(0, 4),
        contentWindow,
        referenceTime,
      });
      results[dist.key] = distResult;
    } catch (err: any) {
      console.error(`[epaper-cron] District edition ${dist.key} failed:`, err);
      results[dist.key] = { error: err?.message || String(err) };
    }
  }

  return NextResponse.json({
    success: true,
    coverDate: coverDateStr,
    previousDate: prevDateStr,
    windowStart: winSince.toISOString(),
    windowEnd: winUntil.toISOString(),
    editions: results,
  });
}

/**
 * Builds and renders a single EpaperEdition with its pages,
 * setting status: "ready" and workflowState: "PUBLISHED".
 */
async function generateSingleEdition({
  date,
  dateStr,
  editionKey,
  title,
  templates,
  contentWindow,
  referenceTime,
}: {
  date: Date;
  dateStr: string;
  editionKey: string;
  title: string;
  templates: any[];
  contentWindow: { since: Date; until: Date };
  referenceTime: number;
}) {
  const { volumeNumber, issueNumber } = await computeVolumeIssue(date);

  const edition = await prisma.epaperEdition.upsert({
    where: { date_edition: { date, edition: editionKey } },
    update: {
      status: "generating",
      workflowState: "PUBLISHED",
      active: true,
      title,
      volumeNumber,
      issueNumber,
    },
    create: {
      date,
      edition: editionKey,
      status: "generating",
      workflowState: "PUBLISHED",
      active: true,
      title,
      volumeNumber,
      issueNumber,
      pageCount: templates.length,
    },
  });

  // Wipe previous draft pages for clean generation
  await prisma.epaperPage.deleteMany({ where: { editionId: edition.id } });

  const usedArticles = new Set<string>();
  let pageNumber = 0;

  for (let i = 0; i < templates.length; i++) {
    const t = templates[i];
    let rawLayout = t.layout;
    if (typeof rawLayout === "string") {
      try { rawLayout = JSON.parse(rawLayout); } catch {}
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
        imageUrl: "",
      },
    });
  }

  await prisma.epaperEdition.update({
    where: { id: edition.id },
    data: { pageCount: pageNumber },
  });

  // Build story continuations
  await buildContinuations(edition.id);

  // Top up empty slots
  const pagesForTopUp = await prisma.epaperPage.findMany({
    where: { editionId: edition.id, pageNumber: { gt: 1 } },
    orderBy: { pageNumber: "asc" },
    select: { id: true, templateSlug: true, layout: true },
  });
  const STORY = new Set(["lead", "major", "secondary", "brief"]);
  for (const p of pagesForTopUp) {
    let rawLayout = p.layout;
    if (typeof rawLayout === "string") {
      try { rawLayout = JSON.parse(rawLayout); } catch {}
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
    });
    if (r.filledCount > 0) {
      for (const id of r.usedArticleIds) usedArticles.add(id);
      await prisma.epaperPage.update({
        where: { id: p.id },
        data: { layout: { blocks: r.blocks } as any },
      });
    }
  }

  // Reflow inner pages
  await autoAdjustEditionPages(edition.id, { skipTemplateSlugs: ["front"] });

  // 4. Render edition to ready status (generates WebP images + PDF + hotspots)
  const renderRes = await renderEdition(edition.id, "cron-midnight");

  return {
    editionId: edition.id,
    editionKey,
    pageCount: pageNumber,
    usedArticles: usedArticles.size,
    pdfUrl: renderRes.pdfUrl,
    status: "ready",
  };
}

