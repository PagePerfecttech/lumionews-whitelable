// Image post-processing: strip third-party EXIF (GPS, camera body, original
// photographer name), force orientation upright, and stamp our own copyright /
// artist tags. Used by every image that lands on the public site so a leaked
// EXIF GPS location can't reveal a stringer's whereabouts.

import { getTenantConfig } from "@rayalaseema/config";
import { safeFetch } from "./ssrf-guard";
import { detectImageFormat } from "./image-sniff";

function exifMeta() {
  const brand = getTenantConfig().name || "News Portal";
  return {
    Copyright: `© ${brand}`,
    Artist: brand,
    Software: `${brand} CMS`,
  };
}

async function getSharpInstance() {
  try {
    const mod = await import("sharp");
    return (mod.default || mod) as any;
  } catch (err: any) {
    console.warn("[image-process] sharp native module not available in this environment:", err?.message);
    return null;
  }
}

export interface ProcessOpts {
  // Output max width - keeps featured images sane (Azure egress costs).
  maxWidth?: number;
  // Force JPEG output (smaller than PNG for photos). PNG kept only if source
  // had transparency.
  quality?: number;
  // Skip the auto-baseline (normalize + saturation pull + sharpen).
  // Default false. Editor turns it on for intentionally moody shots
  // (candlelight vigils, sunset rallies, monochrome portraits) where
  // stretching the histogram would flatten the mood. Always-true for
  // PNG / alpha-channel sources because normalize on a transparent
  // image can produce halos around the alpha edges.
  skipBaseline?: boolean;
}

/**
 * Editorial baseline ops applied to EVERY uploaded photo so brand
 * consistency doesn't depend on a thousand reporters' phone defaults.
 */
function applyEditorialBaseline(p: any): any {
  return p
    .normalize({ lower: 1, upper: 99 })
    .modulate({ saturation: 0.92 })
    .sharpen({ sigma: 1.2 });
}

export async function processImageBuffer(
  input: Buffer,
  opts: ProcessOpts = {},
): Promise<{ buffer: Buffer; contentType: string; ext: string; origWidth: number; origHeight: number }> {
  const sharp = await getSharpInstance();
  if (!sharp) {
    throw new Error("Image processing backend (sharp) is unavailable");
  }

  const maxWidth = opts.maxWidth ?? 1600;
  const quality = opts.quality ?? 78;

  // .rotate() applies the EXIF orientation tag THEN removes the tag itself,
  // which means we can safely drop the rest of the metadata afterwards
  // without flipping portraits sideways.
  let pipeline = sharp(input).rotate();
  const meta = await pipeline.metadata();

  // Resize if wider than target. height = null preserves aspect ratio.
  if (meta.width && meta.width > maxWidth) {
    pipeline = pipeline.resize({ width: maxWidth, withoutEnlargement: true });
  }

  // An alpha CHANNEL is not the same as transparency. Phone screenshots and
  // AI-generated images routinely ship RGBA with every alpha value at 255 -
  // and the old `hasAlpha` check sent those down the keep-as-PNG branch "to
  // preserve transparency" that did not exist. That is exactly how a 2 MB
  // PNG became a homepage hero on 2026-08-08 and made every cold
  // /_next/image variant re-encode 2 MB on demand. Only genuinely
  // transparent pixels (alpha min < 255) earn PNG now.
  let hasAlpha = !!meta.hasAlpha;
  if (hasAlpha) {
    try {
      const stats = await sharp(input).stats();
      const alphaChannel = stats.channels[stats.channels.length - 1];
      if (alphaChannel && alphaChannel.min === 255) hasAlpha = false;
    } catch {
      // stats failure keeps the conservative PNG path.
    }
  }

  // Editorial baseline runs BEFORE encoding so the histogram-stretch
  // sees the original tonal range. Skipped for alpha sources (halos
  // around the alpha edges) and when the caller opts out (rare moody
  // shots the editor wants preserved).
  if (!opts.skipBaseline && !hasAlpha) {
    pipeline = applyEditorialBaseline(pipeline);
  }

  // Output format selection. Default is WebP for opaque sources -
  // ~30% smaller than mozjpeg at the same perceived quality + browsers
  // are universal on it (96%+ market). PNG-with-alpha stays PNG so
  // transparency isn't flattened. Switched from default JPEG on
  // 2026-06-05 after PSI flagged uploaded banners as oversized PNGs.
  if (hasAlpha) {
    pipeline = pipeline.png({ compressionLevel: 9 });
  } else {
    pipeline = pipeline.webp({ quality, effort: 5 });
  }

  // withExif stamps only the tags we want; everything else (GPS, camera
  // serial, original photographer) is dropped.
  pipeline = pipeline.withExif({
    IFD0: exifMeta(),
  });

  const buffer = await pipeline.toBuffer();
  // Original (pre-resize) dimensions - callers use these to flag low-res
  // images that will look blurry when shown large.
  const origWidth = meta.width ?? 0;
  const origHeight = meta.height ?? 0;
  return hasAlpha
    ? { buffer, contentType: "image/png", ext: "png", origWidth, origHeight }
    : { buffer, contentType: "image/webp", ext: "webp", origWidth, origHeight };
}

