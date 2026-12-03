# Security Remediation Log

**Branch:** `security/production-audit-hardening`  
**Backup Location:** Session scratch `backup-before-remediation/` (`package.json`, `apps/web/package.json`, `packages/db/package.json`, `package-lock.json`)

---

## 1. Dependency Upgrades (Stage 4)

1. Upgraded Next.js framework packages in `apps/web/package.json` (`next` and `@next/bundle-analyzer` to `^16.5.0`, resolving 26 advisories including Critical Image Optimization / `use cache` / `next/og` / Windows RCE / middleware bypasses).
2. Upgraded authentication dependencies in `apps/web/package.json`: `next-auth` to `5.0.0-beta.32` and `@auth/prisma-adapter` to `^2.11.3` (resolving Critical homoglyph `@` email normalization bypass and fail-open config checks).
3. Upgraded content, image, XML, validation, and styling packages:
   - All 22 `@tiptap/*` editor packages to `^3.35.1`
   - `sharp` to `^0.35.6`
   - `sanitize-html` to `^2.18.2` and `@types/sanitize-html` to `^2.16.2`
   - `fast-xml-parser` to `^5.12.1`
   - `zod` to `^4.6.7` across `apps/web` and `packages/youtube`
   - `postcss` to `^8.5.34`, `tsx` to `^4.23.15`
4. Moved `shadcn` CLI (`^4.23.1`, zero runtime imports) from `dependencies` to `devDependencies` in `apps/web/package.json`.
5. Refreshed transitive resolution (`npm install` + `npm update cross-spawn tmp ws @babel/core esbuild brace-expansion`).
6. Preserved `prisma@6.19.3` / `@prisma/client@6.19.3` and `exceljs@4.4.0` to prevent breaking major schema/ORM changes or forced downgrades.

---

## 2. Application Code Hardening (Stage 5)

### Group 1 — Authentication, Secrets, SuperAdmin & Master SSO
- **`apps/web/src/lib/superadmin-auth.ts`**: Removed static fallback signing secret (`"lumionews-superadmin-signing-key"`) and `SUPERADMIN_PASSWORD` HMAC derivation; enforced fail-closed `null` in production when `SUPERADMIN_SESSION_SECRET` is unset, and ephemeral CSPRNG secret in development.
- **`apps/web/src/lib/auth.ts`**: Removed deterministic fallback secret derivation (`sha256(DATABASE_URL|SITE_URL)`).
- **`apps/web/src/app/api/superadmin/auth/route.ts`**: Removed `.catch(() => 0)` DB error swallow into env credential fallback.
- **`apps/web/src/app/api/superadmin/profile/route.ts`**: Removed hardcoded `"ChangeMe123!"` fallback and redacted raw `err?.message` from 500 responses.
- **`apps/web/src/app/superadmin/page.tsx`**: Added server-side `isSuperAdminAuthenticated()` verification redirecting unauthenticated requests to `/superadmin/login`.
- **`apps/web/src/lib/saas-license.ts`, `apps/web/src/app/api/superadmin/tenants/[id]/sso/route.ts`, `apps/web/src/app/api/auth/master-sso/route.ts`**: Bound `tenantSlug` and cryptographic `jti` into Master SSO tokens, enforced single-use `jti` consumption, added rate limiting, restricted `tenantId: null` fallbacks, validated `/admin` redirect targets, and removed raw 500 details.

### Group 2 — Middleware, CSRF, Trusted Origin, Rate Limits & Tenant Suspension
- **`apps/web/src/lib/csrf.ts` & `apps/web/src/middleware.ts`**: Added `PLATFORM_TRUSTED_HOSTS`, webhook/cron/sync exemptions, `superadmin-token` cookie support, and enforced `validateCsrf(req)` across `/api/superadmin/*`, `/api/saas/*`, and `/api/*`.
- **`apps/web/src/lib/session-guard.ts`, `apps/web/src/lib/api-utils.ts`, `apps/web/src/app/api/admin/subscription/{route,verify/route}.ts`, `apps/web/src/app/api/admin/invoices/[id]/pdf/route.ts`**: Added live tenant suspension check in `validateActiveSession()` (`computeEffectiveTenantStatus(u.tenant.status, u.tenant.validUntil)`), returning `403` in `resolveSession` unless `allowSuspendedTenant: true` for billing/invoice recovery.
- **`apps/web/src/lib/request-origin.ts`**: Strict hostname validation blocking spoofed `x-forwarded-host` values for reset/callback origin generation.
- **`apps/web/src/app/api/auth/forgot-password/route.ts`**: Invalidated prior unused `PasswordResetToken` rows upon new reset requests.
- **`apps/web/src/lib/rate-limit.ts` & `apps/web/src/app/api/auth/[...nextauth]/route.ts`**: Defaulted sensitive auth limiters to `failMode: "fail-closed"`.

