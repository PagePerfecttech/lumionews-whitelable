// Auto-fill engine for the e-paper v2.
//
// Given today's published articles + a template's block layout, score each
// article against every story slot and greedily assign the best-scoring
// article to each slot (without reusing an article).
//
// Story-bearing block types: lead, major, secondary, brief. Other block
// types (masthead, section-band, ad, image, text, story-jump) are skipped.

import { prisma } from "@rayalaseema/db";

export interface BlockSlot {
  id: string;
  type: string;
  x: number;
  y: number;
  w: number;
  h: number;
  slotFilter?: {
    categorySlug?: string;
    districtSlug?: string;
    minImages?: number;
    minWords?: number;
    maxWords?: number;
    breaking?: boolean;
  };
  // Filled by autofill
  articleId?: string;
  // Operator-locked → autofill should not overwrite
  locked?: boolean;
}

export interface AutofillInput {
  templateSlug: string;
  templateLayout: { blocks: BlockSlot[] };
  // Template-level filter (e.g. district-kurnool → only kurnool district articles)
  templateRules?: Record<string, unknown>;
  // Articles already used by other pages of the same edition (avoid duplicates).
  excludeArticleIds?: Set<string>;
  // Date-anchored content window. When set, the candidate pool is restricted to
  // articles published within [since, until) instead of the rolling "last 7
  // days from now". This makes a date's edition contain only that date's news.
  window?: { since: Date; until: Date };
  // Reference instant for freshness/popularity scoring (defaults to now). For a
  // date-anchored edition this is the window end, so "freshness" is relative to
  // the edition's own day, not the real-world clock when you click Generate.
  referenceTime?: number;
  // Top-up mode: leave already-assigned slots untouched and fill ONLY the
  // still-empty story slots, relaxing the slot QUALITY gates (minImages/
  // minWords/breaking) while keeping the category/district identity. Run after
  // continuations claim their slots so no block is left empty.
  topUpOnly?: boolean;
  tenantId?: string | null;
}

// Front-page slots get a heavy bonus on the top breaking+featured story so the
// edition's biggest headline lands on Page 1 regardless of category mix.
const FRONT_TEMPLATE_SLUG = "front";

const STORY_TYPES = new Set(["lead", "major", "secondary", "brief"]);

const SLOT_TYPE_PRIORITY: Record<string, number> = {
  // Higher priority slots get filled first
  lead: 100,
  major: 70,
  secondary: 40,
  brief: 10,
};

interface ScoredArticle {
  id: string;
  title: string;
  summary: string | null;
  categorySlug: string;
  districtSlug: string | null;
  hasImage: boolean;
  wordCount: number;
  breaking: boolean;
  featured: boolean;
  publishedAt: Date | null;
  viewCount: number;
}

/**
 * Reader-pull heatmap: 7-day view-count share per category, normalized to
 * [0..1]. Categories pulling the most reader attention get a soft bonus in
 * scoreFit so the next day's paper auto-leads toward what the audience
 * actually consumes. Cached in-memory per request via the closure (one
 * compute per autofill run).
 */
async function categoryHeatMap(referenceTime = Date.now()): Promise<Record<string, number>> {
  // 7-day view-share ending at the reference time (the edition's day for a
  // date-anchored run), so the heatmap reflects reader behaviour up to then.
  const until = new Date(referenceTime);
  const since = new Date(referenceTime - 7 * 24 * 60 * 60 * 1000);
  // Spec #1 #133: articles live on the unified Content table where type='ARTICLE'.
  const rows = await prisma.content.findMany({
    where: { type: "ARTICLE", status: "PUBLISHED", publishedAt: { gte: since, lt: until } },
    select: { viewCount: true, category: { select: { slug: true } } },
  });
  const sumBySlug: Record<string, number> = {};
  let total = 0;
  for (const r of rows) {
    // Content.category is nullable - skip uncategorised rows from the heat map.
    const slug = r.category?.slug;
    if (!slug) continue;
    sumBySlug[slug] = (sumBySlug[slug] || 0) + r.viewCount;
    total += r.viewCount;
  }
  if (total === 0) return {};
  const heat: Record<string, number> = {};
  for (const [slug, v] of Object.entries(sumBySlug)) {
    heat[slug] = v / total;
  }
  return heat;
}

// Related category fallback mapping to ensure specialized section pages
// (like National, International, Business) never remain empty when wire feeds
// or reporters tag articles under closely related sub-beats.
const RELATED_CATEGORY_MAP: Record<string, string[]> = {
  national: ["national", "politics", "crime", "special-coverage"],
  international: ["international", "world", "nri", "technology"],
  "andhra-pradesh": ["andhra-pradesh", "politics", "crime"],
  telangana: ["telangana", "politics", "crime"],
  business: ["business", "markets", "economy"],
  sports: ["sports", "cricket"],
  entertainment: ["entertainment", "cinema", "movie-reviews"],
};

