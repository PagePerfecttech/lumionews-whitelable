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

export interface DistrictEditionConfig {
  key: string;
  nameTe: string;
  templateSlug: string;
  state: "AP" | "TG";
}

export const DISTRICT_EDITIONS: DistrictEditionConfig[] = [
  // ── Andhra Pradesh (26 Districts)
  { key: "kurnool", nameTe: "కర్నూలు", templateSlug: "district-kurnool", state: "AP" },
  { key: "nandyal", nameTe: "నంద్యాల", templateSlug: "district-nandyal", state: "AP" },
  { key: "ananthapuramu", nameTe: "అనంతపురం", templateSlug: "district-ananthapuramu", state: "AP" },
  { key: "kadapa", nameTe: "వైఎస్సార్ కడప", templateSlug: "district-ysr-kadapa", state: "AP" },
  { key: "tirupati", nameTe: "తిరుపతి", templateSlug: "district-tirupati", state: "AP" },
  { key: "chittoor", nameTe: "చిత్తూరు", templateSlug: "district-chittoor", state: "AP" },
  { key: "sri-sathya-sai", nameTe: "శ్రీ సత్యసాయి", templateSlug: "district-sri-sathya-sai", state: "AP" },
  { key: "annamayya", nameTe: "అన్నమయ్య", templateSlug: "district-annamayya", state: "AP" },
  { key: "visakhapatnam", nameTe: "విశాఖపట్నం", templateSlug: "district-visakhapatnam", state: "AP" },
  { key: "anakapalli", nameTe: "అనకాపల్లి", templateSlug: "district-anakapalli", state: "AP" },
  { key: "kakinada", nameTe: "కాకినాడ", templateSlug: "district-kakinada", state: "AP" },
  { key: "konaseema", nameTe: "కోనసీమ", templateSlug: "district-konaseema", state: "AP" },
  { key: "east-godavari", nameTe: "తూర్పు గోదావరి", templateSlug: "district-east-godavari", state: "AP" },
  { key: "west-godavari", nameTe: "పశ్చిమ గోదావరి", templateSlug: "district-west-godavari", state: "AP" },
  { key: "eluru", nameTe: "ఏలూరు", templateSlug: "district-eluru", state: "AP" },
  { key: "krishna", nameTe: "కృష్ణా", templateSlug: "district-krishna", state: "AP" },
  { key: "ntr", nameTe: "ఎన్టీఆర్", templateSlug: "district-ntr", state: "AP" },
  { key: "guntur", nameTe: "గుంటూరు", templateSlug: "district-guntur", state: "AP" },
  { key: "bapatla", nameTe: "బాపట్ల", templateSlug: "district-bapatla", state: "AP" },
  { key: "palnadu", nameTe: "పల్నాడు", templateSlug: "district-palnadu", state: "AP" },
  { key: "prakasam", nameTe: "ప్రకాశం", templateSlug: "district-prakasam", state: "AP" },
  { key: "nellore", nameTe: "నెల్లూరు", templateSlug: "district-nellore", state: "AP" },
  { key: "srikakulam", nameTe: "శ్రీకాకుళం", templateSlug: "district-srikakulam", state: "AP" },
  { key: "vizianagaram", nameTe: "విజయనగరం", templateSlug: "district-vizianagaram", state: "AP" },
  { key: "parvathipuram-manyam", nameTe: "పార్వతీపురం మన్యం", templateSlug: "district-parvathipuram-manyam", state: "AP" },
  { key: "alluri-sitharama-raju", nameTe: "అల్లూరి సీతారామరాజు", templateSlug: "district-alluri-sitharama-raju", state: "AP" },

  // ── Telangana (33 Districts)
  { key: "hyderabad", nameTe: "హైదరాబాద్", templateSlug: "district-hyderabad", state: "TG" },
  { key: "ranga-reddy", nameTe: "రంగారెడ్డి", templateSlug: "district-ranga-reddy", state: "TG" },
  { key: "medchal-malkajgiri", nameTe: "మేడ్చల్ మల్కాజ్‌గిరి", templateSlug: "district-medchal-malkajgiri", state: "TG" },
  { key: "warangal", nameTe: "వరంగల్", templateSlug: "district-warangal", state: "TG" },
  { key: "hanamkonda", nameTe: "హనుమకొండ", templateSlug: "district-hanamkonda", state: "TG" },
  { key: "karimnagar", nameTe: "కరీంనగర్", templateSlug: "district-karimnagar", state: "TG" },
  { key: "nizamabad", nameTe: "నిజామాబాద్", templateSlug: "district-nizamabad", state: "TG" },
  { key: "khammam", nameTe: "ఖమ్మం", templateSlug: "district-khammam", state: "TG" },
  { key: "nalgonda", nameTe: "నల్గొండ", templateSlug: "district-nalgonda", state: "TG" },
  { key: "mahabubnagar", nameTe: "మహబూబ్‌నగర్", templateSlug: "district-mahabubnagar", state: "TG" },
  { key: "bhadradri-kothagudem", nameTe: "భద్రాద్రి కొత్తగూడెం", templateSlug: "district-bhadradri-kothagudem", state: "TG" },
  { key: "siddipet", nameTe: "సిద్దిపేట", templateSlug: "district-siddipet", state: "TG" },
  { key: "suryapet", nameTe: "సూర్యాపేట", templateSlug: "district-suryapet", state: "TG" },
  { key: "mancherial", nameTe: "మంచిర్యాల", templateSlug: "district-mancherial", state: "TG" },
  { key: "jagtial", nameTe: "జగిత్యాల", templateSlug: "district-jagtial", state: "TG" },
  { key: "peddapalli", nameTe: "పెద్దపల్లి", templateSlug: "district-peddapalli", state: "TG" },
  { key: "kamareddy", nameTe: "కామారెడ్డి", templateSlug: "district-kamareddy", state: "TG" },
  { key: "sangareddy", nameTe: "సంగారెడ్డి", templateSlug: "district-sangareddy", state: "TG" },
  { key: "medak", nameTe: "మెదక్", templateSlug: "district-medak", state: "TG" },
  { key: "vikarabad", nameTe: "వికారాబాద్", templateSlug: "district-vikarabad", state: "TG" },
  { key: "jangaon", nameTe: "జనగామ", templateSlug: "district-jangaon", state: "TG" },
  { key: "yadadri-bhuvanagiri", nameTe: "యాదాద్రి భువనగిరి", templateSlug: "district-yadadri-bhuvanagiri", state: "TG" },
  { key: "nagarkurnool", nameTe: "నాగర్‌కర్నూల్", templateSlug: "district-nagarkurnool", state: "TG" },
  { key: "wanaparthy", nameTe: "వనపర్తి", templateSlug: "district-wanaparthy", state: "TG" },
  { key: "jogulamba-gadwal", nameTe: "జోగులాంబ గద్వాల", templateSlug: "district-jogulamba-gadwal", state: "TG" },
  { key: "narayanpet", nameTe: "నారాయణపేట", templateSlug: "district-narayanpet", state: "TG" },
  { key: "mahabubabad", nameTe: "మహబూబాబాద్", templateSlug: "district-mahabubabad", state: "TG" },
  { key: "jayashankar-bhupalpally", nameTe: "జయశంకర్ భూపాలపల్లి", templateSlug: "district-jayashankar-bhupalpally", state: "TG" },
  { key: "mulugu", nameTe: "ములుగు", templateSlug: "district-mulugu", state: "TG" },
  { key: "adilabad", nameTe: "ఆదిలాబాద్", templateSlug: "district-adilabad", state: "TG" },
  { key: "nirmal", nameTe: "నిర్మల్", templateSlug: "district-nirmal", state: "TG" },
  { key: "asifabad", nameTe: "ఆసిఫాబాద్", templateSlug: "district-asifabad", state: "TG" },
  { key: "rajanna-sircilla", nameTe: "రాజన్న సిరిసిల్ల", templateSlug: "district-rajanna-sircilla", state: "TG" },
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

  // 2. Generate Main Newspaper Edition (Structured broadsheet sequence with National, International, State, Sports, Cinema)
  if (!singleEditionParam || singleEditionParam === "main") {
    try {
      const mainPreferredSlugs = [
        "front",                       // Page 1: ముఖ్యాంశాలు (Lead & Top Stories)
        "section-andhra-pradesh",      // Page 2: ఆంధ్రప్రదేశ్ (AP State)
        "section-telangana",           // Page 3: తెలంగాణ (Telangana State)
        "section-national",            // Page 4: జాతీయం (National News)
        "section-international",       // Page 5: అంతర్జాతీయం (World / International News)
        "section-politics",            // Page 6: రాజకీయాలు (Politics)
        "section-business",            // Page 7: బిజినెస్ (Business & Markets)
        "section-sports",              // Page 8: క్రీడలు (Sports)
        "section-cinema",              // Page 9: సినిమా (Cinema & Entertainment)
        "section-editorial",           // Page 10: సంపాదకీయం (Editorial & Opinion)
        "section-classifieds",         // Page 11: క్లాసిఫైడ్స్ (Classifieds & Notices)
        "utility",                     // Page 12: రాశిఫలాలు & పంచాంగం (Horoscope & Panchangam)
      ];

      const orderedMain = mainPreferredSlugs
        .map((slug) => allTemplates.find((t) => t.slug === slug))
        .filter(Boolean) as typeof allTemplates;

      const mainTemplates = orderedMain.length >= 6
        ? orderedMain
        : allTemplates.filter((t) => !t.slug.startsWith("district-"));

      const mainResult = await generateSingleEdition({
        date: coverDate,
        dateStr: coverDateStr,
        editionKey: "main",
        title: `${coverDateStr} ప్రధాన ఎడిషన్`,
        templates: mainTemplates,
        contentWindow,
        referenceTime,
      });
      results.main = mainResult;
    } catch (err: any) {
      console.error("[epaper-cron] Main edition generation failed:", err);
      results.main = { error: err?.message || String(err) };
    }
  }

  // 3. Generate District Editions (AP & Telangana)
  // When ?edition=all is specified, generate all 59 districts.
  // In default midnight automated runs, generate flagship districts (Rayalaseema + Major urban hubs)
  // to guarantee execution completes within serverless timeouts. Any district is runnable via ?edition=<key>.
  const FLAGSHIP_DISTRICT_KEYS = new Set([
    "kurnool", "nandyal", "ananthapuramu", "kadapa", "tirupati", "chittoor",
    "sri-sathya-sai", "annamayya", "visakhapatnam", "ntr", "guntur",
    "hyderabad", "warangal", "karimnagar"
  ]);

  const targetDistricts = singleEditionParam && singleEditionParam !== "main" && singleEditionParam !== "all"
    ? DISTRICT_EDITIONS.filter((d) => d.key === singleEditionParam)
    : singleEditionParam === "all"
    ? DISTRICT_EDITIONS
    : DISTRICT_EDITIONS.filter((d) => FLAGSHIP_DISTRICT_KEYS.has(d.key));

  for (const dist of targetDistricts) {
    try {
      // Build authentic multi-page district edition with National & International pages included:
      const stateSectionSlug = dist.state === "TG" ? "section-telangana" : "section-andhra-pradesh";
      const distTemplates = [
        allTemplates.find((t) => t.slug === dist.templateSlug) || allTemplates.find((t) => t.slug === "front"),
        allTemplates.find((t) => t.slug === stateSectionSlug) || allTemplates.find((t) => t.slug === "section-andhra-pradesh"),
        allTemplates.find((t) => t.slug === "section-national"),
        allTemplates.find((t) => t.slug === "section-international"),
        allTemplates.find((t) => t.slug === "section-politics") || allTemplates.find((t) => t.slug === "section-business"),
        allTemplates.find((t) => t.slug === "section-sports"),
        allTemplates.find((t) => t.slug === "section-cinema"),
        allTemplates.find((t) => t.slug === "front"),
      ].filter(Boolean) as typeof allTemplates;

      const distResult = await generateSingleEdition({
        date: coverDate,
        dateStr: coverDateStr,
        editionKey: dist.key,
        title: `${coverDateStr} ${dist.nameTe} ఎడిషన్`,
        templates: distTemplates.length > 0 ? distTemplates : allTemplates.slice(0, 6),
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

  const existingEdition = await prisma.epaperEdition.findFirst({
    where: { date, edition: editionKey, tenantId: null },
    select: { id: true },
  });
  const edition = existingEdition
    ? await prisma.epaperEdition.update({
        where: { id: existingEdition.id },
        data: {
          status: "generating",
          workflowState: "PUBLISHED",
          active: true,
          title,
          volumeNumber,
          issueNumber,
        },
      })
    : await prisma.epaperEdition.create({
        data: {
          date,
          edition: editionKey,
          tenantId: null,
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

