export const dynamic = "force-dynamic";
export const revalidate = 0;

import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getSiteConfig } from "@/lib/db-queries";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const config = await getSiteConfig();
  const brand = config.site_title || config.publisher_brand_name || "News Portal";
  return {
    title: `Terms of Service | ${brand}`,
    description: `Terms of use for ${brand} - content licensing, acceptable use, comments policy and user responsibilities.`,
    alternates: { canonical: "/terms" },
  };
}

export default async function TermsPage() {
  const config = await getSiteConfig();
  const brand = config.site_title || config.publisher_brand_name || "News Portal";
  const legal = config.publisher_legal_name || brand;
  const contactEmail = config.contact_email || config.editorial_email || "legal@example.com";

  return (
    <div className="min-h-screen bg-gray-50">
      <SiteHeader config={config} />
      <main style={{ maxWidth: 800, margin: "0 auto", padding: "40px 16px" }}>
        <h1 style={{ fontSize: 28, fontWeight: 800, marginBottom: 24, color: "#111" }}>Terms of Service</h1>

        {config.page_terms ? (
          <div className="article-body" style={{ fontSize: 15, lineHeight: 1.8, color: "#333", whiteSpace: "pre-line" }}>
            {config.page_terms}
          </div>
        ) : (
          <div className="article-body" style={{ fontSize: 15, lineHeight: 1.8, color: "#333" }}>
            <p><strong>Last Updated:</strong> 2026</p>

            <h2>1. Acceptance of Terms</h2>
            <p>
              By accessing and using {brand} (operated by {legal}), you accept and agree to be bound by these Terms of Service.
            </p>

            <h2>2. Content Usage &amp; Copyright</h2>
            <ul>
              <li>All editorial content, reports, photographs, and layouts on this website are protected by copyright.</li>
              <li>You may share articles across social media platforms using the direct share links.</li>
              <li>Reproducing, copying, or scraping content without express written authorization is prohibited.</li>
            </ul>

            <h2>3. User Conduct</h2>
            <p>When interacting with our website or comments section, you agree not to:</p>
            <ul>
              <li>Post defamatory, abusive, or unlawful content.</li>
              <li>Impersonate any person, journalist, or official entity.</li>
              <li>Attempt to disrupt website operations, bypass access controls, or distribute malware.</li>
            </ul>

            <h2>4. Comments &amp; User Submissions</h2>
            <ul>
              <li>Readers retain responsibility for comments they post.</li>
              <li>We reserve the right to moderate, hide, or remove comments violating community standards.</li>
              <li>User comments reflect individual reader opinions and not those of {brand}.</li>
            </ul>

            <h2>5. Disclaimer &amp; Liability</h2>
            <p>
              While we strive for rigorous accuracy, {brand} shall not be liable for any indirect or consequential damages arising from the use or inability to use the service.
            </p>

            <h2>6. Contact Information</h2>
            <p>
              For legal inquiries, syndication, or rights queries:{" "}
              <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
            </p>
          </div>
        )}
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
