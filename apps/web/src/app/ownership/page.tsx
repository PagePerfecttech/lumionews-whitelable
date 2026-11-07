// /ownership public page - Transparency surface for Google News & E-E-A-T.
// Dynamically driven by SiteConfig.

export const dynamic = "force-dynamic";
export const revalidate = 0;

import Link from "next/link";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getSiteConfig } from "@/lib/db-queries";
import { buildBreadcrumbListSchema, stringifyJsonLd } from "@rayalaseema/seo-schema";

export async function generateMetadata(): Promise<Metadata> {
  const config = await getSiteConfig();
  const brand = config.site_title || config.publisher_brand_name || "News Portal";
  const brandLocal = config.site_title_local || brand;
  return {
    title: `Ownership & Funding | ${brandLocal}`,
    description: `Ownership structure, funding sources, and publishing entity details for ${brand}.`,
    alternates: { canonical: "/ownership" },
  };
}

export default async function OwnershipPage() {
  const config = await getSiteConfig();
  const brand = config.site_title || config.publisher_brand_name || "News Portal";
  const brandLocal = config.site_title_local || brand;
  const legal = config.publisher_legal_name || brand;
  const siteUrl = process.env.SITE_URL || "https://example.com";
  const editorialEmail = config.editorial_email || config.contact_email || "editor@example.com";

  let ldJson = "";
  try {
    const ld = buildBreadcrumbListSchema({
      items: [{ name: "Home", url: siteUrl }, { name: "Ownership & Funding" }],
    });
    ldJson = stringifyJsonLd(ld);
  } catch {}

  return (
    <div className="min-h-screen bg-gray-50">
      {ldJson && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson }} />}
      <SiteHeader config={config} />
      <main style={{ maxWidth: 800, margin: "0 auto", padding: "40px 16px" }}>
        <h1 style={{ fontSize: 32, fontWeight: 900, marginBottom: 6, color: "#111" }}>Ownership &amp; Funding</h1>
        <p style={{ fontSize: 13, color: "#888", marginBottom: 24 }}>Transparency &amp; Governance Statement</p>

        {config.page_ownership ? (
          <div className="article-body" style={{ fontSize: 16, lineHeight: 1.85, color: "#333", whiteSpace: "pre-line" }}>
            {config.page_ownership}
          </div>
        ) : (
          <div className="article-body" style={{ fontSize: 16, lineHeight: 1.85, color: "#333" }}>
          <p>
            {brand} ({brandLocal}) is operated by {legal}. This page discloses our corporate structure, revenue model, and editorial safeguards.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Publishing entity</h2>
          <p>
            <strong>{legal}</strong> &mdash; the legally registered operating company for {brand}.
            {config.publisher_rni && <> RNI Registration: {config.publisher_rni}.</>}
            {config.publisher_gst && <> GSTIN: {config.publisher_gst}.</>}
            {config.contact_address && <> Registered Office: {config.contact_address}.</>}
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Editorial independence</h2>
          <p>
            Editorial decisions at {brand} are taken by the editorial team described on our{" "}
            <Link href="/masthead" style={{ color: "var(--color-brand, #C41E3A)" }}>masthead</Link> page.
            Commercial stakeholders do not direct reporting choices; the Editor-in-Chief carries final responsibility for published journalism.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Funding sources</h2>
          <p>{brand} is funded through:</p>
          <ul style={{ paddingLeft: 24, marginBottom: 16 }}>
            <li>Digital display advertising (programmatic and direct sponsorships).</li>
            <li>Classifieds and print/e-paper commercial announcements.</li>
          </ul>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Contact regarding corporate governance</h2>
          <p>
            For corporate governance or investor inquiries:{" "}
            <a href={`mailto:${editorialEmail}`}>{editorialEmail}</a>
          </p>
        </div>
        )}
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
