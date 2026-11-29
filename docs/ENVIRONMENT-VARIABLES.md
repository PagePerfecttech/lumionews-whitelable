# NewsLinks.in — Environment Variables Reference

## 1. Core Database & Security (Required)
- `DATABASE_URL` — PostgreSQL connection string (pooled in production).
- `DIRECT_URL` — Direct PostgreSQL connection string for Prisma schema push/migrations.
- `NEXTAUTH_SECRET` / `AUTH_SECRET` — 32+ byte secret for NextAuth JWT sessions.
- `NEXTAUTH_URL` / `SITE_URL` / `NEXT_PUBLIC_SITE_URL` — Canonical platform URL (`https://newslinks.in`).
- `SERVE_LANDING_PAGE` — `"true"` to serve the SaaS landing page on `newslinks.in`.
- `SUPERADMIN_EMAIL` — Master Super Admin email (fallback: `admin@newslinks.in`).
- `SUPERADMIN_PASSWORD` — Master Super Admin password.
- `KYC_ENCRYPTION_KEY` — 32-byte base64 key used for AES-256-GCM encryption (KYC & BYOK secrets).
- `CRON_SECRET` — Bearer secret for `/api/cron/*`.

## 2. Billing, Emails & Custom Domains
- `RAZORPAY_KEY_ID` — Platform Razorpay Key ID.
- `RAZORPAY_KEY_SECRET` — Platform Razorpay Key Secret.
- `RAZORPAY_WEBHOOK_SECRET` — Required for `/api/webhooks/razorpay` HMAC-SHA256 verification.
- `RESEND_API_KEY` — Transactional email API key for onboarding welcome emails.
- `EMAIL_FROM` — Sender address (e.g. `NewsLinks <noreply@newslinks.in>`).
- `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ZONE_ID` — Cloudflare for SaaS custom hostname provisioning.

## 3. Shared Platform Fallbacks (When Tenant BYOK Is Blank)
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`
- `ONESIGNAL_APP_ID`, `ONESIGNAL_REST_API_KEY`
- `GEMINI_API_KEY`, `GEMINI_MODEL`
