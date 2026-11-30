# NewsLinks Tenant Platform – Complete Audit Report (Phase 1)

**Date:** 2026-11-30  
**Scope:** Tenant Admin CMS (`/admin`, `/{slug}/admin`), Public News Websites (`/{slug}`, custom domains), API Routes, Prisma Schema, SEO/Sitemaps/RSS, Media/ePaper & BYOK Integrations. *(Super Admin `/superadmin` excluded per scope.)*

---

## Executive Summary

While the Super Admin console, SaaS onboarding, and Razorpay billing verification operate cleanly per tenant, **the core Publisher CMS and Public Portal still contain legacy single-tenant assumptions**. Across schema, middleware, caching, admin pages, public renderers, SEO feeds, and BYOK integrations, we identified **multiple CRITICAL cross-tenant data leaks, broken path-based `/{tenantSlug}` links, missing module gates, and un-wired BYOK credentials**.

---

## Feature & Module Audit Matrix

| Module | UI | API | DB Isolation | Security / Module Gate | Overall Status |
|---|---|---|---|---|---|
| **Tenant Resolution & Routing** | Partial (`/{slug}` links break out to `/`) | Broken (`/api/*` & `.xml` skipped by middleware) | Partial | **Security concern** (spoofable `x-tenant-slug`) | **Broken / Security concern** |
| **Tenant Admin Navigation & Sidebar** | Broken (all links omit `/{slug}` & lose query params) | N/A | N/A | Role menu UI OK; stale paths in `roles.ts` | **Broken** |
| **Tenant Dashboard KPIs** | Functional UI | Broken (`getDashboardStats()` unscoped) | **Leaks all tenants** | Missing `tenantId` scope | **Security concern** |
| **Articles & Content Workflow** | Partial (no autosave, no revision UI, no SEO score) | Partial (`POST` skips `canSetStatus`; `review` unscoped; `language` dropped) | Partial (`Content.slug` globally unique) | **Security concern** (`POST` trusts `body.tenantId`; `/api/content/[id]/*` & `/api/review` lack `tenantId`) | **Partially functional / Security concern** |
| **Reporters, Users & Assignments** | Partial (no editorial assignment UI; broken `/profile-requests` links) | Broken (`/api/reporters` mutates across tenants; `/api/reporter/articles` omits `tenantId`) | `PressCard` & `Desk` lack `tenantId` | **Security concern** (IDOR on `/api/reporters` & KYC doc endpoints) | **Security concern** |
| **Categories & Menus** | Partial (`categories/page.tsx` leaks all; `menu-tree` 404 link) | Broken (`getCachedActiveCategories` global; `menu-builder` global) | **CRITICAL** (`Menu.location` globally `@unique`; `Category.slug` global) | Missing `tenantId` on `/api/categories/[id]` & `menu-builder` | **Broken / Security concern** |
| **Homepage Builder & Layouts** | Partial (wrong category slugs vs tenant seed) | **Broken** (zero `tenantId` on templates/assignments/visual) | **CRITICAL** (`TemplateAssignment`, `CompositeBlock`, `VisualBlock` lack `tenantId`) | **Security concern** (custom `/` hijacks all tenants) | **Broken / Security concern** |
| **Public News Website** | Needs newspaper polish & tenant links | Broken (`/api/config`, `/api/search`, `/api/breaking-news`, `/api/polls` unscoped) | Leaks across `district`, `mandi`, `videos`, `gallery`, `masthead` | Global `SiteConfig` defaults & `DEFAULT_TENANTS.acps` fallback | **Partially functional / Security concern** |
| **Media & Cloudflare R2 BYOK** | Functional UI (`media-library` leaks) | Partial (`upload` uses BYOK; `crop`, `video-sas`, `reporter/upload` ignore BYOK) | `MediaMirror` lacks `tenantId` | Shared SharePoint library leaks media across tenants | **Partially functional / Security concern** |
| **ePaper Studio** | Functional UI (`masters` 404 link) | **Security concern** (missing `tenantId` & `enableEpaper` gate on render/publish/edit) | `EpaperEdition` `@@unique([date, edition])` lacks `tenantId`; asset tables lack `tenantId` | Uses global R2 & global OneSignal | **Partially functional / Security concern** |
| **YouTube Sync & Video IQ** | Broken UI links (`/youtube`, `/trending` 404) | **Security concern** (`youtube/import` omits role/module/`tenantId`) | Video IQ tables lack `tenantId` | Rejects R2 URLs in `video-iq`; global OAuth | **Broken / Security concern** |
| **OneSignal, AI, AdSense & GA4** | Partial (`ads-manager` crash on refresh; global SaaS Ads tab exposed) | Broken (`push-service` & `ai/client` ignore tenant BYOK) | Global `SiteConfig` collides | **Security concern** (`/api/ads/[id]` IDOR; `/api/saas/ads` editable by tenant admins) | **Broken / Security concern** |
| **SEO, Sitemaps & RSS** | Missing Admin SEO viewer (`/admin/seo` hidden & overlaps sidebar) | Broken (`news-sitemap`, `sitemap-index`, `sitemap-sections`, `rss/*` leak all tenants) | Queries lack `tenantId` & `deletedAt: null` | Static `SITE_URL` (`rayalaseemanews.com`/`lumionews.in`) leaks into canonicals/JSON-LD | **Broken / Security concern** |
| **Engagement (Polls, Comments)** | No public `/polls` page; `/admin/comments` broken without `contentId` | **Security concern** (`/api/polls/[id]`, `/api/comments/[id]`, `/api/app-comments` unscoped) | `AppComment` lacks `tenantId` | Missing `enablePolls` & `enableMobileApi` server gates | **Partially functional / Security concern** |
| **Live TV & Advertise Public Pages** | Missing public pages (`/live-tv`, `/polls`, `/advertise`) | `/ads` redirects to `/admin/ads` | N/A | N/A | **Missing** |

