# NewsLinks.in — Security & Tenant Isolation Audit

**Date:** 2026-11-29  
**Scope:** Authentication, Authorization, Multi-Tenant Data Isolation, Secret Management, Billing Webhooks.

---

## 1. Findings & Severity

| ID | Severity | Component / File | Finding | Remediation |
|---|---|---|---|---|
| **SEC-01** | **P0** | `apps/web/src/app/api/saas/ads/route.ts:38-42` | Grants `authorized: true` if `Referer` header includes `"/superadmin"` | Remove `Referer` check; require verified `SUPERADMIN_COOKIE_NAME` token. |
| **SEC-02** | **P0** | `apps/web/src/app/api/superadmin/*` | Operational routes (`tenants`, `billing/*`, `cloudflare`, `onesignal`) do not verify the superadmin cookie inside the handler | Add `requireSuperAdmin(req)` helper at the top of every `/api/superadmin/*` route and `superadmin/page.tsx`. |
| **SEC-03** | **P0** | `apps/web/src/app/api/setup/seed-tenants/route.ts` | Publicly reachable without authentication | Require `requireSuperAdmin(req)` or `CRON_SECRET`. |
| **SEC-04** | **P0** | `apps/web/src/middleware.ts:348`, `news-sitemap.xml`, `sitemap-*.xml`, `rss/*`, `robots.ts` | Middleware matcher skips `.xml`/`.txt`; sitemap & RSS routes query `Content`/`Category` without `tenantId` | Resolve active tenant from `x-tenant-slug` or `host` header in a shared `resolveRequestTenant()` helper and scope all queries + canonical URLs. |
| **SEC-05** | **P0** | `packages/db/prisma/schema.prisma:34,41,46,51`, `api/superadmin/tenants/route.ts:73` | `Tenant` BYOK secrets stored in plaintext; `onesignalApiKey` returned unmasked in `GET /api/superadmin/tenants` | Encrypt BYOK secrets at rest with AES-256-GCM (`encryptSecret`/`decryptSecret`) and mask all secret fields in API responses. |
| **SEC-06** | **P0** | `apps/web/src/app/api/webhooks/razorpay/route.ts` | No idempotency guard on `razorpayPaymentId`; non-transactional `tenant.update` + `invoice.create`; ignores `payment.failed` | Deduplicate by `razorpayPaymentId`, wrap renewal + invoice in `prisma.$transaction`, handle `payment.failed`. |
| **SEC-07** | **P0** | `packages/db/src/index.ts:35-49` | `Category` and `Template` have `tenantId` in `schema.prisma` but are absent from `TENANT_SCOPED_MODELS` | Add `Category` and `Template` to `TENANT_SCOPED_MODELS`. |
| **SEC-08** | **P1** | `apps/web/src/app/invoice/[id]/page.tsx:22-44` | Falls back to synthetic `ACPS News` demo invoice when ID is not found | Return `notFound()` when missing and verify superadmin or owning tenant session. |
| **SEC-09** | **P1** | `apps/web/src/lib/razorpay.ts:30-37` | Returns mock `https://rzp.io/i/test-...` link with `success: true` when `RAZORPAY_KEY_ID` is unset in production | Return explicit `503` configuration error in production when Razorpay credentials are missing. |
