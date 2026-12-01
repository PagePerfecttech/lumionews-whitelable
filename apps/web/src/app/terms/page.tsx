export const dynamic = "force-dynamic";
export const revalidate = 0;

import { headers } from "next/headers";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { SaasPageShell } from "@/components/saas/saas-shell";
import { getSiteConfig } from "@/lib/db-queries";
import { resolveRequestTenant, tenantCanonicalUrl } from "@/lib/request-tenant";
import type { Metadata } from "next";

async function isSaasPlatformRequest(): Promise<boolean> {
  const h = await headers();
  const slug = h.get("x-tenant-slug");
  const host = (h.get("host") || "").toLowerCase().split(":")[0];
  return (
    !slug &&
    (h.get("x-is-platform-landing") === "true" ||
      ["newslinks.in", "www.newslinks.in", "newslink.in", "www.newslink.in"].includes(host))
  );
}

export async function generateMetadata(): Promise<Metadata> {
  const isPlatform = await isSaasPlatformRequest();
  if (isPlatform) {
    return {
      title: "Terms of Service | NewsLinks.in SaaS",
      description: "Terms of service for NewsLinks.in multi-tenant digital newsroom SaaS platform.",
      alternates: { canonical: "/terms" },
    };
  }
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = config.site_title || config.publisher_brand_name || reqTenant.name || "News Portal";
  return {
    title: `Terms of Service | ${brand}`,
    description: `Terms of use for ${brand} - content licensing, acceptable use, comments policy and user responsibilities.`,
    alternates: { canonical: tenantCanonicalUrl(reqTenant, "/terms") },
  };
}

export default async function TermsPage() {
  const isPlatform = await isSaasPlatformRequest();
  const reqTenant = isPlatform ? null : await resolveRequestTenant();
  const config = isPlatform ? {} : await getSiteConfig(reqTenant?.slug || undefined);
  const brand = isPlatform ? "NewsLinks.in" : (config.site_title || config.publisher_brand_name || reqTenant?.name || "News Portal");
  const legal = isPlatform ? "LumioNews / NewsLinks.in" : (config.publisher_legal_name || brand);
  const contactEmail = isPlatform ? "support@newslinks.in" : (config.contact_email || config.editorial_email || "legal@example.com");

  const body = (
    <>
      <h1 style={isPlatform ? undefined : { fontSize: 28, fontWeight: 800, marginBottom: 24, color: "#111" }}>
        Terms of Service
      </h1>

      {config.page_terms ? (
        <div className="article-body" style={{ fontSize: 15, lineHeight: 1.8, color: "#333", whiteSpace: "pre-line" }}>
          {config.page_terms}
        </div>
      ) : (
        <div className="article-body" style={isPlatform ? undefined : { fontSize: 15, lineHeight: 1.8, color: "#333" }}>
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
    </>
  );

  if (isPlatform) {
    return <SaasPageShell>{body}</SaasPageShell>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <SiteHeader config={config} />
      <main style={{ maxWidth: 800, margin: "0 auto", padding: "40px 16px" }}>
        {body}
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
