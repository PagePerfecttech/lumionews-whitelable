# Phase 7: Product Roadmap, Packaging & Go-to-Market Strategy

**Project**: LumiNews White-Label News CMS Platform  
**Auditor**: Senior Technical Project Manager & Product Strategist  
**Date**: November 5, 2026  
**Status**: Completed  

---

## 1. Sales Impact vs. Build Effort Matrix

```
       HIGH IMPACT
            ▲
            │  [Quick Wins - Do First]           [Strategic Differentiators]
            │  • SEC-01 & SEC-02 Security Fixes   • Razorpay Paywall & UPI Subscriptions
            │  • Clean 276 Brand Hardcodings      • Mobile Number OTP Authentication
            │  • IT Rules Grievance Redressal    • Auto PDF-to-Image E-Paper Pipeline
            │  • Modular Feature Flags in Config • In-Editor Indic Transliteration
            │                                    • Classifieds / Notice Self-Booking
            │────────────────────────────────────────────────────────────────────────►
            │  [Nice to Have]                    [Major Engineering Investments]
            │  • Seed script prod guards         • Central Super-Admin Multi-Tenant SaaS
            │  • Admin sidebar auto-scroller     • PTI / UNI Wire Agency Ingestion
            │                                    • Legacy Shree-Lipi / Kruti Dev Converter
            │                                    • Tesseract Indic OCR for E-Paper
            └─────────────────────────────────────────────────────────────────────────
             LOW EFFORT (S / M)                   HIGH EFFORT (L / XL)
```

---

## 2. Phased Implementation Roadmap

### Horizon 1: Immediate Hardening & Market Readiness (0 – 30 Days)
*Objective: Eliminate critical security vulnerabilities, remove brand hardcodings, and prepare a rock-solid demo for regional publishers.*

1. **Close Critical Security Vulnerabilities**:
   - Remove fallback secrets in `apps/web/src/lib/auth.ts` and `apps/web/src/lib/reporter-auth.ts` (SEC-01).
   - Route KYC image uploads (`apps/web/src/app/api/upload/register`) to private storage with signed URL access (SEC-02).
   - Extend `apps/web/src/app/api/users/[id]/right-to-be-forgotten` to scrub `ReporterProfile` fields (SEC-03).
   - Add size and MIME checks in `apps/web/src/app/api/epaper/upload-edition` (SEC-04).
2. **Brand Neutralization (White-Label Purity)**:
   - Refactor `apps/web/src/app/page.tsx`, `apps/web/src/app/layout.tsx`, and `apps/web/src/components/footer.tsx` to consume all titles, SEO canonicals, and descriptions from `getTenantConfig()`.
   - Ensure zero residual "Rayalaseema" strings appear when running under a new client's environment variables.
3. **Modular Feature Flag System**:
   - Add `TenantFeatureFlags` interface to `packages/config/src/types.ts`.
   - Gate admin navigation items in `apps/web/src/components/sidebar.tsx` so non-purchased features (e.g. Mandi, E-Paper, Polls) hide cleanly.
4. **Statutory Compliance Pack (IT Rules 2021 & DPDP Act 2023)**:
   - Add a dynamic `/grievance` page with Grievance Officer details and a takedown submission form.
   - Add a cookie & privacy consent dialog in `apps/web`.
5. **Auto-Trigger Push Notifications**:
   - Hook OneSignal notification dispatch into the article publish transition in `apps/web/src/app/api/content/[id]/status/route.ts`.

---

### Horizon 2: Core Revenue & Newsroom Automation (1 – 3 Months)
*Objective: Unlock revenue generation for clients and streamline the stringer and e-paper workflows.*

1. **Indian Payment Gateway Integration (Razorpay & Cashfree)**:
   - Implement `/api/subscriptions/checkout` with UPI QR, net banking, and auto-renewing UPI mandates.
   - Digital e-paper paid edition paywall and reader donations ("Support Regional Journalism").
2. **Mobile Number OTP Authentication**:
   - Integrate MSG91 / Twilio for 1-tap OTP login via SMS or WhatsApp for mobile reader and public website users.
3. **Automated PDF-to-Image E-Paper Pipeline**:
   - Deploy a lightweight background worker using Poppler / `pdf2pic` to convert multi-page print PDFs into high-resolution web tiles and thumbnails automatically upon upload.
4. **In-Editor Vernacular Transliteration**:
   - Embed Google Input Tools or an open-source phonetic transliteration script into TipTap so editors can type English phonetics (e.g. "kurnoolu") and get Telugu ("కర్నూలు") without external software.
5. **Classifieds & Public Notices Booking Portal**:
   - Self-service portal where local businesses, lawyers, and families can draft classified ads, calculate word-based pricing, pay via UPI, and submit for print/web inclusion.

---

### Horizon 3: Strategic Scale & Enterprise Expansion (3 – 9 Months)
*Objective: Scale to 50+ newspaper clients with centralized management and enterprise wire services.*

1. **Central Super-Admin & Licensing Portal (LumiNews HQ)**:
   - Standalone management dashboard to monitor client database usage, domain statuses, active stringers, and automated monthly licensing billing.
   - Remote license key validation heartbeat.
2. **Automated 1-Click Tenant Provisioning CLI**:
   - CLI command (`bun run tenant:provision --client <slug>`) automating Vercel project creation, Neon database branch setup, and DNS verification.
3. **News Agency Wire Ingestion (PTI / UNI / ANI)**:
   - Real-time FTP/XML ingestion daemon that parses national news wire feeds and saves them into the CMS Review Queue as draft articles.
