// Spec #4 C5 (#208) - /diversity-policy.

export const dynamic = "force-dynamic";
export const revalidate = 0;

import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getSiteConfig } from "@/lib/db-queries";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { buildBreadcrumbListSchema, stringifyJsonLd } from "@rayalaseema/seo-schema";

export async function generateMetadata(): Promise<Metadata> {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any));
  const brand = reqTenant.name || config.site_title || "NewsLinks";
  const brandLocal = reqTenant.nameLocal || config.site_title_local || brand;
  const canonical = `${reqTenant.siteUrl}/diversity-policy`;
  return {
    title: `Diversity Policy | ${brandLocal}`,
    description: `${brand} diversity policy - coverage diversity, hiring practices, and our commitment to fair representation.`,
    alternates: { canonical },
  };
}

export default async function DiversityPolicyPage() {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any));
  const brand = reqTenant.name || config.site_title || "NewsLinks";
  const brandLocal = reqTenant.nameLocal || config.site_title_local || brand;
  const siteUrl = reqTenant.siteUrl;
  const coverageArea = config.coverage_area || "ఆంధ్రప్రదేశ్, తెలంగాణ మరియు దేశవ్యాప్త ప్రాంతాలు";

  const ld = buildBreadcrumbListSchema({
    items: [{ name: "Home", url: siteUrl }, { name: "Diversity Policy" }],
  });

  return (
    <div className="min-h-screen bg-gray-50">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: stringifyJsonLd(ld) }} />
      <SiteHeader config={config} />
      <main style={{ maxWidth: 800, margin: "0 auto", padding: "40px 16px" }}>
        <h1 style={{ fontSize: 32, fontWeight: 900, marginBottom: 6, color: "#111" }}>Diversity Policy</h1>
        <p style={{ fontSize: 13, color: "#888", marginBottom: 24 }}>Last reviewed: {new Date().getFullYear()}</p>

        {config.page_diversity_policy ? (
          <div className="article-body" style={{ fontSize: 16, lineHeight: 1.85, color: "#333", whiteSpace: "pre-line" }}>
            {config.page_diversity_policy}
          </div>
        ) : (
          <div className="article-body" style={{ fontSize: 16, lineHeight: 1.85, color: "#333" }}>
          <p>
            {brand} ({brandLocal}) believes credible journalism must reflect the full breadth of the communities it
            covers. Covering {coverageArea} requires voices from every mandal, community, and background.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Staff composition</h2>
          <p>
            We actively seek reporters and contributors from across our coverage area, with particular emphasis on
            rural mandals, underserved communities, and women journalists in field reporting roles.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Sourcing diversity</h2>
          <p>
            Our journalists are required to consult diverse sources for every story where applicable - speaking not
            only to official spokespeople but to citizens directly affected by policy, business, and administrative
            decisions.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Language & accessibility</h2>
          <p>
            We publish in accessible, natural Telugu that respects regional dialects and idioms across our districts,
            avoiding artificial administrative jargon so news remains truly democratic.
          </p>
        </div>
        )}
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
