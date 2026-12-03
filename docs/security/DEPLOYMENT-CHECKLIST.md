# Production Deployment & Secret Rotation Checklist

> [!CAUTION]
> **MANDATORY PRE-DEPLOY ACTION:** Real PostgreSQL credentials and third-party API keys were previously committed in `.github/workflows/{deploy,mandi-daily,seo-daily-check}.yml` and `.claude/settings*.json`. Rotate every exposed credential **before** merging/deploying to production.

---

## 1. Mandatory Secret Rotation (Before Release)

1. **PostgreSQL Production User (`reapp`):**
   - Change the `reapp` password on the production PostgreSQL instance (`20.198.2.80` / `localhost:5432/rayalaseema_express`) immediately.
   - Scrub previously committed `.claude/` history if repository history cleanup (`git filter-repo` / BFG) is planned.
2. **Third-Party API Keys (Previously in `.claude/settings*.json`):**
   - Rotate **GoDaddy** API key/secret, **Prokerala** client secret, **Azure Speech** subscription key (`AZURE_SPEECH_KEY`), and **Google Custom Search** API key (`GOOGLE_CSE_KEY`).
3. **Platform Cryptographic Secrets (Verify Strong Random >=32-byte Values):**
   - Generate fresh CSPRNG values for any unset or shared keys:
     - `NEXTAUTH_SECRET`
     - `SUPERADMIN_SESSION_SECRET` (now **mandatory** in production; no fallback)
     - `CRON_SECRET`
     - `MENU_REVALIDATE_SECRET`
     - `KYC_ENCRYPTION_KEY` (only rotate with coordinated DB field re-encryption if already storing live KYC records)
     - `MOBILE_JWT_SECRET`
     - `SAAS_HUB_SHARED_SECRET` (if Hub sync is enabled)

---

## 2. GitHub Repository Secrets & Variables

Ensure the following **GitHub Actions Secrets** are populated in repository settings prior to triggering `.github/workflows/deploy.yml`, `mandi-daily.yml`, or `seo-daily-check.yml`:

| Secret Name | Purpose |
|---|---|
| `PGPASSWORD` | PostgreSQL backup (`pg_dump`) password in `deploy.yml` |
| `DATABASE_URL` | Full PostgreSQL connection string (`postgresql://reapp:<NEW_PASS>@localhost:5432/rayalaseema_express`) |
| `VM_SSH_KEY` | Deployment SSH private key |
| `NEXTAUTH_SECRET` | NextAuth JWT/session signing secret |
| `SUPERADMIN_SESSION_SECRET` | SuperAdmin HMAC session signing secret |
| `CRON_SECRET` | Bearer secret for `/api/cron/*` endpoints |
| `MENU_REVALIDATE_SECRET` | Header secret (`x-revalidate-secret`) for `/api/revalidate-*` |
| `KYC_ENCRYPTION_KEY` | 32-byte base64 AES-GCM key for KYC PII |
| `AZURE_OPENAI_KEY`, `AZURE_SPEECH_KEY`, `AZURE_STORAGE_CONNECTION_STRING`, `AZURE_IMAGES_KEY` | Azure services |
| `RAZORPAY_WEBHOOK_SECRET`, `RESEND_API_KEY`, `NEWSDATA_API_KEY`, `PTI_CENTERCODE`, `DATA_GOV_IN_KEY`, `SEO_HEALTH_WEBHOOK` | Billing, mail, ingestion & monitoring |

Verify **Workflow Security**:
- Confirm all callers of `/api/revalidate-content` and `/api/revalidate-menu` pass `x-revalidate-secret` header (not `?secret=` URL query string).
- Confirm PM2 / cron callers pass `Authorization: Bearer $CRON_SECRET` on all `/api/cron/*` calls (including `GET /api/cron/publish-scheduled` and `epaper-generate`).

---

## 3. Infrastructure & Runtime Pre-Flight

- [ ] Merge `security/production-audit-hardening` only after team review and explicit approval.
- [ ] Run clean install on target VM (`npm ci --ignore-scripts` or `bun install --frozen-lockfile`) + `prisma generate`.
- [ ] Confirm `apps/web/.env` & `apps/admin/.env` exist with `0600` permissions and updated secrets (`SUPERADMIN_SESSION_SECRET` present).
- [ ] Claim Patchstack project monitor (`npx @patchstack/connect protect` using `https://api.patchstack.com/monitor/claim?site=2b227e6a-6e49-4ce2-83bf-b8cc63d37b41`) and run `npx @patchstack/connect go-live` if live WAF filtering is desired.
- [ ] Confirm Nginx/reverse proxy strips untrusted `x-forwarded-host` or sets canonical `Host` / `X-Forwarded-Proto: https`.

---

## 4. Post-Deploy Verification & Smoke Tests

1. **Public Site & Headers (`https://rayalaseemanews.com` / `https://newslinks.in`):**
   - `GET /` returns `200`, brand CSS tokens load cleanly, Google Fonts & images render, CSP header present without console violations.
   - `GET /api/health` returns `200` without leaking DB stack traces or env variable names.
2. **Auth & Isolation:**
   - Unauthenticated `GET /superadmin` redirects `307/302` to `/superadmin/login`.
   - Unauthenticated `GET /api/cron/publish-scheduled` returns `401`.
   - Test Tenant Admin login, upload an article image (verify EXIF strip + R2 URL), save settings, test Page Builder preview iframe on admin subdomain, test Master SSO single-use login.
3. **Rollback Plan:**
   - Pre-deploy PostgreSQL dump is automatically saved under `/home/azureuser/db-backups/pre-deploy-*.sql.gz`.
   - To roll back application code quickly on VM: `git checkout <previous-main-sha> && bun install && cd apps/web && bun run build && pm2 restart web admin cron`.
