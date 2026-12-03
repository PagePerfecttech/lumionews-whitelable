
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
// E4 (#223) - 5-min ISR matches Cache-Control header.

export const dynamic = "force-dynamic";

import { prisma } from "@rayalaseema/db";
import { articleHref } from "@/lib/article-href";
import { getSiteConfig } from "@/lib/db-queries";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";

function escXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function cdata(s: string): string {
  return `<![CDATA[${s.replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
}

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any));
  const siteUrl = reqTenant.tenantId ? reqTenant.siteUrl : (config.site_url || "https://newslinks.in");
  const brand = reqTenant.name || config.site_title || "News";
  const desc = config.site_description || "Latest Telugu News";

  const articles = reqTenant.isPlatformHost
    ? []
    : await prisma.content.findMany({
      where: {
        type: "ARTICLE",
        status: "PUBLISHED",
        deletedAt: null,
        indexTier: { not: "BRIEF" },
        ...getTenantContentWhere(reqTenant),
      },
      select: {
        id: true, slug: true, title: true, summary: true, publishedAt: true,
        category: { select: { slug: true } },
        constituency: { select: { slug: true, district: { select: { slug: true } } } },
      },
      orderBy: { publishedAt: "desc" },
      take: 50,
    });

  const now = new Date().toUTCString();
  const items = articles.map((a) => {
    const link = `${siteUrl}${articleHref(a)}`;
    const pub = (a.publishedAt || new Date()).toUTCString();
    return `    <item>
      <title>${escXml(a.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${pub}</pubDate>
      <description>${cdata(a.summary || a.title)}</description>
    </item>`;
  }).join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escXml(brand)} - All news</title>
    <link>${siteUrl}</link>
    <atom:link href="${siteUrl}/rss/all.xml" rel="self" type="application/rss+xml" />
    <atom:link href="https://pubsubhubbub.appspot.com/" rel="hub" />
    <description>${escXml(desc)}</description>
    <language>te</language>
    <lastBuildDate>${now}</lastBuildDate>
${items}
  </channel>
</rss>`;

  return screenPatchstackResponse((new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=300",
      Vary: "Host, x-tenant-slug, x-tenant-custom-domain",
    },
  })), psRequest, psProtection);
}
