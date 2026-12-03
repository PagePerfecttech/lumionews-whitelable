import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import Script from "next/script";
import { UtilityTicker } from "@/components/utility-ticker";
import { getSiteConfig } from "@/lib/db-queries";
import { buildNewsMediaOrganizationSchema, stringifyJsonLd } from "@rayalaseema/seo-schema";
import { getTenantConfig } from "@rayalaseema/config";
import { DeferredFooterClients } from "@/components/deferred-footer-clients";
import { MobileAnchorSlot } from "@/components/mobile-anchor-slot";
import { DeferredAnalytics } from "@/components/deferred-analytics";
import "./globals.css";
import { Geist, Noto_Sans_Telugu, Anek_Telugu } from "next/font/google";
import { cn } from "@/lib/utils";
import { LiveTVPlayer } from "@/components/live-tv-player";

// Spec #4 E5 (#224) - fonts via next/font/google. Self-hosts the woff2
// files at build time so:
//   - No render-blocking external request to fonts.googleapis.com
//   - Automatic subset to Telugu + Latin glyphs only (smaller payload)
//   - display: swap by default - avoids FOIT on Telugu text
// Replaces the <link href="fonts.googleapis.com/..."> tag previously in
// <head>.
const geist = Geist({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
// Body font - Noto Sans Telugu. Exposed under a DEDICATED variable name
// (--font-noto-telugu, not --font-telugu-body) so the next/font self-hosted
// family is the single source of truth; globals.css then maps the semantic
// --font-telugu-body token onto it. (Previously both next/font AND globals.css
// defined --font-telugu-body, and the literal-string version silently shadowed
// the real self-hosted font.)
// preload:false is the load-bearing setting on both Telugu fonts, so the
// reasoning in full: these are variable fonts (next/font collapses any weight
// list to the same variable file - removing the weight array changed no
// hashes), and the Telugu subsets are inherently heavy: 136 KB Noto + 120 KB
// Anek + latins = 359 KB. As <head> preloads they were fetched at highest
// priority in the same window as the 14 KB LCP hero image - on Lighthouse's
// 1.6 Mbps mobile profile that is ~1.8 s of bandwidth ahead of the hero, and
// PSI's "resource load delay" phase showed exactly that.
//
// Unpreloaded, the fonts are requested when CSS resolves them - still early,
// but no longer ahead of the hero. display:swap paints text immediately in
// the fallback, and the swap is near-invisible for most readers because
// Android ships Noto Sans Telugu as its system Telugu font: the fallback and
// the webfont are the same design.
const notoTelugu = Noto_Sans_Telugu({
  subsets: ["telugu", "latin"],
  variable: "--font-noto-telugu",
  display: "swap",
  preload: false,
});

// Original newspaper headline typography: Anek Telugu variable font with bold weights
const anekTelugu = Anek_Telugu({
  subsets: ["telugu", "latin"],
  variable: "--font-anek-telugu",
  display: "swap",
  preload: false,
});

import { resolveRequestTenant } from "@/lib/request-tenant";

const tenant = getTenantConfig();

export const viewport: Viewport = {
  themeColor: tenant.theme.themeColor,
};

export async function generateMetadata(): Promise<Metadata> {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const name = reqTenant.name || config.site_title || tenant.name;
  const nameLocal = reqTenant.nameLocal || config.site_title_local || tenant.nameLocal;
  const tagline = config.site_tagline || (config.site_title ? `${config.site_title} - 24x7 Digital News` : tenant.tagline);
  const taglineLocal = config.site_tagline_local || (nameLocal ? `${nameLocal} - తాజా వార్తలు` : tenant.taglineLocal);
  const desc = config.site_description || `${name} - ${taglineLocal}. ${tenant.description}`;
  const faviconUrl = (config as any)?.favicon_url || reqTenant.logoUrl || tenant.assets?.faviconUrl || "/favicon.ico";
  const ogImg = (config as any)?.og_image_url || (config as any)?.logo_url || reqTenant.logoUrl || tenant.assets?.ogImageUrl || "/opengraph-image.png";

  let metadataBaseUrl: URL;
  try {
    const rawCandidate = reqTenant.siteUrl || config.site_url || "http://localhost:3000";
    const candidate = String(rawCandidate || "").trim();
    const validUrl = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
    metadataBaseUrl = new URL(validUrl);
  } catch {
    metadataBaseUrl = new URL("http://localhost:3000");
  }

  return {
    metadataBase: metadataBaseUrl,
    title: {
      default: `${tagline} | ${taglineLocal}`,
      template: `%s | ${name}`,
    },
    description: desc,
    manifest: "/manifest.json",
    icons: {
      icon: faviconUrl === "/favicon.ico"
        ? [{ url: "/favicon.ico", sizes: "any" }]
        : [{ url: faviconUrl }],
      shortcut: [faviconUrl],
      apple: [
        { url: faviconUrl },
      ],
    },
    alternates: {
      types: {
        "application/rss+xml": [
          { url: "/rss/all.xml", title: `${name} - అన్ని వార్తలు` },
        ],
      },
    },
    robots: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    keywords: config.meta_keywords ? config.meta_keywords.split(",").map((s) => s.trim()) : tenant.keywords,
    openGraph: {
      title: `${tagline} | ${taglineLocal}`,
      description: desc,
      type: "website",
      locale: tenant.locale.localeRegion,
      siteName: name,
      images: [{ url: ogImg }],
    },
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const headerList = await headers();
  const currentPath = headerList.get("x-pathname") || "";
  const host = (headerList.get("host") || "").toLowerCase().split(":")[0];
  const tenantSlug = headerList.get("x-tenant-slug");
  const isPlatformDomain =
    !tenantSlug &&
    ["newslinks.in", "www.newslinks.in", "newslink.in", "www.newslink.in"].includes(host);
  const isPlatformLanding = headerList.get("x-is-platform-landing") === "true" || isPlatformDomain;
  const isBackstageRoute =
    isPlatformLanding ||
    /^\/(?:[^/]+\/)?admin(?:\/|$)/.test(currentPath) ||
    currentPath.startsWith("/superadmin") ||
    currentPath.startsWith("/setup") ||
    currentPath.startsWith("/install");

  const reqTenant = await resolveRequestTenant();
  const config = isPlatformLanding ? {} : await getSiteConfig(reqTenant.slug || tenantSlug || undefined);
  const gaId = config.google_analytics_id;
  const rawAdsenseId = config.google_adsense_id || config.google_adsense_client || "";
  const localAdsenseId =
    !isBackstageRoute && (config.adsense_enabled === "true" || Boolean(rawAdsenseId)) ? rawAdsenseId : "";

  // Check for SaaS Network global AdSense ONLY on publisher sites (never on platform landing/admin)
  let adsenseId = localAdsenseId;
  if (!adsenseId && !isBackstageRoute) {
    try {
      const { getSaaSAdsConfig } = await import("@/lib/saas-ads");
      const saasConfig = await getSaaSAdsConfig();
      if (saasConfig.enabled && saasConfig.globalAdSense?.enabled && saasConfig.globalAdSense.publisherId) {
        adsenseId = saasConfig.globalAdSense.publisherId;
      }
    } catch { }
  }
  const gtmId = config.google_tag_manager_id;
  // Spec #4 H3 (#236) - Bing Webmaster verification meta tag.
  const googleVerify = config.google_site_verification || (!tenantSlug ? (process.env.GOOGLE_SITE_VERIFICATION || process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION) : undefined);
  const bingVerify = config.bing_webmaster_id;
  // Spec #4 H5 (#238) - Microsoft Clarity heatmap + session replay.
  const clarityId = config.clarity_project_id;

  // NewsMediaOrganization JSON-LD (Spec #4 B2 #198). Fields source from
  // SiteConfig - empty values fall through to undefined and get stripped by
  // stringifyJsonLd. Editorial-policy URLs point at C-phase trust pages;
  // they 404 until those land (#205 ethics, #206 corrections, #207 editorial-
  // standards, #208 diversity, #211 ownership).
  let siteUrl = reqTenant.siteUrl || config.site_url || "http://localhost:3000";
  if (!/^https?:\/\//i.test(siteUrl)) {
    siteUrl = `https://${siteUrl}`;
  }
  siteUrl = siteUrl.replace(/\/+$/, "");

  const sameAs = [
    config.facebook_url || tenant.organization.socialLinks.facebook,
    config.twitter_url || tenant.organization.socialLinks.twitter,
    config.youtube_url || tenant.organization.socialLinks.youtube,
    config.instagram_url || tenant.organization.socialLinks.instagram,
    config.threads_url || tenant.organization.socialLinks.threads,
    config.linkedin_url || tenant.organization.socialLinks.linkedin,
    config.whatsapp_channel_url || tenant.organization.socialLinks.whatsappChannel,
  ].filter((u): u is string => Boolean(u));
  const orgLogoPath = config.logo_url || tenant.assets.logoLightUrl || "/logo.png";
  const orgAddr = tenant.organization.address;
  const orgLd = buildNewsMediaOrganizationSchema({
    publisher: {
      siteUrl,
      publicationName: config.site_title || tenant.name,
      publicationNameTe: config.site_title_local || tenant.organization.publisherNameLocal,
      logoUrl: orgLogoPath.startsWith("http")
        ? orgLogoPath
        : `${siteUrl}${orgLogoPath.startsWith("/") ? "" : "/"}${orgLogoPath}`,
    },
    disambiguatingDescription: config.site_description || tenant.organization.disambiguatingDescription,
    sameAs,
    contactPoint: (config.contact_email || config.contact_phone || tenant.organization.contactEmail || tenant.organization.contactPhone)
      ? {
        email: config.contact_email || tenant.organization.contactEmail,
        phone: config.contact_phone || tenant.organization.contactPhone,
        contactType: "editorial",
      }
      : undefined,
    address: (config.contact_address || orgAddr?.streetAddress)
      ? {
        streetAddress: config.contact_address || orgAddr?.streetAddress || "",
        locality: config.contact_city || orgAddr?.locality || "",
        postalCode: config.contact_postal_code || orgAddr?.postalCode || "",
        country: orgAddr?.country || "IN",
        region: config.contact_state || orgAddr?.region || "",
      }
      : undefined,
    foundingDate: config.founding_date || undefined,
    policies: {
      ethicsPolicy: `${siteUrl}/ethics-policy`,
      correctionsPolicy: `${siteUrl}/corrections-policy`,
      editorialStandards: `${siteUrl}/editorial-standards`,
      diversityPolicy: `${siteUrl}/diversity-policy`,
      ownershipFundingInfo: `${siteUrl}/ownership`,
      verificationFactCheckingPolicy: `${siteUrl}/editorial-standards`,
    },
  });
  function shadeColor(color: string, percent: number): string {
    if (!color || !color.startsWith("#")) return "#991B1B";
    let hex = color.slice(1);
    if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
    const num = parseInt(hex, 16);
    if (isNaN(num)) return "#991B1B";
    const amt = Math.round(2.55 * percent);
    const R = Math.max(0, Math.min(255, (num >> 16) + amt));
    const G = Math.max(0, Math.min(255, ((num >> 8) & 0x00ff) + amt));
    const B = Math.max(0, Math.min(255, (num & 0x0000ff) + amt));
    return `#${((1 << 24) + (R << 16) + (G << 8) + B).toString(16).slice(1)}`;
  }

  const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
  const rawBrand = String(config.brand_color || (tenant.theme as any).brandColor || (tenant.theme as any).primary || "#C41E3A").trim();
  const brandColor = HEX_RE.test(rawBrand) ? rawBrand : "#C41E3A";
  const rawBrandDark = String(config.brand_color_dark || "").trim();
  const brandDark = HEX_RE.test(rawBrandDark) ? rawBrandDark : shadeColor(brandColor, -22);
  const brandSoft = `${brandColor}18`;
  const faviconUrl = (config as any)?.favicon_url || tenant.assets?.faviconUrl || "/favicon.ico";

  return (
    <html lang="te" className={cn("font-sans", geist.variable, notoTelugu.variable, anekTelugu.variable)} suppressHydrationWarning>
      <head>
        {/* #region patchstack (managed by patchstack-connect — do not edit) */}
        {process.env.NODE_ENV === 'production' && (
          <script
            data-patchstack-build="true"
            dangerouslySetInnerHTML={{ __html: 'window.__PATCHSTACK_PROD__=true;window.__PATCHSTACK_BUILD__="ed3e3551d679";' }}
          />
        )}
        {/* #endregion patchstack */}


        {/* Dynamic Favicon */}
        <link rel="icon" href={faviconUrl} sizes="any" />
        <link rel="apple-touch-icon" href={faviconUrl} />

        {/* Dynamic White-Label Brand Color Tokens */}
        <style
          id="tenant-brand-tokens"
          dangerouslySetInnerHTML={{
            __html: `
              :root {
                --brand: ${brandColor} !important;
                --color-brand: ${brandColor} !important;
                --brand-dark: ${brandDark} !important;
                --color-brand-dark: ${brandDark} !important;
                --color-brand-darker: ${brandDark} !important;
                --brand-soft: ${brandSoft} !important;
                --color-brand-bg: ${brandSoft} !important;
                --brand-on: #FFFFFF !important;
                --primary: ${brandColor} !important;
                --color-primary: ${brandColor} !important;
                --primary-foreground: #ffffff !important;
                --color-primary-foreground: #ffffff !important;
                --ring: ${brandColor} !important;
                --color-ring: ${brandColor} !important;
                --color-primary-500: ${brandColor} !important;
                --color-primary-600: ${brandDark} !important;
                --bullet-color: ${brandColor} !important;
                --nav-bg: linear-gradient(180deg, ${brandColor} 0%, ${brandDark} 100%) !important;
                --nav-tab-bg: ${brandDark} !important;
                --tab-bg: ${brandDark} !important;
              }
            `,
          }}
        />
        {/* Force Light Mode - clear any previously persisted dark class */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{document.documentElement.classList.remove('dark');localStorage.removeItem('theme');}catch(e){}`,
          }}
        />
        {/* No preconnects, deliberately. The ones that used to sit here
            (blob storage, i.ytimg.com) date from when the browser fetched
            images from those origins directly. Every image now routes through
            /_next/image on our own origin, so the browser never opens those
            connections - PSI flags both as "unused preconnect", which wastes
            connection setup on phones. If a direct-to-origin image ever comes
            back, re-add the matching preconnect with it. */}
        {googleVerify && <meta name="google-site-verification" content={googleVerify} />}
        {bingVerify && <meta name="msvalidate.01" content={bingVerify} />}
        {/* JSON-LD structured data - search-engine metadata. A PLAIN
            <script type="application/ld+json"> is the App Router pattern for
            structured data: it's crawler-read DATA, not executable JS, so it
            renders straight into <head>. next/script's beforeInteractive is
            meant for real scripts and triggers React's "script tag while
            rendering a component" warning here. (Same pattern as article-view.) */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: stringifyJsonLd(orgLd) }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.__SITE_LOGO__ = ${JSON.stringify((config as any)?.logo_url || (config as any)?.footer_logo_url || "/placeholder-news.svg").replace(/</g, "\\u003c")};`,
          }}
        />
      </head>
      <body className="font-telugu antialiased" data-template={(config as any).theme_template || (config as any).homepage_layout || "broadsheet"} suppressHydrationWarning>
        {/* Google Tag Manager (noscript) - must be immediately after <body> */}
        {gtmId && (
          <noscript>
            <iframe
              src={`https://www.googletagmanager.com/ns.html?id=${gtmId}`}
              height="0"
              width="0"
              style={{ display: "none", visibility: "hidden" }}
            />
          </noscript>
        )}

        {/* Analytics + ads loaded via next/script so they survive client
            navigations and respect Next's loading strategies (and don't
            trip React 19's "raw <script> in component" warning). */}
        {/* AdSense main script deferred to lazyOnload - kicked off
          when the browser is idle after page load, NOT before LCP.
          AdSense verification needs the script tag to appear in the
          SSR HTML, which next/script lazyOnload still satisfies (the
          tag renders in <body>; the crawler reads it). PSI flagged
          beforeInteractive as the single biggest LCP blocker. */}
        {adsenseId && (
          <Script
            id="adsense"
            async
            strategy="lazyOnload"
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseId}`}
            crossOrigin="anonymous"
          />
        )}
        {/* GTM + Clarity load on the reader's first interaction, not on page
            load. lazyOnload still ran them inside the Lighthouse trace, where
            GTM alone cost 485 ms of blocking time - most of a 1,270 ms TBT.
            See DeferredAnalytics for the trade-off. */}
        <DeferredAnalytics gtmId={gtmId} clarityId={clarityId} />
        {/* Direct GA4 gtag.js loader removed (was 157 KB second copy
          of the tag-manager runtime). GTM container above already
          fires GA4 page_view via the GA4 tag configured in the GTM
          dashboard - having both was duplicate work. Falls back to
          the standalone gtag flow if GTM isn't set but GA is. */}
        {gaId && /^[A-Za-z0-9_-]{4,32}$/.test(gaId) && !gtmId && (
          <>
            <Script
              id="ga-loader"
              strategy="lazyOnload"
              src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`}
            />
            <Script id="ga-init" strategy="lazyOnload">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config',${JSON.stringify(gaId)});`}
            </Script>
          </>
        )}
        {children}
        {!isBackstageRoute && (
          <>
            {(config as any).live_tv_enabled !== "false" && (
              <LiveTVPlayer
                initialVideoId={(config as any).live_tv_youtube_id || "5qap5aO4i9A"}
                channelTitle={(config as any).live_tv_title || `${config.site_title || tenant.name || "News"} Live TV`}
              />
            )}
            {/* Idle-mounted floats (WhatsApp icon, web-vitals reporter,
                push-notifications, SW register). DeferredFooterClients
                holds them until requestIdleCallback fires so their script
                evaluation stays off the LCP critical path. */}
            <DeferredFooterClients />
            {/* Sticky bottom anchor ad - md:hidden inside the component so it
                only shows on phones. Highest-revenue mobile slot per IAB data. */}
            <MobileAnchorSlot config={config as Record<string, string>} />
          </>
        )}

      </body>
    </html>
  );
}
