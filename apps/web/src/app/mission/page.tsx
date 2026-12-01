// /mission - Public transparency page. Dynamically driven by SiteConfig.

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
    title: `Our Mission | ${brandLocal}`,
    description: `Why ${brand} (${brandLocal}) exists - our editorial mission, community commitment, and independent journalism values.`,
    alternates: { canonical: tenantCanonicalUrl(reqTenant, "/mission") },
  };
}

export default async function MissionPage() {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = config.site_title || config.publisher_brand_name || reqTenant.name || "News Portal";
  const brandLocal = config.site_title_local || reqTenant.nameLocal || brand;
  const coverageArea =
    config.coverage_area ||
    "ప్రాంతీయ, జాతీయ మరియు అంతర్జాతీయ వార్తలు";
  const siteUrl = reqTenant.siteUrl;

  const ld = buildBreadcrumbListSchema({
    items: [{ name: "Home", url: siteUrl }, { name: "Our Mission" }],
  });

  return (
    <div className="min-h-screen bg-gray-50">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: stringifyJsonLd(ld) }} />
      <SiteHeader config={config} />
      <main style={{ maxWidth: 800, margin: "0 auto", padding: "40px 16px" }}>
        <h1 style={{ fontSize: 32, fontWeight: 900, marginBottom: 6, color: "#111" }}>Our Mission</h1>
        <p style={{ fontSize: 13, color: "#888", marginBottom: 24 }}>{brandLocal} - Why we exist</p>

        {config.page_mission ? (
          <div className="article-body" style={{ fontSize: 16, lineHeight: 1.85, color: "#333", whiteSpace: "pre-line" }}>
            {config.page_mission}
          </div>
        ) : (
          <div className="article-body" style={{ fontSize: 16, lineHeight: 1.85, color: "#333" }}>
            <p>
              <strong>{brandLocal}</strong> ({brand}) was founded to provide transparent, accurate, and
              community-grounded reporting. We believe journalism is a vital public trust that empowers citizens
              with truth, fosters civic accountability, and amplifies the voices of everyday people.
            </p>

            <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>What we do</h2>
            <p>
              We cover {coverageArea} with dedication — publishing field-level investigation, constituency reports,
              agriculture and market prices, youth and civic concerns, culture, sports, and breaking developments
              with urgency and verification.
            </p>

            <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Local language commitment</h2>
            <p>
              Language shapes community identity. We are committed to high-quality Telugu journalism that respects
              regional context, preserves cultural dignity, and makes news accessible to every citizen.
            </p>
          </div>
        )}
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
