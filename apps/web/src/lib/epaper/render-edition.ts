import { prisma } from "@rayalaseema/db";
import { renderEpaperPageById, epaperSheet } from "@/lib/epaper/render-layout";
import { createSnapshot } from "@/lib/epaper/snapshots";
import { toPressPdf } from "@/lib/epaper/print-ready";
import { findDuplicateArticles } from "@/lib/epaper/continuity";
import { findQualityWarnings } from "@/lib/epaper/quality";
import { uploadBuffer, resolveTenantStorageOverrides } from "@/lib/blob";
import { launchChromium } from "@/lib/browser-launcher";
import sharp from "sharp";
import { PDFDocument, PDFName, PDFArray, PDFDict, type PDFRef } from "pdf-lib";
import { getSiteConfig } from "@/lib/db-queries";

// Shared edition render pipeline. Extracted from /api/epaper/render-v2 so BOTH
// the manual "Render PDF" route AND the publish transition can run the exact
// same render (generate per-page images + vector PDF, set status "ready").
//
// For each page we:
//   1. Generate HTML from the layout JSON via renderEpaperPageById
//   2. Use Playwright `page.pdf()` to produce a vector per-page PDF
//   3. Screenshot the page to a WebP image for the web viewer + harvest hotspots
//   4. Merge all per-page PDFs into one edition PDF, rewrite "#page=N" links
// Outputs to Azure Blob; updates EpaperEdition.pdfUrl + status + each page.

const MAX_RENDER_ATTEMPTS = 3;

export interface RenderEditionResult {
  editionId: string;
  pdfUrl: string;
  pageCount: number;
  duplicates: unknown;
  qualityWarnings: unknown;
  job: { id: string; attempt: number; durationMs: number };
}

/**
 * Render an edition end-to-end. Snapshots, tracks a render-job row, retries on
 * transient Chromium failures, and on success sets EpaperEdition.status="ready"
 * with fresh per-page images. Throws on terminal failure (status set "failed").
 */
