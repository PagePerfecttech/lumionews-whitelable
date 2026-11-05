# Phase 5: White-Label & Multi-Tenancy Readiness Audit

**Project**: LumiNews / Rayalaseema News CMS  
**Auditor**: Senior Technical Project Manager & Software Architect  
**Date**: November 5, 2026  
**Status**: Completed  

---

## 1. Multi-Tenancy Architecture & Data Separation

### Current Architecture: Single-Tenant per Deployment Instance
[FACT] The platform is architected as a **Single-Tenant per Deployment Instance**:
- Each client/publisher runs an isolated instance of `apps/web` (typically hosted on Vercel, Node.js VPS, or Docker container).
- Each client connects to an isolated PostgreSQL database (`DATABASE_URL`) and an isolated object storage bucket (`AZURE_STORAGE_CONNECTION_STRING` or Cloudflare `R2_BUCKET`).
- There are no `tenantId` or `organizationId` foreign keys across the 82 Prisma schema models (`Post`, `Content`, `Category`, `User`, `EpaperEdition`, etc.).

### Architectural Trade-Off Analysis

```
+--------------------------------------------------------------------------------------------------+
| SINGLE-TENANT DEPLOYMENT (CURRENT)       | SHARED MULTI-TENANT DATABASE (FUTURE OPTION)          |
+--------------------------------------------------------------------------------------------------+
| Pros:                                    | Pros:                                                 |
| - Absolute data isolation (Zero risk     | - Single unified deployment to update all clients     |
|   of Client A seeing Client B's data).   | - Much lower infrastructure cost per small client     |
| - Custom domain / SSL handled per site.  | - Central super-admin dashboard for all publishers    |
| - Can customize features per client.     | - Immediate zero-touch client provisioning (<2 min)   |
|                                          |                                                       |
| Cons:                                    | Cons:                                                 |
| - High maintenance overhead: upgrading   | - High risk: requires row-level security (RLS) to     |
|   100 clients requires 100 deployments.  |   prevent catastrophic cross-tenant data leaks.       |
| - Higher fixed hosting costs for small   | - Massive refactor: all 82 models need `tenantId` and |
|   hyperlocal dailies ($20-$50/mo/site).  |   all queries must include `where: { tenantId }`.     |
+--------------------------------------------------------------------------------------------------+
```

[RECOMMENDATION] **Keep Single-Tenant per Deployment for Enterprise/Dailies; create an automated GitOps/Vercel provisioning CLI.** For regional news publishers in India (who are paranoid about their unreleased scoops or financial data leaking to rival papers), physical database isolation is a major selling point.

---

## 2. Branding & Theme Customization Evaluation

### A. Dynamic Tenant Configuration
- **Location**: `packages/config/src/tenant.ts` & `packages/config/src/defaults.ts`
- **Supported Customization Fields**:
  - `name` & `nameLocal`: English and vernacular publication titles (e.g., "Kurnool Vani", "కర్నూలు వాణి").
  - `shortName`: Initials/abbreviation (e.g., "KV").
  - `tagline` & `taglineLocal`: Subtitle and motto.
  - `domain`, `siteUrl`, `adminUrl`: Apex domain and canonical links.
  - `theme`: `primaryColor`, `accentColor`, `themeColor` (hex values applied dynamically).
  - `assets`: `logoLightUrl`, `logoDarkUrl`, `logoHorizontalRed`, `logoHorizontalWhite`, `faviconUrl`, `ogImageUrl`.
  - `districts`: Dynamic JSON array of districts, Telugu/local names, slugs, and geo-coordinates.
  - `organization`: Legal company name, contact phone, postal address, and social links.

### B. Pre-Built Editorial Layout Templates
[FACT] The platform includes 5 pre-built layout presets defined in `apps/web/src/lib/template-presets.ts` and selectable via `apps/web/src/components/template-selector.tsx`:
1. **Regional Broadsheet (`broadsheet`)**: Traditional dense print-heritage newspaper design (red masthead, district dropdown, gold/silver rates, mandi prices, prominent ePaper hero).
2. **Digital-First / Viral Media (`digital_first`)**: Modern mobile-first portal (full-bleed hero splash, Top 10 numbered trending listicle, vertical reels carousel, clean sans-serif typography).
3. **Broadcast & Live Video TV (`video_hub`)**: 24/7 Live TV stream banner, floating picture-in-picture player, YouTube importer, and breaking alert ribbon.
4. **Editorial & Magazine Longform (`magazine`)**: Distraction-free serif reading typography, columnist spotlight avatars, photo essays, and reader font-size toggles.
5. **Hyperlocal & District Portal (`hyperlocal`)**: Interactive constituency and mandal drilldowns, farmer mandi rates, municipal alerts, and 1-tap WhatsApp sharing.

---

## 3. Residual Hardcoded Strings & Assets Inventory

[FACT] A codebase search revealed **276 occurrences** of the baseline brand ("Rayalaseema" / "rayalaseemanews.com") in `apps/web/src/**/*.tsx`.