async function loadCandidatePool(input: AutofillInput): Promise<ScoredArticle[]> {
  const tenantFilter = input.tenantId ? { tenantId: input.tenantId } : { tenantId: null };
  // Date-anchored window when provided (a specific edition date) - the pool is
  // restricted to articles PUBLISHED within [since, until). Without a window it
  // falls back to the rolling "last 7 days from now" behaviour.
  const publishedAt: { gte: Date; lt?: Date } = {
    gte: input.window?.since ?? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
  };
  if (input.window?.until) publishedAt.lt = input.window.until;
  const where: Record<string, unknown> = {
    status: "PUBLISHED",
    deletedAt: null,
    publishedAt,
    ...tenantFilter,
  };
  // Honor template-level rules where possible at the DB level for perf.
  if (input.templateRules?.categorySlug) {
    const cat = String(input.templateRules.categorySlug);
    const pool = RELATED_CATEGORY_MAP[cat] || [cat];
    (where as Record<string, unknown>).category = { slug: { in: pool } };
  }
  if (input.templateRules?.districtSlug) {
    (where as Record<string, unknown>).constituency = {
      district: { slug: input.templateRules.districtSlug },
    };
  }

  // Spec #1 #133: pool reads from Content where type=ARTICLE. Content lacks
  // the `breaking` boolean (broken-news lives on type='BREAKING_NEWS' rows
  // now); we set breaking=false for the pool so scoring still runs cleanly.
  let rows = await prisma.content.findMany({
    where: { ...(where as any), type: "ARTICLE" },
    select: {
      id: true,
      title: true,
      summary: true,
      body: true,
      featuredImage: true,
      featured: true,
      publishedAt: true,
      viewCount: true,
      category: { select: { slug: true } },
      constituency: { select: { district: { select: { slug: true } } } },
    },
    orderBy: { publishedAt: "desc" },
    take: 500,
  });

  // Graceful fallback 1: If strict date window returned no articles, widen window
  // to last 30 days so new editions are not populated with empty slots.
  if (rows.length === 0 && input.window) {
    const fallbackWhere = { ...where };
    delete (fallbackWhere as any).publishedAt;
    rows = await prisma.content.findMany({
      where: { ...(fallbackWhere as any), type: "ARTICLE", ...tenantFilter },
      select: {
        id: true,
        title: true,
        summary: true,
        body: true,
        featuredImage: true,
        featured: true,
        publishedAt: true,
        viewCount: true,
        category: { select: { slug: true } },
        constituency: { select: { district: { select: { slug: true } } } },
      },
      orderBy: { publishedAt: "desc" },
      take: 500,
    });
  }

  // Graceful fallback 2: If template rules (category/district) still yielded 0 articles,
  // load recent published articles across any category so pages are never left empty.
  if (rows.length === 0) {
    rows = await prisma.content.findMany({
      where: { type: "ARTICLE", status: "PUBLISHED", deletedAt: null, ...tenantFilter },
      select: {
        id: true,
        title: true,
        summary: true,
        body: true,
        featuredImage: true,
        featured: true,
        publishedAt: true,
        viewCount: true,
        category: { select: { slug: true } },
        constituency: { select: { district: { select: { slug: true } } } },
      },
      orderBy: { publishedAt: "desc" },
      take: 500,
    });
  }

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    summary: r.summary,
    categorySlug: r.category?.slug ?? "",
    districtSlug: r.constituency?.district.slug ?? null,
    hasImage: !!r.featuredImage,
    wordCount: (r.body || "").replace(/<[^>]+>/g, " ").trim().split(/\s+/).filter(Boolean).length,
    breaking: false,
    featured: r.featured,
    publishedAt: r.publishedAt,
    viewCount: r.viewCount,
  }));
}

/**
 * Score how well an article fits a slot. Higher = better. Negative = disqualified.
 * Hard filters are checked first; soft preferences add to score.
 *
 * `heat` is an optional category → 7-day view-share map (0..1). When supplied,
 * adds up to +15 to popular categories so the auto-fill steers toward what
 * readers actually consume.
 */
