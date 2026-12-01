// Spec #4 C2 (#205) - /ethics-policy.

export const dynamic = "force-dynamic";
export const revalidate = 0;

import Link from "next/link";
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
  const canonical = `${reqTenant.siteUrl}/ethics-policy`;
  return {
    title: `Ethics Policy | ${brandLocal}`,
    description: `${brand} ethics policy - sourcing standards, conflict of interest, anonymous sources, gifts, and paid content disclosure.`,
    alternates: { canonical },
  };
}

export default async function EthicsPolicyPage() {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any));
  const brand = reqTenant.name || config.site_title || "NewsLinks";
  const brandLocal = reqTenant.nameLocal || config.site_title_local || brand;
  const editorialEmail = config.editorial_email || config.contact_email || `editor@${reqTenant.slug || "newslinks"}.in`;
  const siteUrl = reqTenant.siteUrl;
  const prefix = reqTenant.pathPrefix;

  const ld = buildBreadcrumbListSchema({
    items: [{ name: "Home", url: siteUrl }, { name: "Ethics Policy" }],
  });

  return (
    <div className="min-h-screen bg-gray-50">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: stringifyJsonLd(ld) }} />
      <SiteHeader config={config} />
      <main style={{ maxWidth: 800, margin: "0 auto", padding: "40px 16px" }}>
        <h1 style={{ fontSize: 32, fontWeight: 900, marginBottom: 6, color: "#111" }}>Ethics Policy</h1>
        <p style={{ fontSize: 13, color: "#888", marginBottom: 24 }}>Last reviewed: {new Date().getFullYear()}</p>

        {config.page_ethics_policy ? (
          <div className="article-body" style={{ fontSize: 16, lineHeight: 1.85, color: "#333", whiteSpace: "pre-line" }}>
            {config.page_ethics_policy}
          </div>
        ) : (
          <div className="article-body" style={{ fontSize: 16, lineHeight: 1.85, color: "#333" }}>
          <p>
            {brand} ({brandLocal}) adheres to strict journalistic integrity. Our reporting is factual, unbiased,
            and independent of political, commercial, or personal interest.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Sourcing and verification</h2>
          <p>
            We independently verify facts before publication. Anonymous sources are used sparingly and only when there
            is a compelling public interest and the source faces genuine risk of retribution.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Conflicts of interest</h2>
          <p>
            Editorial staff may not accept gifts, free travel, or hospitality that could compromise impartiality.
            Any personal relationships or financial interests related to a story must be disclosed to editors.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Sponsored & paid content</h2>
          <p>
            All sponsored stories, advertisements, and native campaigns are unambiguously labeled. Advertisers have
            no influence over our news coverage or editorial judgment.
          </p>

          <p style={{ marginTop: 24 }}>
            For concerns regarding our ethics standards, contact our editorial team at{" "}
            <a href={`mailto:${editorialEmail}`} style={{ color: "var(--color-brand, #DC2626)" }}>{editorialEmail}</a>.
            See also our <Link href={`${prefix}/corrections-policy`} style={{ color: "var(--color-brand, #DC2626)" }}>corrections policy</Link>.
          </p>
        </div>
        )}
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