### Group 3 — Tenant Isolation, IDOR Fixes & Auth Revocation (40+ routes)
- Fixed unauthenticated `PUBLISHED` filter & pagination clamps in `apps/web/src/app/api/articles/route.ts`, tenant scoping in `articles/[id]/route.ts` and `articles/[id]/pib-approve/route.ts`.
- Eliminated `passwordHash` projection exposure and added strict tenant checks in `users/[id]/route.ts`, `users/[id]/profile/route.ts`, and `reporters/route.ts`.
- Scoped tenant access across `headline-test/*`, `press-card/*` (plus `validateActiveSession` on PDF export), all 7 `video-iq/[id]/*` action routes, `admin/clean-db-headlines` (+ 405 GET), `backfill-images`, `trending/create-story`, `reporter/categories`, `social/share` (removed platform env leakage to tenants), `locations`, `menu-builder/.../presence`, `auto-fetch`, `auto-fetch-pti`, `auto-publish`, and `lib/news-import.ts`.
- Required auth on `profile`, `rss-import` (`session.user.role` publish gate), and `saas/sync` GET; locked `setup` primary DB checks prior to `?dbUrl=`; required `customDomainVerified: true` on domain resolution (`saas/register`, `saas/domain-resolve`, `request-tenant.ts`); enforced password length/strength + bcrypt cost 12 on `reset-password` and `reporter/register`; added active/role/tenant suspension checks in `lib/reporter-auth.ts` and `reporter/login`; secured `content/make-recent-breaking` with timing-safe Bearer check + 405 GET.
- Hardened `apps/web/src/app/api/settings/route.ts` (key regex + hex color validation, strict `sessionTenantId` binding without spoofable headers) and `apps/web/src/app/api/superadmin/tenants/route.ts` (masked encrypted secrets on PATCH output).

### Group 4 — Upload Pipeline, SSRF, XSS, Error Leakage & Cron Timing Safety
- **Helpers created:** `apps/web/src/lib/timing-safe.ts` (`timingSafeMatch`, `timingSafeBearerMatch`), `apps/web/src/lib/image-sniff.ts` (`sniffImageMime`, `detectImageFormat`, `sanitizeSvgBuffer`), `apps/web/src/lib/url-safety.ts` (`safeHref`, `escapeHtml`, `sanitizeCss`, `sanitizeClientPreviewHtml`).
- **SSRF & Uploads:** Added redirect-validating `safeFetch()` in `apps/web/src/lib/ssrf-guard.ts`; enforced `detectImageFormat` magic-byte verification, SVG script/event/URI stripping, tenant header lock (`isSuper` only), and removed fail-open raw image upload fallbacks across `api/upload/route.ts`, `lib/blob.ts`, `lib/image-process.ts`, `api/epaper/clip/route.ts` (+ fail-closed rate limit). Enforced `safeFetch` / `isUrlSafeToFetch` across `api/upload/crop/route.ts`, `api/upload/video-sas/finalize/route.ts`, `lib/rss-parser.ts`, `api/fetch-news/route.ts`, and `api/auto-publish/route.ts`.
- **File Serving:** Added `X-Content-Type-Options: nosniff` plus `Content-Security-Policy: sandbox; default-src 'none'` and `Content-Disposition: attachment` for SVGs in `api/branding/[...path]/route.ts` and `uploads/[filename]/route.ts`.
- **XSS & Open Redirects:** Updated `lib/sanitize.ts` (`allowProtocolRelative: false`, `poster` scheme check); sanitized dynamic HTML/CSS/href sinks in `rss-import/page.tsx`, `results/[examyear]/page.tsx`, `masthead-ad-slot.tsx`, `ad-slots.tsx`, `rail-ad.tsx`, `mobile-anchor-slot.tsx`, `footer.tsx`, `article-footer-stack.tsx`, `video/[slug]/page.tsx`, `page/[slug]/page.tsx`, `layout.tsx` (strict hex tokens, safe JSON `<` escape, GA ID validation), `epaper/render-layout.ts` & `epaper-template.ts` (quote escaping in `esc()`), `page-builder/preview/[id]/page.tsx` (`ev.origin` + `blockId` validation), `api/ads/route.ts`, `api/saas/ads/route.ts`, and `api/redirects/route.ts`.
- **Diagnostics & Cron Auth:** Gated `api/tts` `?diag=1` behind `requireAuth(["ADMIN"])` and removed upstream detail; scrubbed raw DB/env hints in `api/health`; HTML-escaped `api/grievance` outbound emails; added `secure` flag on `kyc-nudge` cookie; replaced `===` and `?secret=` query parameters with `timingSafeBearerMatch` / `timingSafeMatch` across all 8 cron routes + 2 revalidation routes (`epaper-generate`, `channel-sync`, `fetch-precious-metals`, `horoscope`, `publish-scheduled` GET & POST, `trending-poll`, `trial-dunning`, `video-iq`, `revalidate-content`, `revalidate-menu`).

### Group 5 — Security Headers & CI/CD
- **`apps/web/next.config.js`**: Added production-compatible `Content-Security-Policy` to `securityHeaders` and `previewHeaders` (preserving AdSense, GTM, Clarity, Razorpay, OneSignal, YouTube embeds, Google Fonts, R2/Blob uploads, and Patchstack).
- **`.github/workflows/{deploy,mandi-daily,seo-daily-check,reset-user}.yml`**: Replaced hardcoded database password literals with `${{ secrets.PGPASSWORD }}` / `${{ secrets.DATABASE_URL }}`; moved `reset-user.yml` inputs into step `env:` instead of inline bash interpolation.
- **Git & Continuous Security:** Untracked `.claude/settings.json` and `.claude/settings.local.json` (`git rm --cached`); added `.github/workflows/security-audit.yml` and `.github/dependabot.yml`.