function scoreFit(
  slot: BlockSlot,
  a: ScoredArticle,
  heat?: Record<string, number>,
  templateSlug?: string,
  relax: boolean | { category?: boolean; quality?: boolean } = false,
  referenceTime = Date.now(),
): number {
  const f = slot.slotFilter || {};
  const relaxCategory = relax === true || (typeof relax === "object" && !!relax.category);
  const relaxQuality = typeof relax === "object" && !!relax.quality;

  // Hard disqualifiers. `category` relax ignores the category/district match
  // (general-pool fallback); `quality` relax keeps the page's identity but
  // waives the image/length gates - used by the top-up pass so a thin category
  // still fills its own page instead of leaving empty blocks.
  if (!relaxCategory) {
    if (f.categorySlug) {
      const pool = RELATED_CATEGORY_MAP[f.categorySlug] || [f.categorySlug];
      if (!pool.includes(a.categorySlug)) return -1;
    }
    if (f.districtSlug && f.districtSlug !== a.districtSlug) return -1;
  }
  if (!relaxQuality) {
    if (f.minImages && f.minImages > 0 && !a.hasImage) return -1;
    if (f.minWords && a.wordCount < f.minWords) return -1;
    if (f.maxWords && a.wordCount > f.maxWords) return -1;
    if (f.breaking && !a.breaking) return -1;
  }

  let s = 0;
  // Reward exact category match
  if (f.categorySlug && f.categorySlug === a.categorySlug) {
    s += 25;
  }

  // Slot type preferences
  switch (slot.type) {
    case "lead":
      s += a.featured ? 30 : 0;
      s += a.breaking ? 25 : 0;
      s += a.hasImage ? 20 : 0;
      // Lead slots are tall - strongly prefer long copy so the block fills with
      // body text instead of leaving white space under the headline/photo.
      s += Math.min(a.wordCount / 25, 40);
      break;
    case "major":
      s += a.hasImage ? 15 : 0;
      s += Math.min(a.wordCount / 40, 20);  // majors are tall too - reward length
      break;
    case "secondary":
      s += a.hasImage ? 8 : 0;
      s += a.wordCount > 100 && a.wordCount < 600 ? 5 : 0;
      break;
    case "brief":
      s += a.wordCount > 50 && a.wordCount < 250 ? 8 : 0; // shorter copy fits briefs
      break;
  }

  // Universal soft factors
  s += Math.min(a.viewCount / 100, 10);    // popularity nudge, cap at +10
  if (a.publishedAt) {
    const hoursOld = (referenceTime - a.publishedAt.getTime()) / 3600_000;
    s += Math.max(0, 10 - hoursOld);       // freshness bonus, decays over 10h
  }
  // Reader-pull heatmap nudge: 7-day view-share for this article's category.
  // Boosts categories the audience is actually consuming.
  if (heat && heat[a.categorySlug]) {
    s += heat[a.categorySlug] * 15;
  }

  // Front-page priority: ensure the day's top breaking+featured story always
  // wins Page 1's lead/major slots. Without this the heatmap can swing the
  // lead toward a popular evergreen category and bury today's actual headline.
  if (templateSlug === FRONT_TEMPLATE_SLUG && (slot.type === "lead" || slot.type === "major")) {
    if (a.breaking) s += 40;
    if (a.featured) s += 30;
  }

  return s;
}

export interface AutofillResult {
  blocks: BlockSlot[];
  filledCount: number;
  unfilledSlotIds: string[];
  usedArticleIds: Set<string>;
}

/**
 * Run greedy auto-fill on a template's layout.
 *  - Story-bearing slots (lead/major/secondary/brief) get their `articleId` set.
 *  - Locked slots are left untouched, but their articleId is added to the used set.
 *  - Other block types pass through unchanged.
 */
export async function autofillTemplate(input: AutofillInput): Promise<AutofillResult> {
  const refTime = input.referenceTime ?? Date.now();
  const [pool, heat] = await Promise.all([loadCandidatePool(input), categoryHeatMap(refTime)]);
  const used = new Set<string>(input.excludeArticleIds || []);
  const allBlocks = Array.isArray(input.templateLayout?.blocks) ? input.templateLayout.blocks : [];
  // Preserve any already-locked assignments
  for (const b of allBlocks) {
    if (b.locked && b.articleId) used.add(b.articleId);
  }

  // Sort slots by priority - fill leads before briefs so leads get pick of pool.
  const storySlots = allBlocks
    .filter((b) => STORY_TYPES.has(b.type) && !b.locked)
    .sort((a, b) => (SLOT_TYPE_PRIORITY[b.type] ?? 0) - (SLOT_TYPE_PRIORITY[a.type] ?? 0));

  const unfilled: string[] = [];
  let filled = 0;

  for (const slot of storySlots) {
    // Top-up mode: existing assignments are untouchable; only empty slots fill.
    if (input.topUpOnly && slot.articleId) continue;
    const relax = input.topUpOnly ? { quality: true } : false;
    let bestArticle: ScoredArticle | null = null;
    let bestScore = -1;
    for (const a of pool) {
      if (used.has(a.id)) continue;
      const score = scoreFit(slot, a, heat, input.templateSlug, relax, refTime);
      if (score > bestScore) {
        bestScore = score;
        bestArticle = a;
      }
    }
    if (bestArticle && bestScore >= 0) {
      slot.articleId = bestArticle.id;
      used.add(bestArticle.id);
      filled++;
    } else {
      slot.articleId = undefined;
      unfilled.push(slot.id);
    }
  }

  // NOTE: an earlier version topped up under-filled section pages from the
  // general pool ("fill more"), but with a limited article pool that just made
  // the first few section pages hog every story and starved later sections
  // (fewer total pages, less variety). Pages already read full via continuation
  // blocks + body-flow, so we keep autofill strictly on-category here and let
  // the empty-page pruner drop genuinely thin pages.
  return {
    blocks: input.templateLayout.blocks,
    filledCount: filled,
    unfilledSlotIds: unfilled,
    usedArticleIds: used,
  };
}
