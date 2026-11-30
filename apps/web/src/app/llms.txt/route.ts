import { NextResponse } from "next/server";
import { getSiteConfig } from "@/lib/db-queries";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { tenantPublicHref } from "@/lib/tenant-links";

export const dynamic = "force-dynamic";

export async function GET() {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig();

  const name = config.site_title || reqTenant.name || "News Portal";
  const localName = config.site_title_local || reqTenant.nameLocal || "";
  const siteUrl = reqTenant.siteUrl.replace(/\/+$/, "");
  const ph = (p: string) => `${siteUrl}${tenantPublicHref(p, reqTenant.pathPrefix)}`;
  const description =
    config.site_description ||
    config.meta_description ||
    `${name} digital news portal and daily ePaper.`;
  const contactEmail = config.contact_email || config.editorial_email || "";

  const heading = localName ? `${name} (${localName})` : name;
  const lines = [
    `# ${heading}`,
    "",
    `> ${description}`,
    "",
    "## Key Sections",
    `- Home: ${ph("/")}`,
    `- Latest News: ${ph("/latest-news-list")}`,
    `- Digital ePaper: ${ph("/epaper")}`,
    `- Videos: ${ph("/videos")}`,
    `- Weather: ${ph("/weather")}`,
    `- Mandi Prices: ${ph("/mandi-prices")}`,
    `- Gold & Silver Rates: ${ph("/gold-rate")}`,
    "",
    "## Feeds & Sitemaps",
    `- Sitemap Index: ${siteUrl}/sitemap-index.xml`,
    `- RSS / News Sitemap: ${siteUrl}/news-sitemap.xml`,
    `- Editorial Standards & Mission: ${ph("/mission")}`,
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
