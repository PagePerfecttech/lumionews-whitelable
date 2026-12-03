import test from "node:test";
import assert from "node:assert/strict";

import { timingSafeMatch, timingSafeBearerMatch } from "../src/lib/timing-safe";
import { sniffImageMime, detectImageFormat, sanitizeSvgBuffer } from "../src/lib/image-sniff";
import { safeHref, escapeHtml, sanitizeCss } from "../src/lib/url-safety";
import { sanitizeArticleHtml, sanitizeAdHtml } from "../src/lib/sanitize";
import { isUrlSafeToFetch } from "../src/lib/ssrf-guard";

test("timingSafeMatch and timingSafeBearerMatch enforce constant-time equality", () => {
  assert.equal(timingSafeMatch("super-secret-value", "super-secret-value"), true);
  assert.equal(timingSafeMatch("super-secret-value", "super-secret-other"), false);
  assert.equal(timingSafeMatch("short", "much-longer-secret"), false);
  assert.equal(timingSafeMatch(null, "secret"), false);
  assert.equal(timingSafeMatch("", ""), false);

  assert.equal(timingSafeBearerMatch("Bearer my-cron-token", "my-cron-token"), true);
  assert.equal(timingSafeBearerMatch("  Bearer my-cron-token  ", "my-cron-token"), true);
  assert.equal(timingSafeBearerMatch("Basic my-cron-token", "my-cron-token"), false);
  assert.equal(timingSafeBearerMatch("Bearer wrong-token", "my-cron-token"), false);
  assert.equal(timingSafeBearerMatch("Bearer my-cron-token", ""), false);
});

test("sniffImageMime and detectImageFormat validate magic bytes and reject HTML polyglots", () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  assert.equal(sniffImageMime(jpeg), "image/jpeg");
  assert.deepEqual(detectImageFormat(jpeg), { mime: "image/jpeg", ext: "jpg" });

  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  assert.deepEqual(detectImageFormat(png), { mime: "image/png", ext: "png" });

  const gif = Buffer.from("GIF89a\x01\x00\x01\x00", "ascii");
  assert.deepEqual(detectImageFormat(gif), { mime: "image/gif", ext: "gif" });

  const webp = Buffer.from("RIFF\x24\x00\x00\x00WEBPVP8 ", "ascii");
  assert.deepEqual(detectImageFormat(webp), { mime: "image/webp", ext: "webp" });

  const polyglotHtml = Buffer.from("<html><script>alert(1)</script></html>", "utf8");
  assert.equal(sniffImageMime(polyglotHtml), null);
  assert.equal(detectImageFormat(polyglotHtml), null);
});

test("sanitizeSvgBuffer strips active scripts, handlers, foreignObject, and javascript URIs", () => {
  const maliciousSvg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)">' +
      "<script>fetch('https://evil.example')</script>" +
      '<foreignObject><body onload=alert(2)>x</body></foreignObject>' +
      '<a xlink:href="javascript:alert(3)"><rect width="10" height="10"/></a>' +
      "</svg>",
    "utf8"
  );
  assert.equal(sniffImageMime(maliciousSvg), "image/svg+xml");
  const cleaned = sanitizeSvgBuffer(maliciousSvg).toString("utf8");
  assert.equal(cleaned.includes("<script"), false);
  assert.equal(cleaned.includes("<foreignObject"), false);
  assert.equal(/\bonload\s*=/i.test(cleaned), false);
  assert.equal(/javascript:/i.test(cleaned), false);
});

test("safeHref, escapeHtml, and sanitizeCss block dangerous schemes and breakouts", () => {
  assert.equal(safeHref("https://newslinks.in/news"), "https://newslinks.in/news");
  assert.equal(safeHref("/admin/settings"), "/admin/settings");
  assert.equal(safeHref("#top"), "#top");
  assert.equal(safeHref("mailto:desk@newslinks.in"), "mailto:desk@newslinks.in");
  assert.equal(safeHref("javascript:alert(1)"), undefined);
  assert.equal(safeHref("java\u0000script:alert(1)"), undefined);
  assert.equal(safeHref("data:text/html,<script>alert(1)</script>"), undefined);
  assert.equal(safeHref("vbscript:msgbox(1)"), undefined);
  assert.equal(safeHref("//evil.example/phish"), undefined);

  assert.equal(escapeHtml('<script>"alert"</script>'), "&lt;script&gt;&quot;alert&quot;&lt;/script&gt;");

  const safeCss = sanitizeCss("body{color:red}</style><script>alert(1)</script>@import url(https://evil/x.css);");
  assert.equal(/<\/\s*style/i.test(safeCss), false);
  assert.equal(/@import/i.test(safeCss), false);
});

test("sanitizeArticleHtml and sanitizeAdHtml remove XSS payloads and protocol-relative URLs", () => {
  const dirtyArticle = '<p>Hello</p><img src="https://cdn.example/a.jpg" onerror="alert(1)" /><a href="javascript:alert(2)">bad</a><script>alert(3)</script>';
  const cleanArticle = sanitizeArticleHtml(dirtyArticle);
  assert.equal(cleanArticle.includes("<script"), false);
  assert.equal(cleanArticle.includes("onerror"), false);
  assert.equal(cleanArticle.includes("javascript:"), false);

  const dirtyAd = '<div onclick="alert(1)"><a href="//evil.example/x">ad</a><video poster="javascript:alert(2)"></video></div>';
  const cleanAd = sanitizeAdHtml(dirtyAd);
  assert.equal(cleanAd.includes("onclick"), false);
  assert.equal(cleanAd.includes("//evil.example"), false);
  assert.equal(cleanAd.includes("javascript:"), false);
});

test("isUrlSafeToFetch blocks loopback, link-local metadata, private RFC1918, and non-HTTP schemes", async () => {
  for (const blocked of [
    "http://127.0.0.1:3000/api/health",
    "http://169.254.169.254/latest/meta-data/",
    "http://10.0.0.5/internal",
    "http://localhost/admin",
    "http://[::1]/secret",
    "file:///etc/passwd",
  ]) {
    const res = await isUrlSafeToFetch(blocked);
    assert.equal(res.safe, false, `Expected SSRF guard to block ${blocked}`);
  }
});
