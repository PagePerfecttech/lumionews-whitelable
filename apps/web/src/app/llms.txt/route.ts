import { NextResponse } from "next/server";
import { getTenantConfig } from "@rayalaseema/config";
import { getSiteConfig } from "@/lib/db-queries";

export const dynamic = "force-dynamic";

export async function GET() {
  const tenant = getTenantConfig();
  const config = await getSiteConfig();

  const name = config.site_title || tenant.name || "News Portal";
  const localName = config.site_title_local || tenant.nameLocal || "";
  const siteUrl = (process.env.SITE_URL || tenant.siteUrl || "https://example.com").replace(/\/+$/, "");
  const description =
    config.site_description ||
    config.meta_description ||
    tenant.tagline ||
    `${name} digital news portal and daily ePaper.`;
  const contactEmail = config.contact_email || tenant.organization.contactEmail || "";

  const heading = localName ? `${name} (${localName})` : name;
  const lines = [
    `# ${heading}`,
    "",
    `> ${description}`,
    "",
    "## Key Sections",
    `- Home: ${siteUrl}/`,
    `- Latest News: ${siteUrl}/latest-news-list`,
    `- Digital ePaper: ${siteUrl}/epaper`,
    `- Videos: ${siteUrl}/videos`,
    `- Weather: ${siteUrl}/weather`,
    `- Mandi Prices: ${siteUrl}/mandi-prices`,
    `- Gold & Silver Rates: ${siteUrl}/gold-rate`,
    "",
    "## Feeds & Sitemaps",
    `- Sitemap Index: ${siteUrl}/sitemap-index.xml`,
    `- RSS / News Sitemap: ${siteUrl}/news-sitemap.xml`,
    `- Editorial Standards & Mission: ${siteUrl}/mission`,
    ...(contactEmail ? ["", "## Contact", `- Editorial Desk: ${contactEmail}`] : []),
    "",
  ];

  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
