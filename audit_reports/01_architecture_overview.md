# Phase 1: Architecture Overview & System Mapping

**Platform**: LumiNews / Rayalaseema News White-Label Publishing Engine  
**Audit Phase**: 1 of 8  
**Audit Date**: November 2026  
**Auditor**: Senior Technical Project Manager & Software Architect  
**Classification**: Technical Audit & Architecture Specification  

---

## 1. Executive System Topology & Folder Tree

[FACT] The codebase is structured as a **Turborepo monorepo** managed with **Bun** (`bun@1.3.5` package manager). It contains 4 applications under `apps/` and 6 shared internal packages under `packages/`.

```
rayalaseema-news/
├── apps/
│   ├── web/               # [FACT] Primary Next.js 16 App Router application.
│   │                      # Houses both the public news portal and the full
│   │                      # consolidated Admin CMS (33 dashboard modules at /admin).
│   ├── admin/             # [FACT] Legacy standalone admin portal (now consolidated
│   │                      # into apps/web, retained for historical parity).
│   ├── reader/            # [FACT] Expo React Native companion app for readers
│   │                      # (iOS & Android with Google Auth & Audio player).
│   └── reporter/          # [FACT] Expo React Native companion app for stringers/
│                          # journalists (camera, geolocation, KYC & drafts).
├── packages/
│   ├── db/                # [FACT] Prisma ORM client, baseline schema, migrations,
│   │                      # 82 PostgreSQL data models, seeders & setup service.
│   ├── config/            # [FACT] Multi-tenant configuration, brand tokens,
│   │                      # Cloudflare R2 / Azure storage helpers.
│   ├── nlp/               # [FACT] Telugu Indic NLP tokenizer, NER tag extractor,
│   │                      # phonetic glossing & dialect dictionaries.
│   ├── seo-schema/        # [FACT] NewsMediaOrganization, NewsArticle, Breadcrumb
│   │                      # JSON-LD Schema.org generators.
│   ├── ui/                # [FACT] Shared React UI primitive components.
│   └── youtube/           # [FACT] Video IQ scoring, YouTube Data API v3 client,
│                          # catalog analytics & competitor tracking.
├── infra/
│   ├── nginx/             # [FACT] Reverse proxy configs, cache rules & SSL.
│   └── provision-constituencies.sh # [FACT] District/constituency seeder.
├── docs/                  # [FACT] Runbooks, SEO dossiers, content models.
├── scripts/               # [FACT] Database maintenance & deployment tools.
└── audit_reports/         # [FACT] Audit output directory.
```

---

## 2. Technology Stack, Languages & Dependency Health

### 2.1 Core Runtime & Frameworks
| Layer | Technology | Version | Health / EOL Status | Notes |
| :--- | :--- | :--- | :---: | :--- |
| **Package Manager** | Bun | `1.3.5` (lockfile `v1.4.0`) | Healthy | [FACT] High-performance TypeScript runtime & workspace runner. |
| **Monorepo Engine** | Turborepo | `^2.4.0` | Current | [FACT] Turbo build pipeline orchestration. |
| **Frontend & SSR** | Next.js | `16.2.0` (Turbopack) | Latest | [FACT] React 19 canary runtime (`19.1.0`), App Router with `inlineCss`. |
| **Mobile Runtime** | Expo SDK / React Native | `Expo ~54.0.34` / `RN 0.81.5` | Latest | [FACT] Modern React Native architecture with `expo-router ~6.0.23`. |
| **Database ORM** | Prisma Client & CLI | `^6.3.0` | Latest | [FACT] PostgreSQL dialect with connection pooling. |
| **Authentication** | NextAuth.js | `5.0.0-beta.31` | Beta Risk | [INFERENCE] Beta release of Auth.js v5. Functional but subject to upstream breaking changes. |
| **Rich Text Editor** | Tiptap (ProseMirror) | `^3.23.6` | Current | [FACT] Multi-extension editor (tables, images, bubble menu, YouTube embeds). |
| **Page Builder** | GrapesJS | `^0.23.2` | Current | [FACT] Drag-and-drop HTML block/template canvas at `/admin/page-builder/visual`. |

