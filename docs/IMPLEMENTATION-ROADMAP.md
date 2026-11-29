# NewsLinks.in — Implementation Roadmap

## Phase A — P0 Security, Secret Encryption & Webhook Hardening
1. Create `requireSuperAdmin()` guard (`apps/web/src/lib/superadmin-auth.ts`) and enforce it in:
   - `/api/superadmin/tenants`
   - `/api/superadmin/billing/invoices`
   - `/api/superadmin/billing/create-payment-link`
   - `/api/superadmin/cloudflare`
   - `/api/superadmin/onesignal`
   - `/api/saas/ads` (remove `Referer` bypass)
   - `/api/setup/seed-tenants`
2. Encrypt BYOK secrets (`r2SecretAccessKey`, `onesignalApiKey`, `aiApiKey`, `razorpayKeySecret`) at rest using AES-256-GCM (`apps/web/src/lib/crypto/secrets.ts`), and mask `onesignalApiKey` in `GET /api/superadmin/tenants`.
3. Add `Category` and `Template` to `TENANT_SCOPED_MODELS` in `packages/db/src/index.ts`.
4. Harden `Razorpay` billing & webhooks:
   - Unify 18% GST calculation (`calculateGstBreakdown`) across `saas/register`, `superadmin/tenants`, `webhooks/razorpay`, and `invoice/[id]`.
   - Enforce idempotency on `razorpayPaymentId` + `prisma.$transaction` + `payment.failed` handling.
   - Remove fake demo invoice fallback in `invoice/[id]/page.tsx`.

## Phase B — Multi-Tenant SEO, Sitemaps & RSS Isolation
1. Create `resolveRequestTenant()` helper (`apps/web/src/lib/request-tenant.ts`) that resolves `{ tenantId, slug, siteUrl }` from `x-tenant-slug` or `host` (custom domain lookup), even when middleware skips `.xml`/`.txt`.
2. Scope `news-sitemap.xml`, `sitemap-sections.xml`, `sitemap-index.xml`, `api/sitemap-month/[month]`, `story-sitemap.xml`, `video-sitemap.xml`, `rss/all.xml`, `rss/category/[slug].xml`, `rss/district/[slug].xml`, and `robots.ts` strictly by the active tenant.

## Phase C — SaaS Lead CRM, `/pricing`, `/contact`, and Super Admin Analytics
1. Add `Lead` model to `packages/db/prisma/schema.prisma` (`NEW`, `CONTACTED`, `QUALIFIED`, `DEMO_SCHEDULED`, `PROPOSAL_SENT`, `NEGOTIATION`, `CONVERTED`, `REJECTED`, notes, followUpDate, convertedTenantId).
2. Build `POST /api/contact` (Zod validation + rate limiting + DB persistence) and `/api/superadmin/leads` (list, filter, update status/notes, convert to tenant).
3. Build SaaS `/pricing` page and SaaS `/contact` enquiry form (when served on `newslinks.in`).
4. Upgrade `SuperAdminDashboard` with real DB KPIs (ARR, Failed Payments, Expiring Soon, Storage Used, Leads Count), search/filter on Tenants, real `customDomainVerified` SSL badge, and a **Leads & Enquiries** tab + **Tenant Detail Drawer**.

## Phase D — Automated Verification & Build
1. Add unit & security regression tests in `apps/web/__tests__/` for:
   - Entitlements & plan normalization (`saas-license.test.ts`)
   - GST math & webhook signature/idempotency (`billing.test.ts`)
   - BYOK secret encryption/decryption (`secrets.test.ts`)
2. Run `npm --prefix apps/web run build` and test suites locally.
3. Present final audit, test results, and deployment checklist for user approval before any production push/migration.
