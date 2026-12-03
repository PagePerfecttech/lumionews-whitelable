
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError } from "@/lib/api-utils";
import { safeFetch } from "@/lib/ssrf-guard";
import { buildSlugFromTitle, sanitizeSlug, cleanHeadline } from "@/lib/slug";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const NEWSDATA_API_KEY =
  process.env.NEWSDATA_API_KEY ||
  process.env.NEWS_API_KEY ||
  process.env.news_api_key ||
  process.env.NEWSDATA_KEY ||
  process.env.NEWS_DATA_API_KEY;
const PTI_CENTERCODE = process.env.PTI_CENTERCODE;

// PTI subcategory tokens that are internal-only per the PTI API doc -
// articles whose subcategory contains ONLY these are dropped.
const PTI_NOISE_SUBCATS = new Set(["GEN", "ESPL", "DSB"]);

// PTI vocabulary, used to disambiguate the `category` query param. If a
// caller sends ?category=CRI we filter by subcategory token; if they
// send ?category=BUSINESS we filter by top-level category. Both are
// case-insensitive on the wire.
const PTI_TOP_CATEGORIES = new Set([
  "NATIONAL", "NATION", "BUSINESS", "SPORTS",
  "FOREIGN", "INTERNATIONAL", "INDIA",
]);
const PTI_SUBCATEGORIES = new Set([
  "NAT", "INT", "SPO", "CRI", "COM", "ECO",
  "LGL", "ENT", "NRG", "ERG", "WRG", "SRG",
]);

