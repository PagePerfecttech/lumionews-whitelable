// /editorial-standards public page. Dynamically driven by SiteConfig.

import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getSiteConfig } from "@/lib/db-queries";
import { buildBreadcrumbListSchema, stringifyJsonLd } from "@rayalaseema/seo-schema";
import { resolveRequestTenant, tenantCanonicalUrl } from "@/lib/request-tenant";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = config.site_title || config.publisher_brand_name || reqTenant.name || "News Portal";
  const brandLocal = config.site_title_local || reqTenant.nameLocal || brand;
  return {
    title: `Editorial Standards | ${brandLocal}`,
    description: `Editorial guidelines, verification practices, fact-checking rules, and corrections policy of ${brand}.`,
    alternates: { canonical: tenantCanonicalUrl(reqTenant, "/editorial-standards") },
  };
}

export default async function EditorialStandardsPage() {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = config.site_title || config.publisher_brand_name || reqTenant.name || "News Portal";
  const siteUrl = reqTenant.siteUrl;

  const ld = buildBreadcrumbListSchema({
    items: [{ name: "Home", url: siteUrl }, { name: "Editorial Standards" }],
  });

  return (
    <div className="min-h-screen bg-gray-50">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: stringifyJsonLd(ld) }} />
      <SiteHeader config={config} />
      <main style={{ maxWidth: 800, margin: "0 auto", padding: "40px 16px" }}>
        <h1 style={{ fontSize: 32, fontWeight: 900, marginBottom: 6, color: "#111" }}>Editorial Standards</h1>
        <p style={{ fontSize: 13, color: "#888", marginBottom: 24 }}>Code of ethics and newsroom guidelines for {brand}</p>

        {config.page_editorial_standards ? (
          <div className="article-body" style={{ fontSize: 16, lineHeight: 1.85, color: "#333", whiteSpace: "pre-line" }}>
            {config.page_editorial_standards}
          </div>
        ) : (
          <div className="article-body" style={{ fontSize: 16, lineHeight: 1.85, color: "#333" }}>
            <p>
              These standards describe the practices our reporters and editors follow when sourcing, writing, and
              publishing news. They are intended to make our editorial judgement visible and our reporting trustworthy.
            </p>

            <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Fact-checking &amp; Verification</h2>
            <p>
              Before publication, every article is checked against source documents, official records, or firsthand accounts. Names,
              titles, dates, statistics, and direct quotes are verified independently.
            </p>

            <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Attribution &amp; Sourcing</h2>
            <p>
              Every claim that is not public knowledge carries clear attribution. We avoid unattributed gossip or anonymous claims
              that cannot be substantiated.
            </p>

            <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Independence &amp; Corrections</h2>
            <p>
              Advertisers and commercial sponsors have zero influence over editorial coverage. When factual errors occur,
              corrections are made transparently.
            </p>
          </div>
        )}
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