---

## Detailed Findings by Severity & Subsystem

### CRITICAL Findings (Fix Immediately)

1. **Client-Spoofable Tenant Headers on `/api/**` and `.xml`/`.txt` Bypass (`middleware.ts:148-150, 346-351`)**
   - `middleware.ts` short-circuits `/api/*` and excludes `manifest.json`, `*.xml`, `*.txt` from middleware execution.
   - Any external caller can pass forged `x-tenant-slug` or `x-tenant-custom-domain` headers directly to APIs.
   - `apps/web/src/app/api/settings/route.ts:125-190`, `api/upload/route.ts:60-83`, and `api/epaper/upload-edition/route.ts:152-173` build `OR` queries matching header values alongside `session.user.tenantId`, allowing cross-tenant overwrites/uploads.
   - `apps/web/src/app/api/articles/route.ts:149-155` and `apps/web/src/app/api/content/route.ts:352-357` trust client-supplied `body.tenantId`.

2. **Schema Global Unique Collisions & Missing `tenantId` (`packages/db/prisma/schema.prisma`)**
   - Global `@unique` constraints block multi-tenancy on: `Menu.location`, `Category.slug`, `Content.slug`, `Content.sourceUrl`, `EpaperEdition([date, edition])`, `Template.slug`, `VisualPage.slug`, `Redirect.fromPath`.
   - Missing `tenantId` columns on: `TemplateAssignment`, `CompositeBlock`, `VisualBlock`, `Desk`, `Tag`, `TagAlias`, `PressCard`, `EpaperTemplate`, `EpaperMaster`, `EpaperAdAsset`, `EpaperImageAsset`, `EpaperRenderJob`, `PaymentConfig`, `ContentPayment`, `PayoutBatch`, `AppUser`, `AppComment`, `MediaMirror`, `VideoOptimization`, `ChannelVideo`, `CompetitorChannel`, `CompetitorVideo`, `MandiPrice`, `PreciousMetalRate`.
   - `packages/db/src/index.ts:35-72`: `runWithTenant` is only used in `TemplateRenderer`, omits `findUnique`/`update`/`delete`, and leaves all API routes/queries unscoped.

3. **Unscoped Admin Queries & IDOR Mutations**
   - `apps/web/src/lib/admin-queries.ts:5-125`: `getDashboardStats`, `getAllCategories`, `getAllArticles`, `getBreakingNewsList` have zero `tenantId` filters.
   - Cross-tenant IDOR (no `tenantId` check on read/write/delete): `api/review/route.ts`, `api/content/[id]/restore`, `api/content/[id]/pib-approve`, `api/content/[id]/payment`, `api/categories/[id]`, `api/reporters/route.ts` (`POST` actions including password reset), `api/reporters/[id]/kyc-document/[type]`, `api/page-builder/**`, `api/menu-builder/**`, `api/ads/[id]`, `api/polls/[id]`, `api/comments/[id]`, `api/app-comments`, `api/payments/**`, `api/audit-logs`, `api/press-card/**`, `api/admin/profile-requests/**`, `api/desks/**`, `api/redirects/**`, `api/epaper/edition`, `api/epaper/publish`, `api/epaper/render-v2`, `api/saas/ads` (writable by tenant admins).

4. **Shared `unstable_cache` & Broken Tenant Revalidation**
   - `apps/web/src/lib/cache-utils.ts:97-135`: `getCachedActiveCategories()` and `getCachedSiteConfig()` share global keys `['categories', 'active']` and `['config', 'site']` across all tenants.
   - `apps/web/src/app/api/config/route.ts:57-68`, `api/tickers/route.ts:9-30`, `api/breaking-news/route.ts`, `api/ads/[id]/route.ts`, `api/menu/[location]/route.ts`, `api/search/route.ts` return `public, s-maxage=...` without `Vary: Host, x-tenant-slug`.
   - `apps/web/src/lib/revalidate-web.ts`, `api/revalidate-content/route.ts`, `api/revalidate-menu/route.ts`, `api/settings/route.ts` fail to invalidate `/{tenantSlug}/...` path routes and per-tenant cache tags.

