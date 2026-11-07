// Spec #4 C5 (#208) - /diversity-policy.

export const dynamic = "force-dynamic";
export const revalidate = 0;

import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getSiteConfig } from "@/lib/db-queries";
import { getTenantConfig } from "@rayalaseema/config";
import { buildBreadcrumbListSchema, stringifyJsonLd } from "@rayalaseema/seo-schema";

export async function generateMetadata(): Promise<Metadata> {
  const config = await getSiteConfig();
  const tenant = getTenantConfig();
  const brand = config.site_title || config.publisher_brand_name || tenant.name;
  const brandLocal = config.site_title_local || tenant.nameLocal || brand;
  return {
    title: `Diversity Policy | ${brandLocal}`,
    description: `${brand} diversity policy - coverage diversity, hiring practices, and our commitment to fair representation.`,
    alternates: { canonical: "/diversity-policy" },
  };
}

export default async function DiversityPolicyPage() {
  const config = await getSiteConfig();
  const tenant = getTenantConfig();
  const brand = config.site_title || config.publisher_brand_name || tenant.name;
  const brandLocal = config.site_title_local || tenant.nameLocal || brand;
  const siteUrl = tenant.siteUrl || "https://example.com";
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
            {brand} ({brandLocal}) is committed to representing the full breadth of the regions we cover ({coverageArea}) across
            geography, gender, caste, religion, language, and economic background.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Coverage diversity</h2>
          <p>
            We track our coverage across districts and constituencies to ensure no area is systematically
            under-reported. Hyper-local stories - village panchayats, mandal-level disputes, single-school issues -
            sit alongside district and state coverage. We publish news in Telugu by default with English summaries
            so all readers can follow stories.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Source diversity</h2>
          <p>
            When reporting on policy, politics, business, or community issues, we aim for source diversity that
            reflects the people affected. We push back against all-male source lists, single-caste source lists,
            and English-medium-only expert lists. Reporters log source demographics weekly so editors can spot
            patterns.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Hiring</h2>
          <p>
            Job postings are open to candidates regardless of gender, caste, religion, mother tongue, or
            disability. We actively seek reporters from diverse districts and reporters who can report from rural
            and tribal areas. Internship and reporter-trainee programmes prioritise first-generation journalists.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Language and accessibility</h2>
          <p>
            Articles use plain Telugu accessible to readers across education levels. We avoid English jargon where
            a Telugu word exists; we explain technical terms on first use. Our site supports screen-reader
            navigation and respects users who reduce motion or increase contrast in their browser.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Coverage of marginalised groups</h2>
          <p>
            Coverage of Dalit, Adivasi, religious-minority, gender-minority, and disabled communities is anchored in
            the lives and voices of those communities, not in second-hand commentary. We report on routine community
            life, not only when crisis or violence makes a story unavoidable.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Annual review</h2>
          <p>
            The editorial team reviews coverage and hiring patterns annually. Findings - including where we fell
            short - are summarised in an editorial assessment.
          </p>
        </div>
        )}
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
