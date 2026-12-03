# Codebase Security Audit Report

**Target:** `rayalaseema-news` Next.js 16 Multi-Tenant SaaS News Platform (`apps/web`)  
**Audit Date:** 2026-12-03  
**Framework & Runtime Inventory:**
- Next.js: `16.5.0` (App Router only, Pages Router absent, **0** `"use server"` Server Actions)
- React / React DOM: `19.1.0`
- Prisma / `@prisma/client`: `6.19.3` (PostgreSQL)
- NextAuth: `5.0.0-beta.32` with `@auth/prisma-adapter` (`2.11.3`)
- Security Telemetry: `@patchstack/connect` (`0.5.86`)
- Node.js / npm: `v24.13.1` / `11.8.0`

---

## Domain Audit Summary

### A. Authentication & Session Lifecycle
- **Findings Identified:**
  1. `superadmin-auth.ts` and `auth.ts` derived fallback signing keys from static strings or public URLs when env secrets were omitted.
  2. `superadmin/auth/route.ts` swallowed DB failures via `.catch(() => 0)` into env-based fallback auth.
  3. `superadmin/profile/route.ts` contained a hardcoded `"ChangeMe123!"` password fallback.
  4. `auth/[...nextauth]/route.ts` and default rate limiters operated fail-open when storage was degraded.
  5. `forgot-password/route.ts` left prior reset tokens active when issuing new ones; `reset-password` and `reporter/register` lacked uniform strength/cost policies.
  6. Master SSO tokens were replayable and lacked strict `tenantSlug` binding and single-use `jti` tracking.
- **Status:** Remediated across all auth modules and tested via unit tests and TypeScript strict verification.

### B. Authorization, RBAC & Multi-Tenant Isolation
- **Findings Identified:**
  1. `app/superadmin/page.tsx` lacked an explicit server-side `isSuperAdminAuthenticated()` redirect guard before rendering shell state.
  2. Suspended tenants (`SUSPENDED` status or expired grace period) were not revoked consistently in active CMS sessions or Reporter Bearer/session tokens.
  3. Multiple endpoints (`articles`, `headline-test`, `press-card`, `video-iq`, `settings`, `backfill-images`, `trending/create-story`, `auto-fetch`, `auto-publish`, `social/share`, `locations`, `menu-builder`) allowed missing or header-supplied tenant identifiers (`x-tenant-slug`, `x-tenant-custom-domain`) instead of strictly enforcing `session.user.tenantId`.
  4. `users/[id]`, `users/[id]/profile`, and `reporters` exposed `passwordHash` projections or allowed unscoped mutations.
  5. Custom domain resolution did not universally require `customDomainVerified: true`.
- **Status:** Remediated. Tenant scope now derives exclusively from verified session/token claims (with SuperAdmin exemptions explicitly gated), `passwordHash` fields are omitted, and `validateActiveSession()` revokes suspended tenant sessions (permitting only explicit subscription billing/invoice recovery).

### C. API Security & Timing Safety
- **Findings Identified:**
  1. Write routes lacked centralized origin/CSRF verification in `middleware.ts`.
  2. Host resolution (`request-origin.ts`) trusted unvalidated `x-forwarded-host` headers.
  3. Cron routes (`channel-sync`, `fetch-precious-metals`, `horoscope`, `publish-scheduled`, `trending-poll`, `trial-dunning`, `video-iq`, `epaper-generate`) and revalidation endpoints accepted `===` non-constant-time secret comparisons, `?secret=` query-string tokens (logged in proxies/access logs), or unauthenticated GET queue counts.
  4. Verbose upstream/DB error strings leaked via `health`, `tts?diag=1`, `epaper/clip`, `grievance`, and `superadmin/tenants` masked secrets.
- **Status:** Remediated with `validateCsrf()` in `middleware.ts`, strict trusted-host validation, `timingSafeMatch`/`timingSafeBearerMatch`, removal of `?secret=`, admin auth gating on `?diag=1`, and error redaction.

### D. Server Actions
- Repository inspection across `apps/web/src` and shared workspace packages confirmed **zero** `"use server"` directives; all state-changing operations flow through Next.js Route Handlers under `apps/web/src/app/api/`.

### E. Database Security
- Prisma ORM parameterized queries are used consistently; no client components import `@rayalaseema/db` directly.
- Tenant isolation and custom-domain verification gaps at the application query layer were remediated without destructive schema modifications.

### F. File Upload & SSRF Security
- **Findings Identified:**
  1. Image uploads trusted client `file.type`/extension without inspecting magic bytes, accepted unsanitized SVG uploads, trusted header-supplied tenant slugs for branding paths, and fell back to uploading raw unprocessed bytes if `sharp` failed.
  2. Serving endpoints (`/uploads/[filename]`, `/api/branding/[...path]`) served uploaded SVGs inline without CSP sandboxing.
  3. External fetch helpers (`crop`, `blob.ts`, `image-process.ts`, `video-sas/finalize`, `rss-parser.ts`, `fetch-news`, `auto-publish`) either skipped DNS/private-IP SSRF checks or used `redirect: "follow"` which permits open-redirect SSRF to link-local metadata (`169.254.169.254`).
- **Status:** Remediated using `detectImageFormat` magic-byte sniffing, `sanitizeSvgBuffer`, fail-closed `processImageBuffer`, SVG sandbox headers, `isUrlSafeToFetch`, and per-hop `safeFetch(..., { redirect: "manual" })`.

### G. Frontend XSS, CSS Injection & Browser Security
- **Findings Identified:**
  1. Several HTML/CSS sinks bypassed `sanitizeArticleHtml`/`sanitizeAdHtml` or lacked CSS breakout sanitization (`rss-import`, `results/[examyear]`, `masthead-ad-slot`, `page/[slug]`, `layout.tsx`).
  2. Unvalidated `href` props (`ad-slots`, `rail-ad`, `mobile-anchor-slot`, `footer`, `article-footer-stack`, `video/[slug]`, `api/redirects`, `api/ads`, `api/saas/ads`) could render `javascript:`/`data:` links.
  3. `page-builder/preview/[id]` accepted `postMessage` from any origin (`'*'`) and interpolated `blockId` directly into `querySelector`.
  4. ePaper `esc()` helpers omitted quote escaping (`"`, `'`).
- **Status:** Remediated using `sanitizeArticleHtml`, `sanitizeAdHtml`, `sanitizeClientPreviewHtml`, `sanitizeCss`, `safeHref`, hex color regex guards, quote escaping, and strict `postMessage` origin + identifier regex checks.

### H. Security Headers & CSP
- **Status:** Added `Content-Security-Policy` to both standard (`securityHeaders`) and editor preview (`previewHeaders`) routes in `apps/web/next.config.js` alongside HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy`.

### I. Secrets & CI/CD Pipeline
- **Critical Finding:** Hardcoded PostgreSQL credentials were committed in `.github/workflows/{deploy,mandi-daily,seo-daily-check}.yml`, and API keys/DB passwords were tracked in `.claude/settings*.json`.
- **`reset-user.yml` Injection Risk:** GitHub Actions `${{ github.event.inputs.* }}` expressions were interpolated directly into a remote bash script rather than passed via `env:`.
- **Status:** Replaced workflow literals with `${{ secrets.PGPASSWORD }}` / `${{ secrets.DATABASE_URL }}`, fixed `reset-user.yml` `env:` forwarding, untracked `.claude/settings*.json`, and flagged all previously committed credentials for **mandatory immediate rotation** prior to live release.
