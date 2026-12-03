/**
 * Client-and-server safe URL, HTML escaping, and CSS sanitization helpers.
 * Intentionally has zero Node.js built-in imports so `"use client"` components
 * can import `safeHref` without bundling server HTML parsers.
 */

const SAFE_SCHEMES = new Set(["http:", "https:", "mailto:", "tel:"]);

/**
 * Validate a clickable link / redirect URL. Allows same-origin relative paths
 * (`/foo`, `#section`, excluding protocol-relative `//`) and explicit `http:`,
 * `https:`, `mailto:`, `tel:` URLs. Returns `undefined` for `javascript:`,
 * `data:`, `vbscript:`, control-character-obfuscated schemes, or malformed input.
 */
export function safeHref(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== "string") return undefined;
  const trimmed = raw.replace(/[\u0000-\u001F\u007F]/g, "").trim();
  if (!trimmed) return undefined;

  if (trimmed.startsWith("#")) return trimmed;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;

  try {
    const parsed = new URL(trimmed);
    if (!SAFE_SCHEMES.has(parsed.protocol.toLowerCase())) {
      return undefined;
    }
    return trimmed;
  } catch {
    return undefined;
  }
}

export function escapeHtml(raw?: string | null): string {
  if (!raw) return "";
  return String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Strip `</style` breakouts and legacy script-in-CSS vectors before
 * injecting admin-authored CSS inside a `<style>` element.
 */
export function sanitizeCss(css?: string | null): string {
  if (!css) return "";
  return String(css)
    .replace(/<\/\s*style/gi, "/* blocked */")
    .replace(/@import\b[^;]*;?/gi, "/* blocked-import */")
    .replace(/expression\s*\(/gi, "/* blocked */(")
    .replace(/javascript\s*:/gi, "blocked:")
    .replace(/vbscript\s*:/gi, "blocked:");
}

const UNSAFE_HTML_TAGS = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "form",
  "input",
  "button",
  "textarea",
  "select",
  "svg",
  "math",
  "base",
  "meta",
  "link",
  "noscript",
]);

/**
 * Browser-safe HTML sanitizer for `"use client"` preview panes (e.g. RSS import preview).
 */
export function sanitizeClientPreviewHtml(html?: string | null): string {
  if (!html) return "";
  if (typeof window === "undefined" || typeof DOMParser === "undefined") {
    return escapeHtml(html);
  }
  const doc = new DOMParser().parseFromString(html, "text/html");
  const walk = (root: ParentNode) => {
    const children = Array.from(root.children);
    for (const el of children) {
      const tag = el.tagName.toLowerCase();
      if (UNSAFE_HTML_TAGS.has(tag)) {
        el.remove();
        continue;
      }
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        if (name.startsWith("on") || name === "srcdoc" || name === "formaction") {
          el.removeAttribute(attr.name);
          continue;
        }
        if (name === "href" || name === "src" || name === "xlink:href" || name === "action") {
          const safe = safeHref(attr.value);
          if (!safe) {
            el.removeAttribute(attr.name);
          } else {
            el.setAttribute(attr.name, safe);
          }
        }
      }
      walk(el);
    }
  };
  walk(doc.body);
  return doc.body.innerHTML;
}