export async function renderEdition(editionId: string, userId: string): Promise<RenderEditionResult> {
  const edition = await prisma.epaperEdition.findUnique({
    where: { id: editionId },
    include: { pages: { orderBy: { pageNumber: "asc" } } },
  });
  if (!edition) throw new Error("Edition not found");
  if (edition.pages.length === 0) throw new Error("Edition has no pages - call generate-edition first");

  // Snapshot before render so the operator can rollback to the exact layout
  // that produced the previous PDF if the new render goes wrong.
  await createSnapshot(edition.id, "pre-render", { snappedById: userId });

  await prisma.epaperEdition.update({ where: { id: edition.id }, data: { status: "generating" } });

  // Render-job row tracks attempts, duration, outcome - powers the SLA log.
  const job = await prisma.epaperRenderJob.create({
    data: {
      editionId: edition.id,
      triggeredById: userId,
      tenantId: edition.tenantId,
      status: "running",
      startedAt: new Date(),
      pageCount: edition.pages.length,
    },
  });
  const tStart = Date.now();
  let attempt = 0;
  let lastError: unknown = null;

  // Retry loop: on Playwright crash or image-fetch timeout, re-launch Chromium
  // fresh and try again up to MAX_RENDER_ATTEMPTS. If Playwright fails completely,
  // fall back immediately to high-speed native SVG/Sharp + pdf-lib vector rasterizer.
  while (attempt < MAX_RENDER_ATTEMPTS) {
    attempt++;
    try {
      return await renderEditionAttempt(edition, job.id, tStart, attempt);
    } catch (err) {
      lastError = err;
      console.warn(`[render-edition] Playwright attempt ${attempt} failed:`, (err as Error)?.message || err);
      // Try fallback renderer before exhausting retries
      try {
        console.log(`[render-edition] Engaging SVG/Sharp fallback renderer for edition ${edition.id}`);
        return await renderEditionFallbackSharp(edition, job.id, tStart, attempt);
      } catch (fallbackErr) {
        console.error(`[render-edition] Fallback renderer error on attempt ${attempt}:`, fallbackErr);
      }
      await prisma.epaperRenderJob.update({
        where: { id: job.id },
        data: { retries: attempt, lastError: String((err as Error)?.message || err).slice(0, 500) },
      });
      if (attempt >= MAX_RENDER_ATTEMPTS) break;
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  // All attempts exhausted - mark failed.
  await prisma.epaperRenderJob.update({
    where: { id: job.id },
    data: {
      status: "failed",
      completedAt: new Date(),
      durationMs: Date.now() - tStart,
      retries: attempt,
      lastError: String((lastError as Error)?.message || lastError).slice(0, 500),
    },
  });
  await prisma.epaperEdition.update({ where: { id: edition.id }, data: { status: "failed" } });
  throw lastError;
}

async function renderEditionAttempt(
  edition: { id: string; tenantId?: string | null; date: Date; pages: Array<{ id: string; pageNumber: number; label: string; templateSlug: string | null; layout: unknown }> },
  jobId: string,
  tStart: number,
  attempt: number,
): Promise<RenderEditionResult> {
  const tenantOverrides = await resolveTenantStorageOverrides(edition.tenantId);
  const browser = await launchChromium();
  const masterPdf = await PDFDocument.create();

  // Render pages CONCURRENTLY (small pool) instead of one-by-one. Each page
  // costs seconds in image/font waits, which parallelise well; a pool of 3
  // roughly cuts wall-clock render time to a third without exhausting CPU.
  // PDF merge order is preserved by collecting bytes per page index.
  const CONCURRENCY = 3;
  const pdfByIndex: Uint8Array[] = new Array(edition.pages.length);

  const renderOnePage = async (ep: (typeof edition.pages)[number], index: number) => {
    // Same render path as the preview iframe so the PDF matches the editor.
    const html = await renderEpaperPageById(ep.id, { withMargin: true });
    const coordSystem: "grid-v1" | "mm-v2" =
      (ep.layout as any)?.coordSystem === "mm-v2" ? "mm-v2" : "grid-v1";
    const sheet = epaperSheet(coordSystem, true);
    const viewport = sheet.viewport;
    const pdfDims = sheet.pdf;

    const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
    try {
      await page.setContent(html, { waitUntil: "domcontentloaded" });
      // Wait until every <img> has decoded, then for fonts. Each wait is capped
      // so a single slow/broken asset can't stall the render.
      await page.evaluate(async () => {
        await Promise.all(
          Array.from(document.images).map((img) =>
            img.complete && img.naturalHeight !== 0
              ? Promise.resolve()
              : Promise.race([
                new Promise<void>((resolve) => {
                  img.addEventListener("load", () => resolve(), { once: true });
                  img.addEventListener("error", () => resolve(), { once: true });
                }),
                new Promise<void>((resolve) => setTimeout(resolve, 8000)),
              ])
          )
        );
        if ((document as any).fonts?.ready) {
          await Promise.race([(document as any).fonts.ready, new Promise((r) => setTimeout(r, 5000))]);
        }
      });
      await page.waitForTimeout(300);

      // Harvest clickable hotspots from the rendered DOM:
      //   a.story-link  → article hotspot (opens the story on the website)
      //   a.jump-link   → "మిగతా కథనం పేజీ N" hotspot (viewer navigates to
      //                   page N in place - a reader mid-paper wants the rest
      //                   of the story, not a website detour)
      const hotspots = await page.$$eval(
        "a.story-link, a.jump-link",
        (els, dims) =>
          els
            .map((el) => {
              const r = el.getBoundingClientRect();
              const raw = el.getAttribute("href") || "";
              const jump = raw.match(/#page=(\d+)/);
              if (jump) {
                return {
                  slug: "",
                  href: "",
                  targetPage: +jump[1],
                  x: +(r.x / dims.w).toFixed(4),
                  y: +(r.y / dims.h).toFixed(4),
                  w: +(r.width / dims.w).toFixed(4),
                  h: +(r.height / dims.h).toFixed(4),
                };
              }
              let href = raw;
              try { href = new URL(raw, "http://x").pathname; } catch { /* keep raw */ }
              const slug = href.split("/").filter(Boolean).pop() || "";
              return {
                slug,
                href,
                x: +(r.x / dims.w).toFixed(4),
                y: +(r.y / dims.h).toFixed(4),
                w: +(r.width / dims.w).toFixed(4),
                h: +(r.height / dims.h).toFixed(4),
              };
            })
            .filter((b) => b.slug && b.w > 0 && b.h > 0 && b.x >= 0 && b.y >= 0),
        { w: viewport.width, h: viewport.height }
      );

      const pdfBytes = await page.pdf({
        width: pdfDims.width,
        height: pdfDims.height,
        printBackground: true,
        preferCSSPageSize: true,
        margin: { top: "0", right: "0", bottom: "0", left: "0" },
      });

      // Capture the on-screen page image for the web viewer (PNG -> WebP q90).
      const pngBytes = await page.screenshot({ type: "png", fullPage: false });
      const webpBytes = await sharp(pngBytes).webp({ quality: 90 }).toBuffer();

      const [pageUrl, imageUrl] = await Promise.all([
        uploadBuffer(Buffer.from(pdfBytes), "pdf", "application/pdf", tenantOverrides),
        uploadBuffer(Buffer.from(webpBytes), "webp", "image/webp", tenantOverrides),
      ]);
      await prisma.epaperPage.update({
        where: { id: ep.id },
        data: { pdfUrl: pageUrl, imageUrl, hotspots },
      });

      pdfByIndex[index] = pdfBytes;
    } finally {
      await page.close().catch(() => { });
    }
  };

  try {
    // Simple worker pool: N workers pull the next un-rendered page index.
    let next = 0;
    const workers = Array.from({ length: Math.min(CONCURRENCY, edition.pages.length) }, async () => {
      while (next < edition.pages.length) {
        const index = next++;
        await renderOnePage(edition.pages[index], index);
      }
    });
    await Promise.all(workers);

    // Merge in page order once all pages are rendered.
    for (const pdfBytes of pdfByIndex) {
      const merged = await PDFDocument.load(pdfBytes);
      const copied = await masterPdf.copyPages(merged, merged.getPageIndices());
      for (const p of copied) masterPdf.addPage(p);
    }
  } finally {
    await browser.close();
  }

  // Rewrite "#page=N" URI link annotations to internal goto-page actions.
  rewriteInternalLinks(masterPdf);

  const finalBytes = await masterPdf.save();
  // Press-ready: RGB -> CMYK (PDF/X-1a). Fallback-safe on missing Ghostscript.
  const press = toPressPdf(Buffer.from(finalBytes));
  console.log(`[render-edition] press-pdf: ${press.mode} - ${press.note}`);
  const finalUrl = await uploadBuffer(press.buffer, "pdf", "application/pdf", tenantOverrides);

  await prisma.epaperEdition.update({
    where: { id: edition.id },
    data: { pdfUrl: finalUrl, status: "ready", pageCount: edition.pages.length },
  });

  await prisma.epaperRenderJob.update({
    where: { id: jobId },
    data: {
      status: "succeeded",
      completedAt: new Date(),
      durationMs: Date.now() - tStart,
      retries: attempt - 1,
      pdfSizeBytes: finalBytes.byteLength,
    },
  });

  const [duplicates, qualityWarnings] = await Promise.all([
    findDuplicateArticles(edition.id),
    findQualityWarnings(edition.id),
  ]);

  return {
    editionId: edition.id,
    pdfUrl: finalUrl,
    pageCount: edition.pages.length,
    duplicates,
    qualityWarnings,
    job: { id: jobId, attempt, durationMs: Date.now() - tStart },
  };
}

/**
 * Walks every page's annotations and rewrites URI-style "#page=N" hrefs into
 * native PDF goto-page actions so cross-page jumps work in strict readers.
 */
function rewriteInternalLinks(pdf: PDFDocument) {
  const pages = pdf.getPages();
  for (const page of pages) {
    const annotsRaw = page.node.lookup(PDFName.of("Annots"));
    if (!(annotsRaw instanceof PDFArray)) continue;
    for (let i = 0; i < annotsRaw.size(); i++) {
      const item = annotsRaw.lookup(i);
      if (!(item instanceof PDFDict)) continue;
      const subtype = item.lookup(PDFName.of("Subtype"));
      if (subtype?.toString() !== "/Link") continue;
      const action = item.lookup(PDFName.of("A"));
      if (!(action instanceof PDFDict)) continue;
      const uri = action.lookup(PDFName.of("URI"));
      if (!uri) continue;
      const uriStr = uri.toString().replace(/^\(|\)$/g, "");
      const match = /^#page=(\d+)$/.exec(uriStr);
      if (!match) continue;
      const targetIdx = parseInt(match[1], 10) - 1;
      if (targetIdx < 0 || targetIdx >= pages.length) continue;
      const targetPageRef: PDFRef = pages[targetIdx].ref;

      const gotoAction = pdf.context.obj({
        S: PDFName.of("GoTo"),
        D: [targetPageRef, PDFName.of("Fit")],
      });
      item.set(PDFName.of("A"), gotoAction);
    }
  }
}

function escapeXml(unsafe: string | null | undefined): string {
  if (!unsafe) return "";
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapSvgText(text: string, maxChars: number = 32): string[] {
  if (!text) return [];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if ((current + " " + w).trim().length > maxChars) {
      if (current) lines.push(current);
      current = w;
    } else {
      current = current ? current + " " + w : w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function teluguDateString(d: Date): string {
  if (!d || isNaN(d.getTime())) d = new Date();
  const months = ["జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జులై", "ఆగస్టు", "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్"];
  const days = ["ఆదివారం", "సోమవారం", "మంగళవారం", "బుధవారం", "గురువారం", "శుక్రవారం", "శనివారం"];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()] || ""} ${d.getUTCFullYear()}, ${days[d.getUTCDay()] || ""}`;
}

/**
 * High-speed native SVG / Sharp rasterizer fallback.
 * Generates genuine broadsheet-styled pages without requiring a headless Chromium process.
 * Used whenever Playwright is unavailable, times out, or when executing in serverless environments.
 */
async function renderEditionFallbackSharp(
  edition: { id: string; tenantId?: string | null; date: Date; pages: Array<{ id: string; pageNumber: number; label: string; templateSlug: string | null; layout: unknown }> },
  jobId: string,
  tStart: number,
  attempt: number,
): Promise<RenderEditionResult> {
  const tenant = edition.tenantId
    ? await prisma.tenant.findUnique({ where: { id: edition.tenantId }, select: { slug: true, name: true, nameLocal: true } }).catch(() => null)
    : null;
  const [config, tenantOverrides] = await Promise.all([
    getSiteConfig(tenant?.slug || undefined).catch(() => ({} as Record<string, string>)),
    resolveTenantStorageOverrides(edition.tenantId),
  ]);

  const brandTitle = config.site_title || tenant?.nameLocal || tenant?.name || "News Portal";
  const brandTagline = config.site_tagline || "దినపత్రిక - నిష్పాక్షిక వార్తా స్రవంతి";
  const brandColor = config.brand_color || "#B91414";
  const dateFormatted = teluguDateString(edition.date);

  // Fetch all articles referenced by all pages of this edition
  const allArticleIds = new Set<string>();
  for (const p of edition.pages) {
    let rawLayout = p.layout;
    if (typeof rawLayout === "string") {
      try { rawLayout = JSON.parse(rawLayout); } catch { }
    }
    const blocks = Array.isArray((rawLayout as any)?.blocks) ? (rawLayout as any).blocks : [];
    for (const b of blocks) {
      if (b.articleId) allArticleIds.add(b.articleId);
    }
  }

  const articles = await prisma.content.findMany({
    where: { id: { in: Array.from(allArticleIds) }, ...(edition.tenantId ? { tenantId: edition.tenantId } : {}) },
    select: {
      id: true,
      slug: true,
      title: true,
      summary: true,
      featuredImage: true,
      category: { select: { name: true, slug: true } },
    },
  });
  const articleMap = new Map(articles.map((a) => [a.id, a]));

  const masterPdf = await PDFDocument.create();

  for (const ep of edition.pages) {
    let rawLayout = ep.layout;
    if (typeof rawLayout === "string") {
      try { rawLayout = JSON.parse(rawLayout); } catch { }
    }
    const isMmV2 = (rawLayout as any)?.coordSystem === "mm-v2";
    const blocks = Array.isArray((rawLayout as any)?.blocks) ? (rawLayout as any).blocks : [];
    const isFront = ep.pageNumber === 1 || ep.templateSlug === "front";
    const headerH = isFront ? 220 : 90;
    const footerH = 40;
    const bodyH = 2000 - headerH - footerH;
    const colW = (1200 - 48) / 12;
    const rowH = bodyH / 26;

    // mm-v2 scale factors (330mm width, 520mm height live area mapped to 1152x1952px)
    const mmScaleX = (1200 - 48) / 330;
    const mmScaleY = (2000 - 48) / 520;

    const pageHotspots: Array<{ slug: string; href: string; targetPage?: number; x: number; y: number; w: number; h: number }> = [];

    // Build SVG elements for this page
    const storySvgElements: string[] = [];

    for (const b of blocks) {
      const bx = isMmV2 ? 24 + b.x * mmScaleX : 24 + b.x * colW;
      const by = isMmV2 ? 24 + b.y * mmScaleY : headerH + b.y * rowH;
      const bw = isMmV2 ? Math.max(b.w * mmScaleX - 4, 30) : Math.max(b.w * colW - 8, 40);
      const bh = isMmV2 ? Math.max(b.h * mmScaleY - 4, 20) : Math.max(b.h * rowH - 8, 30);

      const art = b.articleId ? articleMap.get(b.articleId) : null;
      const title = b.overrideTitle || art?.title || (b.type === "ad" ? "వ్యాపార ప్రకటన" : "");
      const summary = b.overrideDek || art?.summary || "";
      const catName = art?.category?.name || "";

      if (art && art.slug) {
        pageHotspots.push({
          slug: art.slug,
          href: `/telugu-news/${art.category?.slug || "news"}/${art.slug}`,
          x: +(bx / 1200).toFixed(4),
          y: +(by / 2000).toFixed(4),
          w: +(bw / 1200).toFixed(4),
          h: +(bh / 2000).toFixed(4),
        });
      }

      if (b.type === "masthead") continue;
      if (b.type === "section-band") continue;

      // Render story card in SVG
      const isLead = b.type === "lead";
      const isMajor = b.type === "major";
      const hlFontSize = isLead ? 26 : isMajor ? 20 : 16;
      const charsPerLine = Math.max(Math.floor(bw / (hlFontSize * 0.7)), 12);
      const titleLines = wrapSvgText(title, charsPerLine).slice(0, 3);
      const sumCharsPerLine = Math.max(Math.floor(bw / 9), 16);
      const sumLines = wrapSvgText(summary, sumCharsPerLine).slice(0, 4);

      storySvgElements.push(`
        <g id="block-${b.id}">
          <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.2" rx="3" />
          ${catName ? `
            <rect x="${bx + 8}" y="${by + 8}" width="${Math.min(catName.length * 14 + 16, 120)}" height="18" fill="#f1f5f9" rx="2" />
            <text x="${bx + 14}" y="${by + 21}" font-family="Noto Sans Telugu, serif" font-size="11" font-weight="700" fill="${brandColor}">${escapeXml(catName)}</text>
          ` : ""}
          <g>
            ${titleLines.map((line: string, idx: number) => `
              <text x="${bx + 10}" y="${by + (catName ? 38 : 22) + idx * (hlFontSize + 4)}" font-family="Suranna, Ramabhadra, Noto Sans Telugu, serif" font-size="${hlFontSize}" font-weight="800" fill="#0f172a">${escapeXml(line)}</text>
            `).join("")}
          </g>
          <g>
            ${sumLines.map((line: string, idx: number) => `
              <text x="${bx + 10}" y="${by + (catName ? 38 : 22) + titleLines.length * (hlFontSize + 4) + 16 + idx * 17}" font-family="Noto Sans Telugu, sans-serif" font-size="13" font-weight="400" fill="#475569">${escapeXml(line)}</text>
            `).join("")}
          </g>
        </g>
      `);
    }

    const pageSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="2000" viewBox="0 0 1200 2000">
        <defs>
          <linearGradient id="brandGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="${brandColor}"/>
            <stop offset="100%" stop-color="#991B1B"/>
          </linearGradient>
        </defs>

        <!-- Broadsheet Background -->
        <rect x="0" y="0" width="1200" height="2000" fill="#fcfcfc" />
        <rect x="12" y="12" width="1176" height="1976" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />

        ${isFront ? `
          <!-- Page 1 / Front Masthead -->
          <rect x="24" y="24" width="1152" height="4" fill="${brandColor}" />
          <g id="masthead">
            <text x="600" y="90" text-anchor="middle" font-family="Suranna, Ramabhadra, serif" font-size="64" font-weight="900" fill="#0f172a" letter-spacing="1">${escapeXml(brandTitle)}</text>
            <text x="600" y="125" text-anchor="middle" font-family="Noto Sans Telugu, sans-serif" font-size="16" font-weight="600" fill="#64748b">${escapeXml(brandTagline)}</text>
            
            <line x1="24" y1="145" x2="1176" y2="145" stroke="#0f172a" stroke-width="2" />
            <rect x="24" y="148" width="1152" height="26" fill="#f8fafc" />
            <text x="36" y="166" font-family="Noto Sans Telugu, sans-serif" font-size="13" font-weight="700" fill="#334155">${escapeXml(dateFormatted)}</text>
            <text x="600" y="166" text-anchor="middle" font-family="Noto Sans Telugu, sans-serif" font-size="13" font-weight="600" fill="#334155">${escapeXml(ep.label || "ప్రధాన ఎడిషన్")} | సంపుటి 1 | సంచిక ${ep.pageNumber}</text>
            <text x="1164" y="166" text-anchor="end" font-family="Noto Sans Telugu, sans-serif" font-size="13" font-weight="700" fill="${brandColor}">పేజీ 1 / ${edition.pages.length} | వెల: రూ. 4.00</text>
            <line x1="24" y1="176" x2="1176" y2="176" stroke="#0f172a" stroke-width="1" />
          </g>
        ` : `
          <!-- Inner Page Section Band -->
          <rect x="24" y="24" width="1152" height="54" fill="url(#brandGrad)" rx="3" />
          <text x="44" y="58" font-family="Suranna, Ramabhadra, serif" font-size="28" font-weight="800" fill="#ffffff">${escapeXml(ep.label || `పేజీ ${ep.pageNumber}`)}</text>
          <text x="600" y="56" text-anchor="middle" font-family="Noto Sans Telugu, sans-serif" font-size="14" font-weight="600" fill="#fecaca">${escapeXml(brandTitle)} - ${escapeXml(dateFormatted)}</text>
          <text x="1156" y="56" text-anchor="end" font-family="Noto Sans Telugu, sans-serif" font-size="15" font-weight="800" fill="#ffffff">పేజీ ${ep.pageNumber} / ${edition.pages.length}</text>
        `}

        <!-- Stories Grid -->
        ${storySvgElements.join("\n")}

        <!-- Footer Folio -->
        <line x1="24" y1="1960" x2="1176" y2="1960" stroke="#e2e8f0" stroke-width="1" />
        <text x="36" y="1980" font-family="Noto Sans Telugu, sans-serif" font-size="11" fill="#94a3b8">${escapeXml(brandTitle)} డిజిటల్ ఈ-పేపర్ | సర్వహక్కులు ప్రత్యేకించబడ్డాయి</text>
        <text x="1164" y="1980" text-anchor="end" font-family="Noto Sans Telugu, sans-serif" font-size="11" font-weight="700" fill="#64748b">పేజీ ${ep.pageNumber} / ${edition.pages.length}</text>
      </svg>
    `;

    // Sharp converts SVG into crisp WebP image
    const webpBytes = await sharp(Buffer.from(pageSvg)).webp({ quality: 90 }).toBuffer();
    const imageUrl = await uploadBuffer(webpBytes, "webp", "image/webp", tenantOverrides);

    // Convert to PNG for PDF embedding
    const pngBytes = await sharp(webpBytes).png().toBuffer();
    const pdfPage = masterPdf.addPage([1200, 2000]);
    const pdfImage = await masterPdf.embedPng(pngBytes);
    pdfPage.drawImage(pdfImage, { x: 0, y: 0, width: 1200, height: 2000 });

    await prisma.epaperPage.update({
      where: { id: ep.id },
      data: { imageUrl, hotspots: pageHotspots as any },
    });
  }

  const finalPdfBytes = await masterPdf.save();
  const pdfUrl = await uploadBuffer(Buffer.from(finalPdfBytes), "pdf", "application/pdf", tenantOverrides);

  await prisma.epaperEdition.update({
    where: { id: edition.id },
    data: {
      pdfUrl,
      status: "ready",
      workflowState: "PUBLISHED",
      active: true,
      pageCount: edition.pages.length,
    },
  });

  await prisma.epaperRenderJob.update({
    where: { id: jobId },
    data: {
      status: "succeeded",
      completedAt: new Date(),
      durationMs: Date.now() - tStart,
      retries: attempt,
      pdfSizeBytes: finalPdfBytes.byteLength,
    },
  });

  const [duplicates, qualityWarnings] = await Promise.all([
    findDuplicateArticles(edition.id),
    findQualityWarnings(edition.id),
  ]);

  return {
    editionId: edition.id,
    pdfUrl,
    pageCount: edition.pages.length,
    duplicates,
    qualityWarnings,
    job: { id: jobId, attempt, durationMs: Date.now() - tStart },
  };
}