// Map PTI's "Wednesday, Jan 24, 2024 12:11:22" timestamp to ISO. PTI runs
// on IST (Asia/Kolkata) but the string carries no offset, so we append
// +05:30 to keep downstream new Date() consumers honest.
function parsePtiPublishedAt(raw: string): string {
  if (!raw) return new Date().toISOString();
  // Strip the leading day-name + comma; Date() can parse the rest.
  const cleaned = raw.replace(/^[A-Za-z]+,\s*/, "").trim();
  const d = new Date(`${cleaned} +05:30`);
  return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

// Strip HTML tags + collapse whitespace. Used to derive a plain-text
// description from PTI's <p>-wrapped story body.
function stripHtml(s: string): string {
  return (s || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Extract actual article paragraphs and open-graph image directly from the source web page.
 */
async function extractArticleBody(url: string): Promise<{ text: string; image?: string } | null> {
  if (!url || !url.startsWith("http")) return null;
  try {
    const res = await safeFetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const ogImg = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)?.[1];
    const cleaned = html
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<nav[\s\S]*?<\/nav>/gi, "")
      .replace(/<header[\s\S]*?<\/header>/gi, "")
      .replace(/<footer[\s\S]*?<\/footer>/gi, "");
    const pMatches = cleaned.match(/<p[^>]*>([\s\S]*?)<\/p>/gi);
    if (pMatches) {
      const paras = pMatches
        .map((p) => p.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim())
        .filter((p) => p.length > 50 && !p.toLowerCase().includes("copyright") && !p.toLowerCase().includes("cookie"));
      if (paras.length > 0) {
        return {
          text: paras.slice(0, 10).map((p) => `<p>${p}</p>`).join("\n"),
          image: ogImg || undefined,
        };
      }
    }
  } catch { }
  return null;
}

// GET /api/fetch-news?provider=newsdata|googlenews|pti|govt&q=...
//
// Four providers shipped:
//   newsdata   - NewsData.io REST API. Requires NEWSDATA_API_KEY.
//   googlenews - Google News RSS endpoint. No key required, no rate limit
//                docs but treated as zero-trust public surface.
//   pti        - PTI editorial wire. Requires PTI_CENTERCODE. PTI's API
//                has no keyword search - we pull a time window and filter
//                title/body for `q` after fetch. Optional `from`/`to`
//                ISO timestamps; default is the last 24h.
//   govt       - Official PIB/RBI/SEBI press-release RSS feeds (see
//                src/lib/govt-feeds.ts). No key required. Each article
//                carries a `sourceTag` (pib|rbi|sebi) that POST can turn
//                into a Tag on import.
//
// All return the same shape: { articles: [{ externalId, title, description,
// imageUrl, sourceUrl, source, language, publishedAt, keywords }] }. POST
// /api/fetch-news (further down this file) imports a result row as a draft.
async function fetchGoogleNewsRssItems(query: string, language: string, size: number) {
  const hl = language.startsWith("te") ? "te" : "en-IN";
  const ceid = language.startsWith("te") ? "IN:te" : "IN:en";
  const effectiveQ = query && query.trim() ? query.trim() : "Andhra Pradesh OR Telangana OR Hyderabad OR Amaravati";
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(effectiveQ)}&hl=${hl}&gl=IN&ceid=${ceid}`;

  let xml = "";
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
        "Accept-Language": "te,en-US;q=0.9,en;q=0.8",
      },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      xml = await res.text();
    } else {
      const fallbackUrl = `https://news.google.com/rss?hl=${hl}&gl=IN&ceid=${ceid}`;
      const fbRes = await fetch(fallbackUrl, {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(4000),
      });
      if (fbRes.ok) xml = await fbRes.text();
    }
  } catch (err: any) {
    console.warn("[fetch-news] Google News fetch warning:", err?.message);
  }

  const items: any[] = [];
  if (xml) {
    const itemRe = /<item>([\s\S]*?)<\/item>/g;
    let m: RegExpExecArray | null;
    while ((m = itemRe.exec(xml)) && items.length < size) {
      const block = m[1];
      const pick = (re: RegExp) => { const x = block.match(re); return x ? x[1].trim() : ""; };
      const decode = (s: string) =>
        s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
          .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ");
      const rawTitle = decode(pick(/<title>([\s\S]*?)<\/title>/));
      const title = cleanHeadline(rawTitle);
      const link = decode(pick(/<link>([\s\S]*?)<\/link>/));
      const pubDate = pick(/<pubDate>([\s\S]*?)<\/pubDate>/);
      const sourceMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/);
      const source = sourceMatch ? decode(sourceMatch[1]) : "";
      const descRaw = pick(/<description>([\s\S]*?)<\/description>/);
      const inlineImgMatch = descRaw.match(/<img[^>]+src=["']([^"']+)["']/i);
      const mediaImgMatch = block.match(/<(?:media:content|enclosure)[^>]+url=["']([^"']+)["']/i);
      const initialImg = mediaImgMatch ? mediaImgMatch[1] : (inlineImgMatch ? inlineImgMatch[1] : null);
      const desc = decode(descRaw).replace(/<[^>]+>/g, " ").trim();
      const cleanDesc = cleanHeadline(desc);
      if (title && link) {
        items.push({
          externalId: link,
          title,
          description: cleanDesc,
          content: null,
          imageUrl: initialImg,
          sourceUrl: link,
          source: source || "Google News",
          language: hl,
          category: "general",
          publishedAt: pubDate,
          keywords: [],
        });
      }
    }
  }
  return items;
}

