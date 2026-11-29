// Public homepage. Layout is admin-editable via Page Builder (Spec #2):
// TemplateRenderer resolves the "/" URL → assigned Template → renders block tree.
// Header + Footer stay outside the template because every page on the site
// wears them; the seed-templates script (#158) populates the default homepage
// block tree that mirrors the pre-Spec-#2 layout.

// Cache control: dynamic rendering ensures changes in Admin Settings (active theme,
// homepage layout preset, breaking ticker, etc.) apply immediately upon reload.
export const dynamic = "force-dynamic";
export const revalidate = 0;

import type { Metadata } from "next";
import { headers } from "next/headers";
import { FEED_ALTERNATE_TYPES } from "@/lib/feed-alternates";
import { getTenantConfig } from "@rayalaseema/config";

const tenant = getTenantConfig();

// Self-referencing canonical on the homepage - dedupes any query-string /
// tracking-parameter variants (?utm_*, ?fbclid) Google may crawl.
// types: re-declared because this alternates object REPLACES the root
// layout's (shallow merge) - see lib/feed-alternates.ts.
export async function generateMetadata(): Promise<Metadata> {
  const headerList = await headers();
  if (headerList.get("x-is-platform-landing") === "true") {
    return {
      title: "NewsLinks.in | Multi-Tenant Digital Newsroom & e-Paper SaaS (LumioNews)",
      description:
        "Launch your own branded white-label news portal, editorial CMS, digital e-Paper studio, and BYOK cloud infrastructure in 60 seconds.",
      alternates: { canonical: "https://newslinks.in/" },
    };
  }
  return {
    alternates: {
      canonical: tenant.siteUrl,
      types: FEED_ALTERNATE_TYPES,
    },
  };
}

import { NewsLinksLandingPage } from "@/components/saas/landing-page";
import { Header } from "@/components/header";
import { SiteFooter } from "@/components/site-footer";
import { MastheadAdSlot } from "@/components/masthead-ad-slot";
import { TemplateRenderer } from "@/components/blocks/template-renderer";
import { DailyBand } from "@/components/daily-band";
import { LiveTVBanner } from "@/components/live-tv-banner";
import { getSiteConfig } from "@/lib/db-queries";
import { getMenuItems } from "@/lib/menu";
import { prisma } from "@rayalaseema/db";
import { cleanHeadline } from "@/lib/slug";

export default async function HomePage() {
  const headerList = await headers();
  const host = (headerList.get("host") || "").toLowerCase();
  const tenantSlug = headerList.get("x-tenant-slug");
  const isPlatformLanding =
    !tenantSlug &&
    (headerList.get("x-is-platform-landing") === "true" ||
      host === "newslinks.in" ||
      host === "www.newslinks.in" ||
      host === "newslink.in" ||
      host === "www.newslink.in" ||
      process.env.SERVE_LANDING_PAGE === "true");

  if (isPlatformLanding) {
    return <NewsLinksLandingPage />;
  }

  const [config, breakingRows, headerItems, mobileItems] = await Promise.all([
    getSiteConfig(tenantSlug || undefined),
    prisma.content
      .findMany({
        where: {
          type: "BREAKING_NEWS",
          status: "PUBLISHED",
          ...(tenantSlug ? { tenant: { slug: tenantSlug } } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: { id: true, title: true },
      })
      .catch((err) => {
        console.error("[HomePage] breakingNews error:", err);
        return [];
      }),
    getMenuItems("HEADER", tenantSlug || undefined).catch(() => []),
    getMenuItems("MOBILE", tenantSlug || undefined).catch(() => []),
  ]);
  const breakingNews = (breakingRows || []).map((b) => ({ id: b.id, text: cleanHeadline(b.title) }));
  const activeLayout = ((config as any).homepage_layout || (config as any).theme_template || "broadsheet").toLowerCase().trim();

  return (
    <div className="min-h-screen bg-gray-100 dark:bg-slate-950 text-gray-900 dark:text-slate-100 transition-colors">
      <Header
        config={config}
        breakingNews={breakingNews}
        headerItems={headerItems}
        mobileItems={mobileItems}
        mastheadAdSlot={<MastheadAdSlot config={config} />}
      />
      <main style={{ maxWidth: 1280, margin: "0 auto", padding: "2px 8px 0" }}>
        {/* The homepage had no <h1> at all (Bing Site Scan notice, 2026-08-10)
            - the masthead is an image and the page-builder blocks start at h2.
            Visually-hidden brand h1 gives crawlers and screen readers the page
            topic without altering the editorial layout. Standard news-site
            pattern; content matches the brand, so no hidden-text risk. */}
        <h1
          style={{
            position: "absolute",
            width: 1,
            height: 1,
            padding: 0,
            margin: -1,
            overflow: "hidden",
            clip: "rect(0 0 0 0)",
            whiteSpace: "nowrap",
            border: 0,
          }}
        >
          {config.site_title_local
            ? `${config.site_title_local} - ${config.site_title || tenant.name}`
            : config.site_title || (tenant.nameLocal ? `${tenant.nameLocal} - ${tenant.name}` : tenant.name)}
        </h1>
        {activeLayout === "video_hub" && config.live_tv_enabled !== "false" && (
          <LiveTVBanner
            videoId={(config as any).live_tv_youtube_id || "5qap5aO4i9A"}
            title={(config as any).live_tv_title || `${config.site_title || tenant.name || "News"} 24×7 Live News`}
          />
        )}
        <TemplateRenderer urlPath="/" />
        {/* Render DailyBand for broadsheet & hyperlocal presets */}
        {(activeLayout === "broadsheet" || activeLayout === "hyperlocal") && (
          <DailyBand />
        )}
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