### High-Priority Lingering Brand Hardcodings:
| File Path & Line | Hardcoded String | Impact on New Client | Suggested Fix |
| :--- | :--- | :--- | :--- |
| `apps/web/src/app/page.tsx:25` | `https://rayalaseemanews.com` | Canonical SEO tag defaults to Rayalaseema News if `SITE_URL` env is unset. | Use `tenant.siteUrl` |
| `apps/web/src/app/page.tsx:81` | `రాయలసీమ న్యూస్ - Rayalaseema News: తాజా తెలుగు వార్తలు` | Hidden `<h1>` accessibility title hardcoded to Rayalaseema. | Use `${tenant.nameLocal} - ${tenant.name}: ${tenant.taglineLocal}` |
| `apps/web/src/app/layout.tsx:74` | `\| Rayalaseema News` | Meta title template suffix defaults to Rayalaseema News. | Use `title: { template: \`%s \| \${tenant.name}\` }` |
| `apps/web/src/components/footer.tsx` | "Rayalaseema News Portal" | Footer copyright and description hardcoded to Rayalaseema. | Bind to `tenant.organization.publisherName` |
| `packages/config/src/defaults.ts:98` | "Not affiliated with the Visakhapatnam–Tirupati Express train" | Disambiguation schema description specific to Rayalaseema train! | Make configurable per tenant |

---

## 4. Feature Flagging & Modular Packaging

[FACT] Currently, `TenantConfig` **does not have a feature flag dictionary**.  
[FACT] In `apps/web/src/components/sidebar.tsx`, all 25+ navigation items (Mandi Prices, Gold & Silver, ePaper, Polls, YouTube Studio, Desks) are displayed unconditionally to any user holding the `ADMIN` or `EDITOR` role.

### Gap Analysis for Packaging:
If a client buys a low-cost "Digital Portal Starter" package without purchasing the E-Paper module or Agricultural Mandi module:
- The admin user still sees the E-Paper and Mandi tabs.
- The public site still has active API routes at `/api/epaper/*` and `/api/mandi/*`.

### Recommended Feature Flag Contract:
```ts
export interface TenantFeatureFlags {
  enableEpaper: boolean;
  enableLiveTv: boolean;
  enableMandiRates: boolean;
  enablePreciousMetals: boolean;
  enableHoroscope: boolean;
  enablePolls: boolean;
  enableReels: boolean;
  enableYouTubeSync: boolean;
  enableStringerPortal: boolean;
  enablePaywall: boolean;
}
```

---

## 5. Client Onboarding Effort & Deployment Runbook

### Current Onboarding Effort: ~3.5 Hours per Client
1. **Infrastructure Provisioning (45 min)**:
   - Create Neon / AWS PostgreSQL database instance.
   - Create Cloudflare R2 bucket and generate S3 access credentials.
   - Configure DNS records (Apex `@`, `www`, and `epaper` subdomain).
2. **Repository & Build Configuration (30 min)**:
   - Create client branch or fork.
   - Set 25+ environment variables in Vercel project dashboard.
   - Run baseline database migration script (`packages/db/src/baseline-sql.ts`).
3. **Web Setup Wizard Execution (15 min)**:
   - Visit `/setup` or `/admin/setup`.
   - Seed initial Admin credentials, upload brand logos, and pick template preset.
4. **Content & Editorial Taxonomy Configuration (60 min)**:
   - Seed client-specific districts and mandals.
   - Create regional categories (e.g. Crime, Politics, Cinema, Agriculture).
   - Configure ad slots and Google AdSense publisher ID.
5. **Mobile Companion Apps (60 min)**:
   - Update `app.json` bundle identifiers (`com.client.reader`, `com.client.reporter`).
   - Rebuild Expo EAS binaries and submit to Google Play Console.

### Path to 10-Minute Rapid Onboarding:
- Create an automated CLI tool: `bun run tenant:create --name "Kurnool Today" --domain "kurnooltoday.in"`:
  1. Calls Vercel REST API to create project and inject environment variables.
  2. Calls Neon API to create a database branch instantly.
  3. Executes Prisma schema migration and seeds default categories in one command.

---

## 6. Super-Admin, Licensing, and Anti-Piracy Status

| Capability | Status | Risk / Gap |
| :--- | :--- | :--- |
| **Central Reseller / Super-Admin Portal** | **NOT FOUND** | You cannot see a single screen listing all client instances, their health, or their database sizes. |
| **Software License Key System** | **NOT FOUND** | No cryptographic license check or activation mechanism exists in `apps/web`. |
| **Usage Metering & Quotas** | **NOT FOUND** | No tracking of monthly active users, article counts, or storage consumption to enforce tiered billing limits. |
| **Anti-Piracy / Expiration Heartbeat** | **NOT FOUND** | If a client stops paying their monthly SaaS/licensing fee, the owner cannot remotely deactivate their deployment without direct access to the client's Vercel/VPS account. |

---

## 7. White-Label Readiness Scorecard

| Dimension | Score (1-10) | Evaluation Notes |
| :--- | :---: | :--- |
| **Visual Theming & Presets** | 9.0 / 10 | 5 pre-built templates covering print-heritage, viral media, TV broadcast, longform magazine, and hyperlocal portals. |
| **Dynamic Configuration** | 8.5 / 10 | `packages/config/src/tenant.ts` provides clean fallback hierarchy (defaults &rarr; db &rarr; env). |
| **Code Sanitization (Brand Independence)** | 6.5 / 10 | 276 hardcoded "Rayalaseema" strings remain in page titles, layout metadata, and component copy. |
| **Feature Flagging** | 4.0 / 10 | No modular feature flags; all modules are active on every deployment. |
| **Onboarding Automation** | 5.0 / 10 | Setup wizard exists, but cloud infrastructure provisioning requires 2-3 hours of manual developer work per client. |
| **Licensing & Anti-Piracy** | 1.0 / 10 | Completely absent; no license key validation, remote deactivation heartbeat, or usage quota metering. |
| **Overall White-Label Readiness** | **6.5 / 10** | **Ready for managed single-client sales; requires automated provisioning and feature flagging before scaling to 20+ clients.** |