export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR", "REPORTER"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  const { searchParams } = new URL(req.url);
  const provider = (searchParams.get("provider") || "googlenews").toLowerCase();
  const query = searchParams.get("q") || "Andhra Pradesh OR Telangana OR Hyderabad OR Amaravati OR Visakhapatnam OR Vijayawada OR Tirupati";
  const language = searchParams.get("language") || "te,en";
  const size = Math.min(parseInt(searchParams.get("size") || "10"), 20);

  try {
    if (provider === "googlenews") {
      const items = await fetchGoogleNewsRssItems(query, language, size);
      return screenPatchstackResponse((NextResponse.json({
        total: items.length,
        articles: items,
        provider: "googlenews",
        notice: items.length === 0 ? "No results found for this query. Try broader keywords." : undefined,
      })), req, psProtection);
    }

    if (provider === "govt") {
      const { GOVT_FEEDS, parseGovtRss } = await import("@/lib/govt-feeds");
      const results = await Promise.allSettled(
        GOVT_FEEDS.map(async (f) => {
          const res = await fetch(f.url, {
            headers: { "User-Agent": "Mozilla/5.0" },
            signal: AbortSignal.timeout(8000),
          });
          if (!res.ok) return [];
          return parseGovtRss(await res.text(), f.source).map((it) => ({
            externalId: it.link,
            title: it.title,
            description: it.description,
            content: it.description,
            imageUrl: null,
            sourceUrl: it.link,
            source: f.source,
            sourceTag: f.tag,
            language: "english",
            category: "business",
            publishedAt: it.pubDate,
            keywords: [],
          }));
        }),
      );
      const articles = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
      articles.sort((a, b) => new Date(b.publishedAt ?? 0).getTime() - new Date(a.publishedAt ?? 0).getTime());
      return screenPatchstackResponse((NextResponse.json({ total: articles.length, articles, provider: "govt" })), req, psProtection);
    }

    if (provider === "pti") {
      if (!PTI_CENTERCODE) return screenPatchstackResponse((NextResponse.json({ error: "PTI_CENTERCODE not configured" }, { status: 503 })), req, psProtection);

      // Time window. Default = last 24h. Caller may override with ISO
      // timestamps via `from` and `to`. PTI expects "yyyy/MM/dd HH:mm:ss"
      // in IST with no offset; we convert here.
      const toIsoIst = (d: Date) => {
        const ist = new Date(d.getTime() + (5 * 60 + 30) * 60 * 1000);
        const p = (n: number, w = 2) => String(n).padStart(w, "0");
        return `${ist.getUTCFullYear()}/${p(ist.getUTCMonth() + 1)}/${p(ist.getUTCDate())} ${p(ist.getUTCHours())}:${p(ist.getUTCMinutes())}:${p(ist.getUTCSeconds())}`;
      };
      const now = new Date();
      const fromRaw = searchParams.get("from");
      const toRaw = searchParams.get("to");
      const fromDate = fromRaw ? new Date(fromRaw) : new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const toDate = toRaw ? new Date(toRaw) : now;
      const fromTime = toIsoIst(fromDate);
      const endTime = toIsoIst(toDate);

      const url = `https://editorial.pti.in/ptiapi/webservice1.asmx/JsonFile1?centercode=${encodeURIComponent(PTI_CENTERCODE)}&FromTime=${encodeURIComponent(fromTime)}&EndTime=${encodeURIComponent(endTime)}`;
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) return screenPatchstackResponse((NextResponse.json({ error: `PTI ${res.status}` }, { status: 502 })), req, psProtection);

      // PTI sometimes wraps the array in a parent object - handle both.
      const rawText = await res.text();
      let raw: any = [];
      try {
        raw = JSON.parse(rawText);
      } catch {
        return screenPatchstackResponse((NextResponse.json({ error: "PTI returned non-JSON response" }, { status: 502 })), req, psProtection);
      }
      const list: any[] = Array.isArray(raw) ? raw : Array.isArray(raw?.d) ? raw.d : Array.isArray(raw?.results) ? raw.results : [];

      // category param accepts either a top-level PTI category (BUSINESS,
      // SPORTS, NATIONAL, ...) or a finer-grained subcategory token (CRI,
      // LGL, ENT, NRG/ERG/WRG/SRG, ...). We disambiguate against the
      // known-vocabulary sets so the UI can mix both in one dropdown.
      const filterVal = (searchParams.get("category") || "").trim().toUpperCase();
      let wantTopCat = "";
      let wantSubcat = "";
      if (filterVal) {
        if (PTI_SUBCATEGORIES.has(filterVal)) wantSubcat = filterVal;
        else if (PTI_TOP_CATEGORIES.has(filterVal)) wantTopCat = filterVal;
        else wantTopCat = filterVal; // unknown - treat as top-level, lets PTI add new categories without code changes
      }
      // `q` post-filter. Caller sends explicit q to narrow; we honour it
      // as token OR-match against title + description. PTI's API has no
      // server-side q so this happens client-side.
      const rawQ = (searchParams.get("q") || "").trim().toLowerCase();
      const qTokens = rawQ.length
        ? rawQ.split(/\s+or\s+/).map((t) => t.trim()).filter(Boolean)
        : [];

      const items = list
        .map((r: any) => {
          const subcats = String(r.subcategory || "")
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .map((s) => s.toUpperCase());
          const meaningful = subcats.filter((s) => !PTI_NOISE_SUBCATS.has(s));
          if (subcats.length > 0 && meaningful.length === 0) return null;
          const storyHtml = String(r.story || "");
          const text = stripHtml(storyHtml);
          return {
            externalId: String(r.FileName || ""),
            title: String(r.Headline || r.slug || "").trim(),
            description: text.slice(0, 240),
            content: storyHtml,
            imageUrl: null,
            // PTI's `link` is the generic www.ptinews.com root - useless
            // for dedup. Synthesize a unique pseudo-URL from FileName so
            // the Content.sourceUrl unique index does its job.
            sourceUrl: r.FileName ? `https://editorial.pti.in/pti/${encodeURIComponent(r.FileName)}` : "",
            source: "PTI",
            language: "en",
            category: String(r.category || "general").toLowerCase(),
            ptiTopCategory: String(r.category || "").toUpperCase(),
            ptiSubcategories: meaningful,
            publishedAt: parsePtiPublishedAt(r.PublishedAt),
            keywords: [
              ...(r.Priority ? [String(r.Priority)] : []),
              ...meaningful,
            ],
            byline: r.Byline || "",
            edNote: r.EDNote || "",
          };
        })
        .filter((x): x is NonNullable<typeof x> => !!x && !!x.title && !!x.externalId)
        .filter((x) => !wantTopCat || x.ptiTopCategory === wantTopCat)
        .filter((x) => !wantSubcat || x.ptiSubcategories.includes(wantSubcat))
        .filter((x) => {
          if (!qTokens.length) return true;
          const hay = `${x.title} ${x.description}`.toLowerCase();
          return qTokens.some((t) => hay.includes(t));
        })
        .slice(0, size);

      return screenPatchstackResponse((NextResponse.json({ total: items.length, articles: items, provider: "pti" })), req, psProtection);
    }

    // NewsData.io handler with automatic Google News fallback
    let activeNewsKey = NEWSDATA_API_KEY;
    if (!activeNewsKey) {
      try {
        const row = await prisma.siteConfig.findUnique({ where: { key: "news_api_key" } });
        if (row?.value) activeNewsKey = row.value;
      } catch {}
    }

    if (!activeNewsKey) {
      const fallbackItems = await fetchGoogleNewsRssItems(query, language, size);
      return screenPatchstackResponse((NextResponse.json({
        total: fallbackItems.length,
        articles: fallbackItems,
        provider: "googlenews",
        notice: "NEWSDATA_API_KEY not configured. Showing live results from Google News RSS.",
      })), req, psProtection);
    }

    const category = searchParams.get("category") || "";
    const sizeStr = Math.min(size, 10).toString();
    let url = `https://newsdata.io/api/1/latest?apikey=${activeNewsKey}&q=${encodeURIComponent(query)}&language=${language}&size=${sizeStr}`;
    if (category) url += `&category=${category}`;

    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
      const text = await res.text();
      let data: any = {};
      try { data = JSON.parse(text); } catch { }

      if (!res.ok || data.status !== "success" || !Array.isArray(data.results)) {
        console.warn("[fetch-news] NewsData failed or limit reached, falling back to Google News RSS");
        const fallbackItems = await fetchGoogleNewsRssItems(query, language, size);
        return screenPatchstackResponse((NextResponse.json({
          total: fallbackItems.length,
          articles: fallbackItems,
          provider: "googlenews",
          notice: `NewsData notice (${data.message || data.results?.message || res.status}). Showing live results via Google News RSS.`,
        })), req, psProtection);
      }

      const articles = data.results.map((r: any) => ({
        externalId: r.article_id,
        title: cleanHeadline(r.title || ""),
        description: cleanHeadline(r.description || ""),
        content: r.content,
        imageUrl: r.image_url,
        sourceUrl: r.link,
        source: r.source_id,
        language: r.language,
        category: r.category?.[0] || "general",
        publishedAt: r.pubDate,
        keywords: r.keywords || [],
      }));

      return screenPatchstackResponse((NextResponse.json({ total: data.totalResults || articles.length, articles, nextPage: data.nextPage, provider: "newsdata" })), req, psProtection);
    } catch (netErr: any) {
      console.warn("[fetch-news] NewsData network timeout, falling back to Google News RSS");
      const fallbackItems = await fetchGoogleNewsRssItems(query, language, size);
      return screenPatchstackResponse((NextResponse.json({
        total: fallbackItems.length,
        articles: fallbackItems,
        provider: "googlenews",
        notice: "NewsData network timeout. Showing live results via Google News RSS.",
      })), req, psProtection);
    }
  } catch (error: any) {
    const fallbackItems = await fetchGoogleNewsRssItems("Andhra Pradesh OR Telangana OR Telugu", "te", 10).catch(() => []);
    return screenPatchstackResponse((NextResponse.json({
      total: fallbackItems.length,
      articles: fallbackItems,
      provider: "googlenews",
      notice: "Live feed fallback via Google News RSS.",
    })), req, psProtection);
  }
}