4. **Legacy Indian Newspaper Font Converter**:
   - Web converter that translates legacy ASCII/ISCII print fonts (Shree-Lipi, Anu Fonts, Kruti Dev) into standard Unicode UTF-8 upon pasting into the editor.
5. **Full-Text Indic OCR for Historical E-Paper Archives**:
   - Integrate Tesseract Indic OCR to make clipped newspaper scans searchable by headline and keyword.

---

## 3. Commercial Packaging & Pricing Strategy

To maximize sales across Indian digital and print news publishers, offer three transparent tiers:

```
+───────────────────────────+───────────────────────────+───────────────────────────+
| STARTER (Digital Portal)  | PROFESSIONAL (Print+Web)  | ENTERPRISE (Media House)  |
| ₹7,500 / month            | ₹18,000 / month           | ₹45,000 / month           |
| (or ₹75,000 / year)       | (or ₹1,80,000 / year)     | (or ₹4,50,000 / year)     |
+───────────────────────────+───────────────────────────+───────────────────────────+
| Target: Digital portals,  | Target: Daily & weekly    | Target: Multi-district    |
| YouTube news channels     | newspapers with e-paper   | dailies with TV/video desk|
|                           |                           |                           |
| INCLUDES:                 | INCLUDES EVERYTHING IN    | INCLUDES EVERYTHING IN    |
| • Full Next.js 16 Web CMS | STARTER, PLUS:            | PRO, PLUS:                |
| • 5 Template Presets      | • Full E-Paper Engine     | • Video IQ AI Studio      |
| • Breaking News & Ticker  | • Canvas Clipping Tool    | • YouTube Catalog Sync    |
| • AdSense / GAM Slots     | • WhatsApp Share Cards    | • Dedicated iOS/Android   |
| • Google News SEO Schema  | • Dedicated Stringer App  |   White-Label Apps        |
| • Video IQ (50 clips/mo)  | • KYC & Press Card Engine | • Multiple District Desks |
| • Single-domain hosting   | • Per-Article Payouts     | • Razorpay Subscriptions  |
| • Up to 5 Staff Users     | • Up to 25 Stringers      | • Unlimited Staff & Posts |
| • Community Support       | • Up to 15 Staff Users    | • 24/7 Priority SLA       |
+───────────────────────────+───────────────────────────+───────────────────────────+
```

---

## 4. Demo-Readiness Checklist (Before Pitching to Clients)

Before conducting live video or in-person demos to newspaper editors, ensure the following steps are complete:

- [ ] **1. Create a Clean Demo Tenant**: Deploy an instance with a neutral publication name (e.g., *"Bharat Vani"* or *"Deccan Post"*) rather than "Rayalaseema News" to show white-label neutrality.
- [ ] **2. Populate High-Quality Sample Content**: Seed 20 realistic articles across Politics, Crime, Cinema, and Sports with clean thumbnail images.
- [ ] **3. Upload a Multi-Page Sample E-Paper**: Upload a clean 4-8 page print PDF edition with pre-mapped articles so the clipping tool can be demonstrated live.
- [ ] **4. Test WhatsApp Share Card on a Real Phone**: Clip an article live during the demo, click "Share to WhatsApp", and demonstrate how the branded newspaper clip card renders in WhatsApp.
- [ ] **5. Demonstrate Stringer Mobile App Live**: Open the Expo reporter app, capture a photo, submit an article with a location tag, and show it appearing instantly in the Web Review Queue.
- [ ] **6. Demonstrate Press Card Verification**: Scan the QR code on a generated Press Card with a smartphone camera to display the live official verification page.
- [ ] **7. Demonstrate Video IQ**: Paste a YouTube video URL, click "Extract & Transcribe", and show an AI-generated Telugu news article produced within 30 seconds.

---

## 5. Top 10 Honest Sales Pitch Points

When pitching to Indian newspaper owners and editors, lead with these 10 verified capabilities:

1. **"Complete Digital Newsroom in One Single System"**: Replace disparate tools (WordPress + PDF hosting + WhatsApp groups + InDesign exports) with one unified platform.
2. **"Turn E-Paper Clippings into Viral WhatsApp Traffic"**: Readers share beautifully branded newspaper clipping cards directly to WhatsApp groups, driving clicks back to your portal.
3. **"Empower Taluka & District Stringers with a Dedicated App"**: Field reporters file breaking stories and photos directly from their phones with offline queue support.
4. **"Fraud-Proof Digital Press Cards"**: Issue instant, tamper-proof press credentials with QR codes that verify journalist authenticity to police and officials in real time.
5. **"Automated Reporter Payout Management"**: Track stringer remuneration per published article without tedious end-of-month manual Excel tallying.
6. **"Turn YouTube Videos into Articles in Seconds with Video IQ"**: Never let video footage go to waste; auto-transcribe vernacular audio into ready-to-publish news articles.
7. **"Hyperlocal District & Taluka Filtering"**: Let readers select their hometown or constituency to see hyper-targeted local civic, crime, and agricultural updates.
8. **"Built-in Commodity & Precious Metals Rates"**: Real-time mandi prices and gold/silver bullion rates keep readers returning to your site every single morning.
9. **"Google News & Discover Optimization Built-In"**: Clean semantic HTML, automatic XML news sitemaps, and NewsArticle JSON-LD structured data designed for high Google Discover ranking.
10. **"Your Brand, Your Independence"**: 100% white-labeled with your custom domain, custom logo, custom brand colors, and completely isolated database ownership.