### 2.2 Dependency Vulnerability & Version Assessment
- [FACT] `package.json` overrides `react` and `react-dom` to `19.1.0` globally.
- [WARNING] `next-auth@5.0.0-beta.31` has known deprecations regarding `middleware` vs `proxy` in Next.js 16. Build output logs: `The "middleware" file convention is deprecated. Please use "proxy" instead.`
- [RECOMMENDATION] Maintain strict pinning of Radix UI primitives as React 19 ecosystem libraries finalize stable peer-dependency ranges.

---

## 3. High-Level Architecture Diagram

```mermaid
flowchart TD
    subgraph Clients["Clients & Presentation Layer"]
        Browser["Desktop & Mobile Browsers<br>(Next.js 16 Web Portal)"]
        AdminUser["Editorial Staff & Admins<br>(CMS Portal at /admin)"]
        ReaderApp["News Readers<br>(Expo iOS / Android App)"]
        ReporterApp["Field Stringers / Reporters<br>(Expo iOS / Android App)"]
    end

    subgraph Edge["Edge & Networking"]
        Cloudflare["Cloudflare DNS / CDN<br>+ R2 Object Storage"]
        Nginx["Nginx Reverse Proxy<br>(Port 80/443 SSL termination)"]
    end

    subgraph AppServer["Application Services (apps/web)"]
        PublicWeb["Public Web Server Components<br>(SSR & Revalidated Pages)"]
        AdminCMS["Admin CMS Dashboard<br>(33 Modules, NextAuth v5 RBAC)"]
        ApiRoutes["REST API Handlers<br>(/api/* - 110+ Endpoints)"]
        CronWorkers["Scheduled Tasks<br>(/api/cron/* with Bearer Auth)"]
    end

    subgraph DataStore["Data & Persistence Layer"]
        Postgres[("PostgreSQL Database<br>(82 Models, Prisma ORM)")]
        R2Storage[("Cloudflare R2 Storage<br>(Logos, Images, PDF Clips)")]
        AzureBlob[("Azure Blob Storage<br>(Legacy & Fallback Media)")]
    end

    subgraph ThirdParty["External Services & Integrations"]
        YouTube["YouTube Data API v3<br>& oEmbed Services"]
        OneSignal["OneSignal Push API<br>(Web & App Notifications)"]
        GoogleNews["Google Search Console<br>& IndexNow Engines"]
        AdSense["Google AdSense<br>& Direct Banner Engine"]
        NewsData["NewsData.io & PTI<br>(Automated Wire Ingestion)"]
    end

    Browser --> Cloudflare --> Nginx --> PublicWeb
    AdminUser --> Cloudflare --> Nginx --> AdminCMS
    ReaderApp --> ApiRoutes
    ReporterApp --> ApiRoutes

    PublicWeb --> Postgres
    AdminCMS --> Postgres
    ApiRoutes --> Postgres
    CronWorkers --> Postgres

    AdminCMS --> R2Storage
    PublicWeb --> R2Storage
    ApiRoutes --> AzureBlob

    CronWorkers --> NewsData
    CronWorkers --> YouTube
    AdminCMS --> OneSignal
    PublicWeb --> AdSense
    PublicWeb --> GoogleNews
```

---

## 4. Database Engine, Schema & Key ERD Models

[FACT] The platform uses **PostgreSQL** configured via `packages/db/prisma/schema.prisma`. It features **82 distinct data models**, grouped into 9 functional clusters:

### 4.1 Schema Grouping & Critical Tables
1. **Unified Content Engine**:
   - `Content`: Central polymorphic table storing articles, videos, reels, web stories, photo galleries, cartoons, and breaking news. Fields: `id`, `type`, `title`, `slug`, `summary`, `body`, `featuredImage`, `payload` (JSON), `status` (`DRAFT`, `SUBMITTED`, `IN_REVIEW`, `APPROVED`, `SCHEDULED`, `PUBLISHED`, `ARCHIVED`, `REJECTED`), `categoryId`, `authorId`, `deskId`, `constituencyId`.
   - `ContentTag`, `Tag`, `TagAlias`: Normalized taxonomy and alias resolution.
   - `ContentRevision`: Full audit trail of article body diffs.
   - `HeadlineTest`: Multi-variant A/B headline tracking.