5. **Public Site Link Breakout & Cross-Tenant Content Leaks**
   - Path-based tenants (`newslinks.in/{slug}`) emit root-relative `<Link href="/...">` across `header.tsx`, `footer.tsx`, `article-href.ts`, `category-href.ts`, `above-fold.tsx`, etc., breaking readers out to the SaaS landing `/` or wrong tenant context.
   - `tenant-resolver.ts` `RESERVED_PATHS` lacks category/district slugs (`/politics`, `/kurnool`, `/ads`, etc.), causing bare category visits on `newslinks.in` to rewrite to `/` with fake `tenantSlug`.
   - Public renderers query across all tenants without `tenantId` filter: `DistrictView`, `ConstituencyView`, `MandalPage`, `hub-pagination.ts`, `breaking-news/**`, `gallery/**`, `videos/**` (`video-queries.ts`), `epaper/page.tsx` fallback & `epaper/corrections`, `latest-news-list`, `cinema`, `cricket`, `tag/[slug]`, `author/[slug]`, `masthead`, `api/search`, `api/epaper/search`.
   - `TemplateRenderer.resolveTemplate()` resolves custom `TemplateAssignment` for `/` globally, allowing one custom template assignment to hijack all tenants' homepages.

6. **SEO / Sitemaps / RSS Cross-Tenant Leaks & Wrong Canonicals**
   - `sitemap-index.xml`, `sitemap-sections.xml`, `news-sitemap.xml`, `story-sitemap.xml`, `video-sitemap.xml`, `rss/*.xml`, `robots.ts`, `llms.txt`, `manifest.json` lack `*.newslinks.in` resolution in `request-tenant.ts`, omit `tenantId` / `deletedAt: null`, use shared ISR `revalidate`, and emit hardcoded `rayalaseemanews.com` / `lumionews.in` / `localhost:3000` URLs & publisher names.

---

### HIGH & MEDIUM Findings

- **Broken Admin Sidebar & Internal CMS Links**: `sidebar.tsx` and dashboard cards hardcode `/admin/...` (causing 307 redirects on `newslinks.in/{slug}/admin` that strip query strings like `?status=DRAFT` and `?type=BREAKING_NEWS`), while `/youtube/*`, `/trending`, `/profile-requests`, `/settings`, `/epaper-templates/masters/*`, `/menu-builder/*` omit `/admin` and 404.
- **Role / Workflow Holes**: `POST /api/content` lacks `canSetStatus()` check and ignores `language`; `POST /api/reporter/articles` omits `tenantId`; `/api/admin/subscription/verify` trusts `body.planId` without validating against paid `pendingMatch` amount.
- **BYOK Integration Gaps**:
  - `lib/push-service.ts` ignores `Tenant.onesignalAppId` & `onesignalApiKey`.
  - `lib/ai/client.ts` prioritizes env vars over tenant BYOK keys, ignores `session.user.tenantId`, and ignores `aiProvider` (`openai` vs `gemini`).
  - `db-queries.ts:229` sets `google_adsense_client` while `layout.tsx` & ad components read `google_adsense_id` + `adsense_enabled === "true"`.
  - R2 BYOK (`tenantOverrides`) is missing from `/api/upload/crop`, `/api/upload/video-sas`, `/api/upload/register`, `/api/reporter/upload`, and `/api/epaper/*`.
  - `image-process.ts` & `article-view.tsx` & `about/page.tsx` & `epaper/page.tsx` contain hardcoded Rayalaseema/"News Portal" strings.
- **Missing CMS & Public Features**: Analytics page, Editorial Assignments page, Tenant Push Composer, Admin Comments listing without `contentId`, Article Autosave & Revision History UI, SEO Score/Structured Data Inspector, Live TV public page, Polls public page, Advertise With Us page.

---

## Execution Order

1. **Sprint A (Security, Schema & Core Isolation)**: Schema `tenantId` & composite unique updates -> strip spoofable headers in `middleware.ts` -> lock down `auth.ts`, `admin-queries.ts`, `db-queries.ts`, and all cross-tenant APIs -> `verify` planId match check.
2. **Sprint B (Cache Sync & Tenant Prefixing)**: Tenant-keyed `cache-utils.ts` + `Vary: Host, x-tenant-slug` -> path & tag revalidation per tenant -> `tenantHref()` across Admin & Public navigation.
3. **Sprint C (Tenant Admin Redesign & Workflows)**: Phase 2 grouped Sidebar with module & role gating -> Real DB Dashboard KPIs -> Analytics, Assignments, Push Notifications, SEO Inspector, Comments fix, Article Autosave, Revisions UI & SEO check.
4. **Sprint D (Public Website & Homepage Builder)**: Newspaper-grade responsive UI + 5 layout styles aligned with seeded categories -> isolate all hub/article/video/gallery/epaper/search routes -> add `/live-tv`, `/polls`, `/advertise` -> isolate Page Builder completely.
5. **Sprint E (SEO, Media, ePaper & BYOK Integrations)**: Tenant-isolated sitemaps/RSS/robots/OG/JSON-LD -> wire R2, OneSignal, Gemini/OpenAI AI, AdSense & GA4 BYOK consistently.
6. **Sprint F (QA, Cross-Tenant & E2E Tests, Deploy & Live Verification)**.