// Spec #4 E1 (#220) - multi-aspect image pipeline.
//
// Google News carousels + Top Stories prefer images at 16:9 / 4:3 / 1:1
// aspect ratios ≥ 1200×675 px. NewsArticle JSON-LD ships all three so
// crawlers + AI engines pick whichever fits the surface they render.
//
// Output variants per upload (in addition to the existing original):
//   <id>-16x9.webp / .jpg     - 1200×675 horizontal hero
//   <id>-4x3.webp  / .jpg     - 1200×900 standard news
//   <id>-1x1.webp  / .jpg     - 1200×1200 square (Instagram + Discover card)
//
// Sharp's smart-crop (.resize with position: 'attention') uses saliency
// detection so faces don't get lopped off. AVIF skipped for V1 to keep
// upload time predictable; can be added later via an opts flag.

export interface AspectVariant {
  buffer: Buffer;
  contentType: string;
  ext: string;
  width: number;
  height: number;
  aspect: "16x9" | "4x3" | "1x1";
  format: "webp" | "jpeg";
}

const ASPECTS = [
  { name: "16x9" as const, width: 1200, height: 675 },
  { name: "4x3" as const, width: 1200, height: 900 },
  { name: "1x1" as const, width: 1200, height: 1200 },
];

/**
 * Generate WebP + JPEG variants of the source image at the 3 aspect ratios
 * Google News expects. Each output is EXIF-stripped + RE-branded, just like
 * processImageBuffer's main output.
 */
export async function generateAspectVariants(input: Buffer): Promise<AspectVariant[]> {
  const sharp = await getSharpInstance();
  if (!sharp) return [];
  const out: AspectVariant[] = [];
  for (const a of ASPECTS) {
    // Same editorial baseline as processImageBuffer so 16:9 / 4:3 / 1:1
    // variants stay consistent with the main hero. Saliency-aware crop
    // (position:attention) keeps faces in frame.
    const base = applyEditorialBaseline(
      sharp(input)
        .rotate()
        .resize({ width: a.width, height: a.height, fit: "cover", position: "attention" }),
    ).withExif({ IFD0: exifMeta() });
    const [webp, jpeg] = await Promise.all([
      base.clone().webp({ quality: 75 }).toBuffer(),
      base.clone().jpeg({ quality: 78, mozjpeg: true }).toBuffer(),
    ]);
    out.push({ buffer: webp, contentType: "image/webp", ext: "webp", width: a.width, height: a.height, aspect: a.name, format: "webp" });
    out.push({ buffer: jpeg, contentType: "image/jpeg", ext: "jpg", width: a.width, height: a.height, aspect: a.name, format: "jpeg" });
  }
  return out;
}

/** Variant filename builder: `<contentId>-<aspect>.<ext>` */
export function variantFilename(contentId: string, v: AspectVariant): string {
  return `${contentId}-${v.aspect}.${v.ext}`;
}

// Convenience: download an external URL, then process. Returns raw buffer +
// content-type so the caller can upload via lib/blob.uploadBuffer.
export async function downloadAndProcess(url: string, opts: ProcessOpts = {}) {
  const res = await safeFetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      Accept: "image/*",
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Source returned ${res.status}`);
  const ct = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!ct.startsWith("image/")) throw new Error(`Source returned content-type "${ct}"`);
  const inBuf = Buffer.from(await res.arrayBuffer());
  if (inBuf.length === 0) throw new Error("Empty image body");
  if (inBuf.length > 12 * 1024 * 1024) throw new Error("Source image >12 MB, refusing");
  const sniffed = detectImageFormat(inBuf);
  if (!sniffed || sniffed.mime === "image/svg+xml" || sniffed.mime === "image/x-icon") {
    throw new Error("Unsupported or unrecognized raster image signature");
  }
  return processImageBuffer(inBuf, opts);
}