// POST /api/fetch-news - import a news article as draft
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session2 = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR", "REPORTER"]);
  if (isAuthError(session2)) return screenPatchstackResponse((session2), req, psProtection);
  try {
    const body = await req.json();
    const {
      title,
      description,
      content: rawContent,
      imageUrl,
      sourceUrl,
      source,
      byline,
      edNote,
      categorySlug,
      sourceTag,
    } = body as {
      title?: string;
      description?: string;
      content?: string | null;
      imageUrl?: string | null;
      sourceUrl?: string | null;
      source?: string | null;
      byline?: string | null;
      edNote?: string | null;
      categorySlug?: string;
      sourceTag?: "pib" | "rbi" | "sebi";
    };

    if (!title) return screenPatchstackResponse((NextResponse.json({ error: "Title required" }, { status: 400 })), req, psProtection);

    const tenantId: string | null = (session2.user as any)?.tenantId ?? null;
    const tenantWhere = tenantId ? { tenantId } : { tenantId: null };
    const cleanTitle = cleanHeadline(title);

    // Find category or use default within tenant
    let categoryId = "";
    if (categorySlug) {
      const cat = await prisma.category.findFirst({
        where: { slug: categorySlug, ...tenantWhere },
        select: { id: true },
      });
      categoryId = cat?.id || "";
    }
    if (!categoryId) {
      const defaultCat = await prisma.category.findFirst({
        where: { ...tenantWhere },
        orderBy: { sortOrder: "asc" },
        select: { id: true },
      });
      categoryId = defaultCat?.id || "";
    }

    // Dedup - skip if this source URL is already in Content for this tenant
    if (sourceUrl) {
      const dupe = await prisma.content.findFirst({
        where: { sourceUrl, ...tenantWhere },
        select: { id: true, slug: true },
      });
      if (dupe) return screenPatchstackResponse((NextResponse.json({ error: "Already imported", existing: dupe }, { status: 409 })), req, psProtection);
    }

    const authorId = session2.user.id;

    // When rawContent is missing or short, attempt to extract the full story from sourceUrl
    let effectiveStory = (rawContent && rawContent.trim().length > 50) ? rawContent.trim() : "";
    let extractedImage: string | null = null;
    const isPti = source === "PTI";

    if (!effectiveStory && sourceUrl && sourceUrl.startsWith("http") && !isPti) {
      try {
        const extracted = await extractArticleBody(sourceUrl);
        if (extracted?.text) {
          effectiveStory = extracted.text;
        }
        if (extracted?.image && !imageUrl) {
          extractedImage = extracted.image;
        }
      } catch (exErr) {
        console.warn("[fetch-news] Web extract notice:", exErr);
      }
    }

    // Re-host source image on Azure Blob / R2 (publishers block hotlinking)
    let candidateImage = imageUrl || extractedImage || null;
    let hostedImage: string | null = null;
    if (candidateImage) {
      try {
        const { uploadImageFromUrl } = await import("@/lib/blob");
        hostedImage = await uploadImageFromUrl(candidateImage, tenantId);
      } catch (uploadErr) {
        console.warn("[fetch-news] Image upload warning:", uploadErr);
        hostedImage = null;
      }
    }

    // Default image: use the site logo if no article image is available
    if (!hostedImage) {
      const logoKey = tenantId ? `${tenantId}:logo_url` : "logo_url";
      const siteConfig = await prisma.siteConfig.findFirst({
        where: { ...tenantWhere, key: { in: ["logo_url", logoKey] } },
      }).catch(() => null);
      hostedImage = siteConfig?.value || null;
    }

    // Create slug from clean title - sanitized + timestamp for uniqueness
    const slug = sanitizeSlug(`${buildSlugFromTitle(cleanTitle)}-${Date.now()}`);

    // Build draft body with rich content (without wire source citation link)
    const bylineLine = isPti && byline
      ? `<p><em>PTI · By ${byline}</em></p>\n`
      : "";
    const edNoteLine = isPti && edNote
      ? `<p style="background:#fef3c7;padding:8px;border-left:3px solid #f59e0b;"><strong>Editor's Note:</strong> ${edNote}</p>\n`
      : "";

    const cleanDesc = cleanHeadline(description || "");
    if (!effectiveStory) {
      const descText = cleanDesc.replace(/<[^>]+>/g, " ").trim();
      if (descText.length > 20) {
        effectiveStory = `<p>${descText}</p>\n<p>${cleanTitle} కు సంబంధించిన పూర్తి వివరాలు త్వరలోనే వెల్లడి కానున్నాయి. తాజా అప్‌డేట్‌ల కోసం చూస్తూనే ఉండండి.</p>`;
      } else {
        effectiveStory = `<p>${cleanTitle}</p>\n<p>ఈ వార్తకు సంబంధించిన సమగ్ర వివరాలు సేకరించబడుతున్నాయి.</p>`;
      }
    }

    const bodyContent = `${bylineLine}${edNoteLine}${effectiveStory}`.trim();

    let resolvedSourceTagId: string | null = null;
    if (sourceTag && ["pib", "rbi", "sebi"].includes(sourceTag)) {
      const existingTag = await prisma.tag.findFirst({
        where: { slug: sourceTag, ...tenantWhere },
        select: { id: true },
      });
      if (existingTag) {
        resolvedSourceTagId = existingTag.id;
      } else {
        const createdTag = await prisma.tag.create({
          data: { name: sourceTag.toUpperCase(), slug: sourceTag, tenantId },
          select: { id: true },
        });
        resolvedSourceTagId = createdTag.id;
      }
    }

    const content = await prisma.content.create({
      data: {
        type: "ARTICLE",
        title: cleanTitle,
        slug,
        summary: cleanDesc?.substring(0, 200) || cleanTitle,
        body: bodyContent,
        featuredImage: hostedImage,
        sourceUrl: sourceUrl || null,
        language: isPti ? "ENGLISH" : "TELUGU",
        status: "DRAFT",
        authorId,
        categoryId,
        tenantId,
        ...(resolvedSourceTagId
          ? { tags: { create: [{ tagId: resolvedSourceTagId }] } }
          : {}),
      },
    });

    // Mirror the featured image into SharePoint with the new article's
    // slug + district context. Fire-and-forget.
    if (hostedImage) {
      try {
        const { queueMirror } = await import("@/lib/sharepoint");
        void queueMirror({
          blobUrl: hostedImage,
          contentId: content.id,
          role: "cover",
          mimeType: "image/webp",
          sizeBytes: 0,
        }).catch((e) => console.warn("[fetch-news] sp mirror enqueue failed:", e));
      } catch { }
    }

    return screenPatchstackResponse((NextResponse.json(content, { status: 201 })), req, psProtection);
  } catch (error: any) {
    return screenPatchstackResponse((NextResponse.json({ error: error.message }, { status: 500 })), req, psProtection);
  }
}
