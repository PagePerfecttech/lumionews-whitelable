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
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";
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

export async function generateMetadata(): Promise<Metadata> {
  const reqTenant = await resolveRequestTenant();
  if (reqTenant.isPlatformHost && !reqTenant.tenantId) {
    return {
      title: "NewsLinks.in | Multi-Tenant Digital Newsroom & e-Paper SaaS (LumioNews)",
      description:
        "Launch your own branded white-label news portal, editorial CMS, digital e-Paper studio, and BYOK cloud infrastructure in 60 seconds.",
      alternates: { canonical: "https://newslinks.in/" },
    };
  }

  const brand = reqTenant.nameLocal || reqTenant.name || "NewsLinks";
  return {
    title: brand,
    alternates: {
      canonical: reqTenant.siteUrl,
      types: FEED_ALTERNATE_TYPES,
    },
    openGraph: {
      title: brand,
      url: reqTenant.siteUrl,
      siteName: brand,
    },
  };
}

export default async function HomePage() {
  const reqTenant = await resolveRequestTenant();
  const headerList = await headers();
  const host = (headerList.get("host") || "").toLowerCase();

  const isPlatformLanding =
    reqTenant.isPlatformHost &&
    !reqTenant.tenantId &&
    (headerList.get("x-is-platform-landing") === "true" ||
      host === "newslinks.in" ||
      host === "www.newslinks.in" ||
      host === "newslink.in" ||
      host === "www.newslink.in" ||
      process.env.SERVE_LANDING_PAGE === "true");

  if (isPlatformLanding) {
    return <NewsLinksLandingPage />;
  }

  const tenantSlug = reqTenant.slug || undefined;
  const tWhere = getTenantContentWhere(reqTenant);

  const [config, breakingRows, headerItems, mobileItems] = await Promise.all([
    getSiteConfig(tenantSlug),
    prisma.content
      .findMany({
        where: {
          type: "BREAKING_NEWS",
          status: "PUBLISHED",
          ...tWhere,
        },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: { id: true, title: true },
      })
      .catch((err) => {
        console.error("[HomePage] breakingNews error:", err);
        return [];
      }),
    getMenuItems("HEADER", tenantSlug).catch(() => []),
    getMenuItems("MOBILE", tenantSlug).catch(() => []),
  ]);
  const breakingNews = (breakingRows || []).map((b) => ({ id: b.id, text: cleanHeadline(b.title) }));
  const activeLayout = ((config as any).homepage_layout || (config as any).theme_template || "broadsheet").toLowerCase().trim();
  const brandDisplay = reqTenant.nameLocal
    ? `${reqTenant.nameLocal} - ${reqTenant.name || config.site_title || "News"}`
    : reqTenant.name || config.site_title || "News";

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
        {/* Visually-hidden brand h1 gives crawlers and screen readers the page topic without altering editorial layout */}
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
            ? `${config.site_title_local} - ${config.site_title || brandDisplay}`
            : brandDisplay}
        </h1>
        {activeLayout === "video_hub" && config.live_tv_enabled !== "false" && (
          <LiveTVBanner
            videoId={(config as any).live_tv_youtube_id || "5qap5aO4i9A"}
            title={(config as any).live_tv_title || `${brandDisplay} 24×7 Live News`}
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
