# Target Hardened Security Architecture

This document describes the production security architecture of `rayalaseema-news` (`apps/web`) after Stage 4–5 hardening.

---

## 1. Multi-Tenant Trust & Isolation Boundary

- **Tenant Resolution (`apps/web/src/lib/request-tenant.ts`):**
  - Custom domains resolve **only** when `customDomainVerified === true` (plus active/trial/grace billing validation via `computeEffectiveTenantStatus()`).
  - Unauthenticated API consumers never write cross-tenant data; authenticated mutations derive `tenantId` exclusively from verified session or signed Bearer token claims — never from untrusted client headers (`x-tenant-slug` / `x-tenant-custom-domain`) unless the caller is verified SuperAdmin.
- **Tenant Suspension Revocation (`apps/web/src/lib/session-guard.ts`, `api-utils.ts`, `reporter-auth.ts`):**
  - `validateActiveSession()` verifies `user.active`, current `role`, `tenantId`, and live tenant billing status (`computeEffectiveTenantStatus(status, validUntil)`).
  - Suspended tenant users receive HTTP `403` on API calls except explicitly allowlisted recovery routes (`allowSuspendedTenant: true` on `/api/admin/subscription/*` and `/api/admin/invoices/[id]/pdf`).
  - Reporter Bearer tokens and sessions verify `role === "REPORTER"`, `active === true`, and non-suspended tenant status on every request.

---

## 2. Authentication, Session & CSRF Controls

| Control Surface | Mechanism & Configuration |
|---|---|
| **Platform SuperAdmin** | HMAC-signed session cookie requiring `SUPERADMIN_SESSION_SECRET` (`fail-closed` `null` in production if unset; CSPRNG ephemeral fallback in dev); page entrypoints (`/superadmin`) check `isSuperAdminAuthenticated()` server-side and redirect to `/superadmin/login`. |
| **Tenant Admin & Staff** | NextAuth v5 (`5.0.0-beta.32`) with hardened email normalization (`@auth/core`), strict secret requirement in production, and per-request DB session revocation. |
| **Master SSO (`SuperAdmin -> Tenant Admin`)** | HMAC-signed payload bound to `{ userId, tenantId, tenantSlug, jti, exp }`; consumed single-use via `jti` tracking map; protected by strict rate limiting and `/admin`-scoped redirect checks. |
| **CSRF & Origin Protection** | `validateCsrf(req)` wired in `apps/web/src/middleware.ts` across `/api/superadmin/*`, `/api/saas/*`, and `/api/*` state-changing methods, verifying origin against `PLATFORM_TRUSTED_HOSTS` with explicit webhook/cron/signed-sync exemptions. |
| **Host Header Integrity** | `apps/web/src/lib/request-origin.ts` validates `x-forwarded-host` / `host` against safe DNS hostname characters and trusted host rules before minting password-reset or OAuth links. |
| **Password Resets & Hashing** | `forgot-password` invalidates prior unused `PasswordResetToken` rows for the user; `reset-password` and `reporter/register` enforce minimum strength and bcrypt cost `12`. |
| **Rate Limiting** | Security-critical auth and clip routes default to `failMode: "fail-closed"` when backing state is unavailable. |
| **Cron & Revalidation Auth** | Constant-time SHA-256 HMAC/digest comparison (`timingSafeMatch` / `timingSafeBearerMatch`) on `Authorization: Bearer <secret>` or `x-revalidate-secret` headers only (query-string `?secret=` removed). |

---

## 3. Input Validation, Media Upload & SSRF Defense

1. **Upload Verification Pipeline (`api/upload`, `api/epaper/clip`, `lib/image-sniff.ts`, `lib/image-process.ts`, `lib/blob.ts`):**
   - Inspects raw file magic bytes (`detectImageFormat`: JPEG, PNG, WebP, GIF, AVIF, ICO, SVG) before accepting uploads; rejects disguised HTML/script polyglots with `400`.
   - Raster images are stripped of EXIF metadata (GPS/camera info) and re-encoded via `sharp` (`0.35.6`); if processing fails, the request fails closed (`400`) instead of uploading raw unverified bytes.
   - Brand SVGs pass through `sanitizeSvgBuffer()` (stripping `<script>`, `<foreignObject>`, `<iframe>`, `on*` handlers, `javascript:`/`data:` URIs).
2. **Static Upload & Branding Delivery (`api/branding/[...path]`, `uploads/[filename]`):**
   - Served with `X-Content-Type-Options: nosniff`; SVG responses additionally enforce `Content-Security-Policy: sandbox; default-src 'none'` and `Content-Disposition: attachment`.
3. **SSRF Redirect Defense (`apps/web/src/lib/ssrf-guard.ts`):**
   - `isUrlSafeToFetch()` validates scheme (`http`/`https`), rejects loopback/link-local (`169.254.0.0/16`)/RFC1918/IPv6 ULA literal IPs, resolves DNS (`A`+`AAAA`) and validates all resolved addresses.
   - `safeFetch()` performs `redirect: "manual"` and validates **every redirect hop** against `isUrlSafeToFetch()`, preventing open-redirect bounces from public domains into internal metadata/services across RSS imports, article extraction, image mirroring, and cropping.

---

## 4. Browser, XSS & Security Header Posture

- **HTML/URL/CSS Sanitization (`lib/sanitize.ts` & `lib/url-safety.ts`):**
  - `sanitize-html@2.18.2` presets enforce strict allowlists and `allowProtocolRelative: false`.
  - All clickable ad, video, social, developer, and redirect URLs pass `safeHref()` (rejecting `javascript:`, `vbscript:`, `data:`, control chars, and `//` protocol-relative links).
  - Dynamic style injection validates hex tokens (`/^[#][0-9a-fA-F]{3,6}$/`) and strips `</style`, `@import`, and legacy CSS execution vectors via `sanitizeCss()`.
- **HTTP Response Headers (`apps/web/next.config.js`):**
  - HSTS (`max-age=31536000; includeSubDomains; preload` in prod), `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN` (scoped CSP `frame-ancestors` on `/page-builder/preview/*`), `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `Content-Security-Policy` (`object-src 'none'; base-uri 'self'` + allowlisted integrations).
- **WAF / Edge Telemetry (`@patchstack/connect`):**
  - Active route guards (`fetchGuard()` + `screenPatchstackResponse()`) wired into Route Handlers; runtime protection requires linking the claim token in the Patchstack dashboard (`npx @patchstack/connect protect`).