2. **E-Paper Publishing System (Spec #2 & #3)**:
   - `EpaperEdition`: Edition dates, editions (e.g. Kadapa, Kurnool), page count, PDF status.
   - `EpaperPage`: Page numbers, high-res image URLs, hotspots (interactive coordinate clipping).
   - `EpaperAd`, `EpaperAdAsset`: Print advertisement placements inside the digital paper.
3. **Visual Page Builder**:
   - `Template`, `TemplateVersion`, `TemplateAssignment`: Route-level assignment rules linking layouts to URLs like `/` or `/district/*`.
   - `CompositeBlock`, `VisualPage`: GrapesJS freeform layout compositions.
4. **Bureau & Stringer Network**:
   - `ReporterProfile`: Stringer KYC records (Aadhaar, PAN, Bank IFSC, UPI, Press Card).
   - `ContentPayment`, `PayoutBatch`: Automated ledger calculating per-article/per-word compensation.
5. **Video IQ & YouTube Analytics**:
   - `ChannelVideo`, `VideoOptimization`, `KeywordVolume`, `YoutubeQuotaDay`, `CompetitorChannel`.
6. **Audience & Interactivity**:
   - `AppUser`, `AppComment`, `Comment`, `Poll`, `PollOption`, `PollVote`.
7. **Monetization & Ads**:
   - `Ad`: Digital ad slots (`LEADERBOARD`, `BANNER_MID`, `SIDEBAR`, `IN_FEED`, `MOBILE_ANCHOR`, `POPUP`).
8. **Regional Utilities**:
   - `District`, `Constituency`, `Mandal`: Complete administrative hierarchy for Andhra Pradesh & Telangana.
   - `MandiPrice`: APMC agriculture market commodity rates.
   - `PreciousMetalRate`: Gold, Silver, Platinum 22k/24k daily rates.
   - `Horoscope`: Panchangam and Rashi Phalalu.
9. **Core System & Security**:
   - `User`: Staff accounts (`ADMIN`, `EDITOR`, `SUB_EDITOR`, `REPORTER`, `USER`) with bcrypt password hashes.
   - `AuditLog`: Action logs stamping `actorId`, `action`, `targetType`, `targetId`, `metadata`.
   - `SiteConfig`: Key-value store persisting multi-tenant publication attributes.

---

## 5. API Inventory & Consumer Contracts

[FACT] Over 110 route handlers reside under `apps/web/src/app/api/`. Below is the functional classification:

| Endpoint Pattern | Methods | Auth / Gate | Primary Consumers | Purpose |
| :--- | :---: | :---: | :--- | :--- |
| `/api/auth/[...nextauth]` | `GET`, `POST` | Public / Credentials | Web Admin & CMS | Staff session management via NextAuth.js. |
| `/api/setup` | `GET`, `POST` | Public (Locks after admin exists) | `/install`, `/setup` | 1-Click setup wizard, DB ping, R2 upload. |
| `/api/content` | `GET`, `POST` | Session (`ADMIN`, `EDITOR`, `SUB_EDITOR`) | CMS Dashboard | Content list, filtering, manual drafting. |
| `/api/content/[id]` | `GET`, `PUT`, `DELETE` | Session (Role gated) | CMS Editor | Full article editing, metadata, payloads. |
| `/api/review` | `GET`, `POST` | Session (`SUB_EDITOR`, `EDITOR`) | CMS Review Desk | Editorial workflow: claim, approve, return, payout. |
| `/api/breaking-news` | `GET`, `POST`, `DELETE` | `GET` Public / `POST` Admin | Website ticker & Header | Real-time breaking news flash stream. |
| `/api/epaper/*` | `GET`, `POST`, `PUT` | Mixed (Admin writes, Public reads) | CMS E-Paper & `/epaper` | PDF upload, page rendering, clipping, viewer. |
| `/api/epaper/clip` | `POST` | Public | Website Reader | Captures visual crop, stores in R2, returns share URL. |
| `/api/youtube/import` | `POST` | Session (`ADMIN`, `EDITOR`) | CMS Content & YouTube | Auto-fetches metadata via oEmbed & creates video post. |
| `/api/reporter/login` | `POST` | Public | Reporter Mobile App | Authenticates stringers, returns JWT Bearer token. |
| `/api/reporter/articles` | `GET`, `POST` | Bearer Token (`KYC_VERIFIED`) | Reporter Mobile App | Scoped to reporter; submit story with photos & location. |
| `/api/reporter/kyc` | `GET`, `POST` | Bearer Token | Reporter Mobile App | Uploads Aadhaar, PAN, press credentials for review. |
| `/api/reporter/earnings` | `GET` | Bearer Token | Reporter Mobile App | Live earnings ledger: calculated, approved, paid fees. |
| `/api/cron/*` | `POST` | `Bearer $CRON_SECRET` | Scheduled Triggers | Scheduled publishing, wire fetch, metals, horoscopes. |
| `/api/upload` | `POST` | Session / Token | CMS & Reporter App | Image upload to Cloudflare R2 / Azure Blob. |
| `/api/search` | `GET` | Public | Web & Mobile Reader | Full-text content search. |
| `/api/tickers` | `GET` | Public | Web Masthead & Tickers | Gold, mandi, and financial indices. |

---

## 6. Background Jobs, Cron Tasks & Storage

### 6.1 Cron Tasks (Secured via `CRON_SECRET`)
1. `/api/cron/publish-scheduled` ([FACT: `apps/web/src/app/api/cron/publish-scheduled/route.ts#L15`]):
   - Runs every minute. Queries `prisma.content` for `status: "SCHEDULED"` where `scheduledAt <= now()`.
   - Flips status to `PUBLISHED` and invokes `pingWebRevalidate()` to invalidate edge cache.
2. `/api/cron/auto-fetch` ([FACT: `apps/web/src/app/api/auto-fetch/route.ts`]):
   - Fetches automated news from NewsData.io or PTI wire.
   - Translates to Telugu via Azure OpenAI (`gpt-4o-mini`).
   - Inserts draft into editorial queue.
3. `/api/cron/fetch-precious-metals` ([FACT: `apps/web/src/app/api/cron/fetch-precious-metals/route.ts`]):
   - Fetches live gold/silver commodity prices for Hyderabad/Vijayawada markets and updates `prisma.preciousMetalRate`.
4. `/api/cron/channel-sync` & `video-iq` ([FACT: `packages/youtube/src/sync.ts`]):
   - Synchronizes YouTube channel uploads, computes Video IQ performance scores, identifies thumbnail & title opportunities.

### 6.2 Storage Engine
- **Primary**: Cloudflare R2 (S3-compatible API via `@aws-sdk/client-s3` in `@rayalaseema/config`). Zero egress cost, global CDN distribution.
- **Secondary/Fallback**: Azure Blob Storage (`@azure/storage-blob`) with SAS token support for large video uploads.

---

## 7. Mobile Companion Applications

### 7.1 Reader App (`apps/reader`)
- [FACT] Built with **Expo Router v6** and **React Native 0.81.5**.
- [FACT] Consumes `/api/content`, `/api/breaking-news`, and `/api/app-comments`.
- [FACT] Features Google Sign-In (`@react-native-google-signin/google-signin`), local bookmarks (`AsyncStorage`), and vertical video reels pager (`ReelPager.tsx`).
- [FACT] Uses `expo-video` for native HLS/MP4 video stream playback.

### 7.2 Field Reporter / Stringer App (`apps/reporter`)
- [FACT] Built with **Expo Router v6** and **React Native 0.81.5**.
- [FACT] Authenticates against `/api/reporter/login` using **JWT Bearer tokens** stored in `expo-secure-store`.
- [FACT] Enforces a server-side KYC gate (`jp.kycStatus === "VERIFIED"`) before allowing article creation.
- [FACT] Integrates `expo-camera`, `expo-image-picker`, and `expo-location` to geotag stories filed from district constituencies.

---

## 8. Real-Time Execution Lifecycles (Traced End-to-End)

### Flow A: Reporter Writes Article &rarr; Review &rarr; Approve &rarr; Publish &rarr; Frontend
1. **Draft Creation**: Reporter opens `apps/reporter/src/screens/NewArticleScreen.tsx`, enters headline, body, selects category, attaches photo via `expo-image-picker`.
2. **Submission**: App calls `POST /api/reporter/articles` with Bearer token.
   - Server verifies `ReporterProfile.kycStatus === "VERIFIED"`.
   - `resolveDeskId()` resolves the matching desk.
   - `pickLeastLoadedReviewer()` automatically selects an available sub-editor.
   - Record created in `prisma.content` with `status: "SUBMITTED"`.
3. **Editorial Claim**: Sub-Editor visits `/admin/review` (or `/api/review?action=review`).
   - Uses atomic `prisma.content.updateMany` with `where: { status: "SUBMITTED" }` to prevent race conditions.
   - Status changes to `IN_REVIEW`.
   - System auto-generates a `ContentPayment` record (`status: "CALCULATED"`).
4. **Approval & Publication**: Editor reviews and triggers `action=publish`.
   - Status changes to `PUBLISHED` (`publishedAt = now()`).
   - `ContentPayment` flips to `APPROVED`.
   - Next.js ISR cache is revalidated via `revalidatePath()`.
   - Article becomes immediately visible on the homepage (`/`) and canonical slug (`/telugu-news/...`).

### Flow B: Breaking News Creation &rarr; Display &rarr; Push Notification
1. **Creation**: Admin creates flash alert via `/admin/content/new` (type `BREAKING_NEWS`) or checks `breaking: true` on an existing article.
2. **Storage**: Saved in `prisma.content` with expiration timestamp (`payload.expiresAt = now() + 24h`).
3. **Display**:
   - `Header` component polls `/api/breaking-news` (cached at edge for 15s).
   - Ticker displays the red pulsing breaking alert across all pages.
4. **Push Notification**:
   - Admin triggers push broadcast. Server calls OneSignal API (`https://api.onesignal.com/notifications`).
   - Pushes alert to both subscribed web browsers and mobile reader apps.

### Flow C: E-Paper Upload &rarr; Hotspot Processing &rarr; Reader View &rarr; Clipping
1. **Upload**: Editor uploads edition PDF / images via `/admin/epaper`.
2. **Page Processing**: `pdf-lib` extracts individual pages into high-res WebP images; saved to Cloudflare R2.
3. **Hotspot Mapping**: Editor draws coordinate bounding boxes on the e-paper canvas (`apps/web/src/components/epaper/canvas.tsx`) linking page regions to news articles.
4. **Reader View**: Readers navigate to `/epaper`, select edition date, flip through pages via `react-pageflip`.
5. **Clipping**: Reader selects "Clip Article" button. Client-side crop sends base64/buffer to `POST /api/epaper/clip`. Server stores the crop in R2 and returns a branded WhatsApp-ready clipping card.

### Flow D: Video Upload / Embed &rarr; Playback
1. **Ingestion**: Editor pastes YouTube URL in `/admin/content` or uses the 1-click **YouTube Importer** (`/api/youtube/import`).
2. **Metadata**: Server queries YouTube oEmbed (`https://www.youtube.com/oembed`), extracting title, author, and HD thumbnail.
3. **Storage**: Saved in `prisma.content` with `type: "VIDEO"` and `payload: { videoUrl, featuredVideo, thumbnailUrl }`.
4. **Playback**:
   - Web: Rendered via `ArticleView` using responsive YouTube iframe embed or native video tag.
   - Sticky Live TV: Floating picture-in-picture player (`LiveTVPlayer.tsx`) enables uninterrupted live stream viewing while browsing.
   - Mobile: `ReelPager.tsx` streams vertical clips using native `expo-video`.

### Flow E: Authentication & RBAC Permission Checking
1. **Login**: Staff enters email or User Code (`RNA-12345`) + password at `/admin/login`.
2. **Verification**: NextAuth Credentials provider calls `prisma.user.findFirst`. Verifies password with `bcrypt.compare`.
3. **Session Issuance**: Issues signed JWT containing `id`, `role`, `userCode`.
4. **Permission Enforcement**:
   - Page Level: Next.js middleware and layout checks `canVisit(user.role, pathname)`.
   - API Level: Route handlers call `requireAuth(["ADMIN", "EDITOR"])`. Unauthenticated or unauthorized calls return HTTP 401/403.

