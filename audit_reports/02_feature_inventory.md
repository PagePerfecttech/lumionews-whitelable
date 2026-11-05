# Phase 2: Feature Inventory & Functional Status Matrix

**Platform**: LumiNews / Rayalaseema News White-Label Publishing Engine  
**Audit Phase**: 2 of 8  
**Audit Date**: November 2026  
**Auditor**: Senior Technical Project Manager & Product Auditor  
**Classification**: Functional Verification & Feature Status Matrix  

---

## 1. Feature Status Classification Definitions

- **Complete**: Feature is fully implemented in backend, frontend/mobile UI, and database, with real business logic and verified user workflows.
- **Partial**: Feature has core functionality working, but lacks secondary workflows, configuration UI, or automated triggers.
- **Stub**: Endpoints or UI controls exist as placeholders, mocks, or return canned responses without real persistence.
- **Broken**: Code exists but crashes, fails typecheck/runtime, or cannot execute due to missing dependencies or logic errors.

---

## 2. Comprehensive Master Feature Matrix

| Module | Feature / Capability | Status | Evidence (File Paths & Locations) | Audit Notes & Real Implementation Details |
| :--- | :--- | :---: | :--- | :--- |
| **Editorial & CMS** | Tiptap Rich-Text Editor | **Complete** | `apps/web/src/components/editor/tiptap-editor.tsx`<br>`apps/web/src/app/admin/(dashboard)/content/[id]/page.tsx` | Full WYSIWYG editor with bubble menu, tables, task lists, image insertions, color highlights, and YouTube embeds. |
| **Editorial & CMS** | Multi-Type Content Support | **Complete** | `packages/db/prisma/schema.prisma#L1235`<br>`apps/web/src/app/admin/(dashboard)/content/page.tsx` | Polymorphic `Content` model supports `ARTICLE`, `VIDEO`, `REEL`, `WEB_STORY`, `PHOTO_GALLERY`, `CARTOON`, `BREAKING_NEWS`. |
| **Editorial & CMS** | Content Revision History | **Complete** | `packages/db/prisma/schema.prisma#L1318`<br>`apps/web/src/app/api/content/[id]/route.ts#L182` | Full snapshot versioning in `ContentRevision` on every editorial update with author stamping. |
| **Editorial & CMS** | Scheduled Publishing | **Complete** | `apps/web/src/app/api/cron/publish-scheduled/route.ts`<br>`apps/web/src/app/admin/(dashboard)/content/[id]/page.tsx` | Content scheduled via `scheduledAt`. Background cron flips to `PUBLISHED` every minute and triggers Next.js ISR revalidation. |
| **Editorial & CMS** | Editorial Review Queue & Workflow | **Complete** | `apps/web/src/app/api/review/route.ts`<br>`apps/web/src/app/admin/(dashboard)/review/page.tsx` | Production multi-tier workflow: Stringer submits &rarr; Auto-assigned to Sub-Editor &rarr; Atomic claim &rarr; Payout calculated &rarr; Editor approval &rarr; Publish. |
| **Editorial & CMS** | PIB Fact-Check Workflow | **Complete** | `packages/db/prisma/schema.prisma#L1291`<br>`apps/web/src/app/api/content/[id]/pib-approve/route.ts` | Government press information bureau verification: tracks `pibStatus`, `pibApprovedBy`, and approval timestamps. |
| **Editorial & CMS** | AI News Auto-Fetch & Rewrite | **Complete** | `apps/web/src/app/api/auto-fetch/route.ts`<br>`apps/web/src/components/auto-fetch-modal.tsx` | Ingests news from NewsData.io and PTI, translates and rewrites into regional Telugu via Azure OpenAI (`gpt-4o-mini`). |
| **Taxonomy** | Category Management | **Complete** | `apps/web/src/app/admin/(dashboard)/categories/page.tsx`<br>`packages/db/prisma/schema.prisma#L50` | Slug management, native Telugu titles (`nameTe`), color tags, navigation order, and sub-category relationships. |
| **Taxonomy** | Tag & Alias Resolution | **Complete** | `apps/web/src/app/admin/(dashboard)/tags/review/page.tsx`<br>`packages/db/prisma/schema.prisma#L75` | Machine auto-tagging via NER (`packages/nlp`), tag synonyms/aliases (`TagAlias`), and editorial tag merge tools. |
| **Media Library** | Asset Storage & Uploads | **Complete** | `apps/web/src/app/admin/(dashboard)/media-library/page.tsx`<br>`apps/web/src/app/api/upload/route.ts` | Cloudflare R2 / Azure Blob image storage with automatic WebP conversion and mime-type enforcement. |
| **Media Library** | Image Cropping & Focal Point | **Complete** | `apps/web/src/app/api/upload/crop/route.ts`<br>`packages/db/prisma/schema.prisma#L106` | Interactive client crop (`react-image-crop`) and coordinate-based focal point storage (`ImageFocal`) to prevent bad cuts on mobile. |
| **E-Paper** | Multi-Page Edition Builder | **Complete** | `apps/web/src/app/admin/(dashboard)/epaper/page.tsx`<br>`apps/web/src/components/epaper/canvas.tsx` | Visual canvas for arranging print pages, column grids, ad units, and date-based editions across districts. |
| **E-Paper** | Hotspot & Article Mapping | **Complete** | `apps/web/src/components/epaper/canvas.tsx`<br>`packages/db/prisma/schema.prisma#L173` | Interactive polygon/box hotspot mapping linking physical newspaper coordinates to digital article text. |
| **E-Paper** | Reader Web Flipbook | **Complete** | `apps/web/src/app/epaper/page.tsx`<br>`apps/web/src/components/epaper/viewer.tsx` | Realistic page-flip interaction via `react-pageflip`, thumbnail navigation strip, zoom/pan controls, and edition archive. |
| **E-Paper** | Article Clipping Card (WhatsApp) | **Complete** | `apps/web/src/app/api/epaper/clip/route.ts`<br>`apps/web/src/components/epaper/viewer.tsx#L412` | 1-Click region clip: captures high-res crop, stores in R2, and generates a branded image card ready for WhatsApp sharing. |
| **E-Paper** | CMYK & Print-Ready PDF Generator | **Complete** | `apps/web/src/app/api/epaper/cmyk/route.ts`<br>`apps/web/src/lib/epaper/print-ready.ts` | Server-side print generation using `pagedjs` and `pdf-lib` for physical print production. |
| **Breaking News** | Real-Time Flash Ticker | **Complete** | `apps/web/src/app/api/breaking-news/route.ts`<br>`apps/web/src/components/breaking-ticker.tsx` | Fast 15s edge-cached ticker supporting standalone emergency flashes and 1-click article breaking flags. Auto-expires in 24h. |
| **Video & Live** | Sticky Picture-in-Picture Live TV | **Complete** | `apps/web/src/components/live-tv-player.tsx`<br>`apps/web/src/components/live-tv-trigger.tsx` | Floating mini-player at bottom-right with minimize/restore/close controls, live pulsing badge, and masthead trigger. |
| **Video & Live** | YouTube Video & Shorts Importer | **Complete** | `apps/web/src/app/api/youtube/import/route.ts`<br>`apps/web/src/components/youtube/youtube-import-modal.tsx` | 1-Click import tool: parses YouTube/Shorts links, auto-fetches title, author, and HD thumbnail via oEmbed, and generates ready-to-publish post. |
| **Video & Live** | Video IQ Scoring & Analytics | **Complete** | `packages/youtube/src/`<br>`apps/web/src/app/admin/(dashboard)/youtube/page.tsx` | Proprietary YouTube scoring engine: tracks views/hour, title effectiveness, competitor benchmarks, and title opportunities. |
| **Video & Live** | Live Blog Timeline | **Partial** | `packages/db/prisma/schema.prisma#L1495`<br>`apps/web/src/components/blocks/block-renderer.tsx` | Database model `ContentLiveBlog` exists with entry sequencing. Public renderer exists, but lacks dedicated liveblog editor UI in admin. |
| **Bureau & Stringers** | Stringer Mobile App | **Complete** | `apps/reporter/src/screens/NewArticleScreen.tsx`<br>`apps/reporter/src/screens/ArticlesScreen.tsx` | Dedicated Expo app for field reporters: camera capture, GPS geotagging, category selection, and offline draft store. |
| **Bureau & Stringers** | KYC & Document Accreditation | **Complete** | `apps/web/src/app/admin/(dashboard)/onboarding/kyc/page.tsx`<br>`apps/web/src/app/api/reporter/kyc/route.ts` | Full verification workflow for stringers: Aadhaar (12 digits), PAN card, selfie photo, and bank details. Hard gate on article creation. |
| **Bureau & Stringers** | Digital Press Card Generator | **Complete** | `packages/db/prisma/schema.prisma#L1535`<br>`apps/web/src/app/admin/(dashboard)/profile/press-card/page.tsx` | Generates official photo-ID press accreditation card with QR code verification (`qrcode`), district bureau designation, and expiry. |
| **Bureau & Stringers** | Stringer Earnings & Payout Ledger | **Complete** | `apps/web/src/app/admin/(dashboard)/payments/page.tsx`<br>`apps/web/src/app/api/reporter/earnings/route.ts` | Calculates per-story or per-word remuneration upon editor publish. Tracks `CALCULATED` &rarr; `APPROVED` &rarr; `PAID` states. |
| **Monetization** | Ad Slot Management | **Complete** | `apps/web/src/app/admin/(dashboard)/ads/page.tsx`<br>`apps/web/src/components/ads-manager.tsx` | Manages digital ad slots (`LEADERBOARD`, `BANNER_MID`, `SIDEBAR`, `IN_FEED`, `MOBILE_ANCHOR`, `POPUP`). Supports direct HTML/images + AdSense IDs. |
| **Monetization** | Google AdSense Integration | **Complete** | `apps/web/src/app/layout.tsx#L248`<br>`apps/web/src/app/admin/setup/page.tsx` | Lazy-loaded AdSense script integration with slot ID mapping. Prevents core web vitals degradation. |
| **SEO & Discover** | NewsMediaOrganization Schema | **Complete** | `packages/seo-schema/src/`<br>`apps/web/src/app/layout.tsx#L165` | Compliant Schema.org JSON-LD publishing editorial policies, corrections policies, ownership, and publisher contacts for Google News. |
| **SEO & Discover** | Google News XML Sitemap | **Complete** | `apps/web/src/app/news-sitemap.xml/route.ts` | Real-time XML sitemap conforming to Google News standards (`<news:publication>`, `<news:publication_date>`, `<news:title>`). |
| **SEO & Discover** | Index Tiering Engine | **Complete** | `packages/db/prisma/schema.prisma#L1274`<br>`apps/web/src/app/news-sitemap.xml/route.ts#L36` | Three-tier indexing: `FLAGSHIP` (top priority in news sitemap), `STANDARD` (normal index), `BRIEF` (`noindex, follow` to protect crawl budget). |
| **SEO & Discover** | Dynamic OpenGraph Image Cards | **Complete** | `apps/web/src/app/api/og-photo/route.tsx`<br>`apps/web/src/app/api/og/[slug]/route.tsx` | Server-side social preview card generation using `@vercel/og` with Telugu typography, headline overlay, and publication branding. |
| **SEO & Discover** | IndexNow Instant Indexing | **Complete** | `apps/web/src/app/api/content/[id]/route.ts#L87`<br>`apps/web/next.config.js#L164` | Submits newly published articles directly to Bing, Yandex, and Naver via IndexNow protocol. |
| **Audience** | Consumer Reader Mobile App | **Complete** | `apps/reader/src/components/HomeFeed.tsx`<br>`apps/reader/src/components/ReelPager.tsx` | Expo mobile app: tabbed news feed, vertical reels video feed, bookmarks, category navigation, and language switch. |
| **Audience** | Reader Font Size Adjuster | **Complete** | `apps/web/src/components/reader-controls.tsx`<br>`apps/web/src/components/article-view.tsx` | Interactive $A^-$ / $A$ / $A^+$ font scaling on article reading pages. Persists in `localStorage`. |
| **Audience** | Floating Mobile WhatsApp Share | **Complete** | `apps/web/src/components/reader-controls.tsx` | Sticky 1-tap green WhatsApp quick-share button on mobile viewports. |
| **Audience** | Public Dark Mode Switch | **Complete** | `apps/web/src/components/theme-toggle.tsx`<br>`apps/web/src/components/theme-provider.tsx` | Masthead & mobile theme toggle using `next-themes` and `.dark` design tokens. |
| **Audience** | Text-to-Speech (TTS) Audio | **Complete** | `apps/web/src/components/tts-button.tsx`<br>`apps/web/src/app/api/tts/route.ts` | Browser SpeechSynthesis API fallback with Azure Speech Services audio generation for listening to news in Telugu. |
| **Audience** | Comments & Moderation | **Complete** | `apps/web/src/app/admin/(dashboard)/comments/page.tsx`<br>`apps/web/src/app/admin/(dashboard)/app-comments/page.tsx` | Full moderation queue for both web and mobile app readers with spam reporting (`AppCommentReport`) and user bans. |
| **Audience** | Reader Opinion Polls | **Complete** | `apps/web/src/app/admin/(dashboard)/polls/page.tsx`<br>`packages/db/prisma/schema.prisma#L1412` | Multi-choice opinion poll builder, real-time vote percentage tracking, and IP-based vote deduplication. |
| **Regional Data** | APMC Mandi Commodity Rates | **Complete** | `apps/web/src/app/admin/(dashboard)/mandi/page.tsx`<br>`apps/web/src/app/mandi-prices/page.tsx` | Daily agricultural market yard rates across Andhra Pradesh & Telangana districts for farmers and traders. |
| **Regional Data** | Gold, Silver & Platinum Rates | **Complete** | `apps/web/src/app/admin/(dashboard)/precious-metals/page.tsx`<br>`apps/web/src/app/gold-rate/page.tsx` | Live 22k/24k gold, silver, and platinum rates per 10g/1kg with daily change indicators. |
| **Regional Data** | Panchangam & Rashi Phalalu | **Complete** | `apps/web/src/app/horoscope/page.tsx`<br>`apps/web/src/app/api/cron/horoscope/route.ts` | Daily astrology, planetary positions, and Tithi/Nakshatram calculations via `mhah-panchang` and `suncalc`. |
| **White-Label** | 1-Click Onboarding Setup Wizard | **Complete** | `apps/web/src/app/install/page.tsx`<br>`apps/web/src/app/admin/setup/page.tsx` | Guided 7-step wizard: DB ping & schema init, admin creation, brand identity, logo R2 upload, legal details, social links, and APIs. |
| **White-Label** | 5 Pre-Built Newsroom Templates | **Complete** | `apps/web/src/lib/template-presets.ts`<br>`apps/web/src/components/template-selector.tsx` | Visual presets: Broadsheet (Traditional), Digital-First (Viral), Broadcast & Live Video TV, Editorial Magazine, and Hyperlocal Portal. |
| **White-Label** | 1-Click Vercel Environment Generator | **Complete** | `apps/web/src/app/admin/setup/page.tsx#L475`<br>`apps/web/src/app/api/setup/route.ts#L170` | Live PostgreSQL connection tester and 1-click clipboard generator for Vercel deployment variables. |
| **White-Label** | Dynamic Theming Engine | **Complete** | `apps/web/src/app/layout.tsx#L228`<br>`apps/web/src/app/globals.css` | Renders `data-template="<preset>"` on `<body>` to dynamically morph fonts, layout density, and card radii. |
| **Security** | Staff Authentication & RBAC | **Complete** | `apps/web/src/lib/auth.ts`<br>`apps/web/src/lib/rbac.ts` | NextAuth v5 credentials with Staff User Codes (`RNA-12345`), bcrypt hashing, deactivation kill-switch, and page/API guards. |
| **Security** | Audit Logging | **Complete** | `apps/web/src/app/admin/(dashboard)/audit-log/page.tsx`<br>`packages/db/prisma/schema.prisma#L36` | Full audit trail logging user ID, email, IP, action, target entity, and payload diffs across administrative actions. |
| **Push Notifications** | OneSignal Web Push | **Partial** | `apps/web/src/app/api/epaper/publish/route.ts`<br>`apps/web/src/components/deferred-footer-clients.tsx` | E-paper publish broadcasts push notifications; web subscriber prompt is mounted; automatic push for breaking news articles requires manual trigger. |
| **Multi-Tenancy** | Multi-Tenant Data Isolation | **Partial** | `packages/config/src/tenant.ts`<br>`packages/db/prisma/schema.prisma` | Supports independent deployment per client (separate DB / app instance). Lacks shared multi-tenant SaaS schema (no `tenantId` foreign key on content rows). |

---

## 3. Key Observations & Architecture Insights

1. **Editorial Sophistication**: The newsroom workflow (`/api/review`) is surprisingly advanced compared to standard headless CMSs. It mirrors real Indian newspaper bureau operations: Stringer filing &rarr; Sub-Editor atomic claim &rarr; Payout calculation &rarr; Chief Editor approval &rarr; Automated billing.
2. **E-Paper Depth**: The e-paper engine is not a simple PDF viewer. It includes a custom canvas editor (`apps/web/src/components/epaper/canvas.tsx`), coordinate-based hotspot clipping, print ad inserts, CMYK generation, and 1-tap WhatsApp clipping card distribution.
3. **White-Label Readiness**: The recent additions of the 7-step `/install` wizard, live PostgreSQL tester, and 5 pre-built newsroom templates make standalone deployments straightforward. However, it currently operates as a **Single-Tenant per Deployment** architecture rather than a Multi-Tenant SaaS cluster.

