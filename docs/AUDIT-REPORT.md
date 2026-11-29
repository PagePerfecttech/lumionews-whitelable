# NewsLinks.in — Complete Codebase & Feature Audit Report

**Audit Date:** 2026-11-29  
**Stack:** Next.js 16.2.6 (App Router, Turbopack), React 19.1.0, TypeScript, Prisma ORM (v6.19.3) + PostgreSQL, NextAuth v5 beta, Tailwind CSS + Radix/shadcn, Turborepo (`apps/web`, `packages/db`, `packages/config`, `packages/nlp`, `packages/seo-schema`, `packages/ui`, `packages/youtube`).

---

## 1. Feature Audit Matrix

| Feature | UI | API | Database | Security | Status |
|---|---|---|---|---|---|
| **Tenant Management (Fleet)** | `superadmin-dashboard.tsx` | `/api/superadmin/tenants` | `Tenant` (`schema.prisma:13`) | Relies only on middleware; no route-level check; `onesignalApiKey` unmasked | **Security concern** |
| **Package & Module Engine** | `PACKAGES` tab + `Sidebar` | `/api/superadmin/tenants` (`update-plan`) | `Tenant.planId`, `Tenant.features` | Layout + Sidebar + ePaper gated; `api/*` routes lack centralized entitlement guard | **Partially implemented** |
| **Razorpay Billing & Webhooks** | `BILLING` tab + `₹ Pay Link` | `/api/superadmin/billing/*`, `/api/webhooks/razorpay` | `Invoice` (`schema.prisma:70`) | Webhook verifies HMAC, but **no idempotency** (`razorpayPaymentId` not unique) & GST math inconsistent | **Partially implemented** |
| **Public Landing Page** | `landing-page.tsx` | `/api/saas/register` | `Tenant`, `User`, `Invoice` | Live slug check + reserved slugs added; `#pricing` & `#register` work | **Partially implemented** |
| **Dedicated `/pricing` Page** | Missing | N/A | N/A | N/A | **Missing** |
| **SaaS Contact & Demo Form** | `/contact` is tenant E-E-A-T only | No `/api/contact` | No `Lead` model | N/A | **Missing** |
| **Lead & CRM Management** | Missing | Missing | No `Lead` model | N/A | **Missing** |
| **Custom Domains & Cloudflare** | `CLOUDFLARE` tab (hardcodes `SSL Active`) | `/api/superadmin/cloudflare` | `Tenant.customDomain` | Middleware-only auth; UI ignores `customDomainVerified` | **Partially implemented** |
| **BYOK Secrets Vault** | `setup-portal` + `settings` + `Vault` modal | `/api/settings`, `/api/superadmin/tenants` | Plaintext columns on `Tenant` | **Secrets stored plaintext** (not encrypted via AES-256-GCM) | **Security concern** |
| **Push Notifications (OneSignal)** | `ONESIGNAL` tab | `/api/superadmin/onesignal` | `Tenant.onesignalAppId/ApiKey` | `onesignalApiKey` returned unmasked in `GET /api/superadmin/tenants` | **Security concern** |
| **Multi-Tenant Auth & Sessions** | `/[slug]/admin/login` | `lib/auth.ts`, `middleware.ts` | `User.tenantId` | Enforces `tenantSlug` on login & `DashboardLayout`; 160+ `/api/*` routes still need tenant checks | **Partially implemented** |
| **SEO Sitemaps & RSS** | N/A | `/news-sitemap.xml`, `/sitemap-*.xml`, `/rss/*`, `robots.ts` | `Content`, `Category` | **Middleware skips `.xml`/`.txt`**; all sitemaps/RSS leak cross-tenant articles | **Broken / Security concern** |
| **SaaS Network Ads** | `ADS` tab | `/api/saas/ads` | `SiteConfig` | **`Referer: /superadmin` auth bypass** allows unauthenticated writes | **Security concern** |

---

## 2. Prioritized Issue Summary

### P0 — Critical Security & Data-Isolation Issues
1. **Unauthenticated `Referer` bypass** in `apps/web/src/app/api/saas/ads/route.ts:38-42`.
2. **Unauthenticated seed endpoint** in `apps/web/src/app/api/setup/seed-tenants/route.ts`.
3. **Missing route-level Super Admin auth** across all `/api/superadmin/*` handlers (relying solely on `middleware.ts`).
4. **Cross-tenant XML sitemap & RSS leaks**: `middleware.ts:348` excludes `.xml` and `.txt`, and `news-sitemap.xml`, `sitemap-sections.xml`, `sitemap-index.xml`, `story-sitemap.xml`, `video-sitemap.xml`, `rss/*`, and `robots.ts` query all tenants without `tenantId`.
5. **Plaintext BYOK secrets** (`r2SecretAccessKey`, `onesignalApiKey`, `aiApiKey`, `razorpayKeySecret`) on `Tenant` + unmasked `onesignalApiKey` in `GET /api/superadmin/tenants:73`.
6. **Razorpay webhook replay/duplicate risk**: no idempotency check on `razorpayPaymentId` / event ID, non-transactional update, and inconsistent GST calculation.
7. **`Category` and `Template` missing from `TENANT_SCOPED_MODELS`** in `packages/db/src/index.ts:35-49`.

### P1 — Broken Core SaaS Business Functionality
1. **No `Lead` model, SaaS `/contact` enquiry form, `/api/contact`, or Super Admin Leads CRM**.
2. **No dedicated `/pricing` page** on `newslinks.in`.
3. **Hardcoded Super Admin indicators** (`100%` platform health, `SSL Active` ignoring `customDomainVerified`) and missing real DB metrics (ARR, Failed Payments, Storage Usage, Expiring Soon, Leads).
4. **Demo invoice fallback** in `apps/web/src/app/invoice/[id]/page.tsx:22-44` instead of `404` / auth check.
