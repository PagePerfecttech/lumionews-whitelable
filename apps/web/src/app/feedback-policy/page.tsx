// /feedback-policy - Public transparency page.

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
  const canonical = `${reqTenant.siteUrl}/feedback-policy`;

  return {
    title: `Feedback Policy | ${brandLocal}`,
    description: `How ${brand} handles reader feedback - channels, response timelines, and escalation paths.`,
    alternates: { canonical },
  };
}

export default async function FeedbackPolicyPage() {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any));
  const brand = reqTenant.name || config.site_title || "NewsLinks";
  const brandLocal = reqTenant.nameLocal || config.site_title_local || brand;
  const siteUrl = reqTenant.siteUrl;
  const prefix = reqTenant.pathPrefix;

  const editorialEmail = config.editorial_email || config.contact_email || `editor@${reqTenant.slug || "newslinks"}.in`;

  const ld = buildBreadcrumbListSchema({
    items: [{ name: "Home", url: siteUrl }, { name: "Feedback Policy" }],
  });

  return (
    <div className="min-h-screen bg-gray-50">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: stringifyJsonLd(ld) }} />
      <SiteHeader config={config} />
      <main style={{ maxWidth: 800, margin: "0 auto", padding: "40px 16px" }}>
        <h1 style={{ fontSize: 32, fontWeight: 900, marginBottom: 6, color: "#111" }}>Feedback Policy</h1>
        <p style={{ fontSize: 13, color: "#888", marginBottom: 24 }}>Last reviewed: {new Date().getFullYear()}</p>

        {config.page_feedback_policy ? (
          <div className="article-body" style={{ fontSize: 16, lineHeight: 1.85, color: "#333", whiteSpace: "pre-line" }}>
            {config.page_feedback_policy}
          </div>
        ) : (
          <div className="article-body" style={{ fontSize: 16, lineHeight: 1.85, color: "#333" }}>
          <p>
            {brand} ({brandLocal}) welcomes constructive criticism, suggestions, and tips from readers.
            Your feedback directly informs our reporting and helps us maintain the highest standard of journalism.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>How to send feedback</h2>
          <p>
            Reach out via email at <a href={`mailto:${editorialEmail}`} style={{ color: "var(--color-brand, #DC2626)" }}>{editorialEmail}</a>.
            Please include the topic, article title (if applicable), and any relevant context or links.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Response timelines</h2>
          <p>
            Our desk aims to review all incoming feedback within 2 working days. Corrections and factual inquiries
            receive highest priority and are routed directly to senior editors.
          </p>

          <p style={{ marginTop: 24 }}>
            For formal grievances under digital media rules, please consult our{" "}
            <Link href={`${prefix}/grievance`} style={{ color: "var(--color-brand, #DC2626)" }}>Grievance Redressal</Link> page.
          </p>
        </div>
        )}
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
