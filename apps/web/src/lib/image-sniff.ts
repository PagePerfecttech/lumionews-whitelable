/**
 * Magic-byte image sniffing and strict SVG sanitization helpers.
 * Prevents extension/MIME-type spoofing (e.g., HTML/JS polyglots disguised as GIF/PNG)
 * and strips executable scripts/event-handlers from brand SVG logos.
 */

export type SniffedImageMime =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "image/gif"
  | "image/avif"
  | "image/x-icon"
  | "image/svg+xml";

export const EXT_BY_SNIFFED_MIME: Record<SniffedImageMime, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/x-icon": "ico",
  "image/svg+xml": "svg",
};

export function detectImageFormat(buf: Buffer): { mime: SniffedImageMime; ext: string } | null {
  const mime = sniffImageMime(buf);
  if (!mime) return null;
  return { mime, ext: EXT_BY_SNIFFED_MIME[mime] };
}

export function sniffImageMime(buf: Buffer): SniffedImageMime | null {
  if (!buf || buf.length < 4) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }
  // GIF: GIF87a or GIF89a
  if (buf.length >= 6) {
    const hdr = buf.subarray(0, 6).toString("ascii");
    if (hdr === "GIF87a" || hdr === "GIF89a") return "image/gif";
  }
  // WebP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  // AVIF: ....ftypavif or ....ftypavis
  if (buf.length >= 12 && buf.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buf.subarray(8, 12).toString("ascii");
    if (brand === "avif" || brand === "avis" || brand === "mif1") {
      return "image/avif";
    }
  }
  // ICO: 00 00 01 00
  if (buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00) {
    return "image/x-icon";
  }
  // SVG: XML/SVG header text without binary null bytes
  const head = buf.subarray(0, Math.min(buf.length, 512)).toString("utf8").trimStart().toLowerCase();
  if (
    !buf.includes(0x00) &&
    (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg")))
  ) {
    return "image/svg+xml";
  }

  return null;
}

/**
 * Strips script elements, foreignObject embeds, inline event handlers (`on*`),
 * and javascript:/data: scriptable URIs from SVG markup.
 */
export function sanitizeSvgBuffer(buf: Buffer): Buffer {
  const raw = buf.toString("utf8");
  const cleaned = raw
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<script[^>]*\/\s*>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|xlink:href)\s*=\s*(['"])\s*(?:javascript|vbscript|data):[^'"]*\2/gi, "$1=$2#$2");
  return Buffer.from(cleaned, "utf8");
}
