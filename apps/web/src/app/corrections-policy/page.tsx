// Spec #4 C3 (#206) - /corrections-policy.
//
// Linked from NewsMediaOrganization.correctionsPolicy. Lists how to request
// a correction and the timelines we commit to. Required by Google News
// Publisher Center.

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
  const canonical = `${reqTenant.siteUrl}/corrections-policy`;
  return {
    title: `Corrections Policy | ${brandLocal}`,
    description: `How ${brand} handles factual errors - corrections process, timelines, and how to request a correction.`,
    alternates: { canonical },
  };
}

export default async function CorrectionsPolicyPage() {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any));
  const brand = reqTenant.name || config.site_title || "NewsLinks";
  const brandLocal = reqTenant.nameLocal || config.site_title_local || brand;
  const editorialEmail = config.editorial_email || config.contact_email || `editor@${reqTenant.slug || "newslinks"}.in`;
  const siteUrl = reqTenant.siteUrl;
  const prefix = reqTenant.pathPrefix;

  const ld = buildBreadcrumbListSchema({
    items: [{ name: "Home", url: siteUrl }, { name: "Corrections Policy" }],
  });

  return (
    <div className="min-h-screen bg-gray-50">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: stringifyJsonLd(ld) }} />
      <SiteHeader config={config} />
      <main style={{ maxWidth: 800, margin: "0 auto", padding: "40px 16px" }}>
        <h1 style={{ fontSize: 32, fontWeight: 900, marginBottom: 6, color: "#111" }}>Corrections Policy</h1>
        <p style={{ fontSize: 13, color: "#888", marginBottom: 24 }}>Last reviewed: {new Date().getFullYear()}</p>

        {config.page_corrections_policy ? (
          <div className="article-body" style={{ fontSize: 16, lineHeight: 1.85, color: "#333", whiteSpace: "pre-line" }}>
            {config.page_corrections_policy}
          </div>
        ) : (
          <div className="article-body" style={{ fontSize: 16, lineHeight: 1.85, color: "#333" }}>
          <p>
            {brand} ({brandLocal}) commits to fixing factual errors promptly and transparently. Readers should never
            be left guessing whether what we publish is accurate.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>What counts as a correction</h2>
          <p>
            Anything factually wrong - a misspelled name, an incorrect date, a wrong figure, a misattributed quote.
            Opinions are not corrected; we publish responses to opinion pieces through letters to the editor.
            Clarifications are issued when an article is technically accurate but creates a misleading impression.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>How to request a correction</h2>
          <p>
            Email <a href={`mailto:${editorialEmail}`} style={{ color: "var(--color-brand, #DC2626)" }}>{editorialEmail}</a> with:
          </p>
          <ul style={{ paddingLeft: 24, marginBottom: 16 }}>
            <li>The article URL</li>
            <li>The specific sentence or claim you believe is incorrect</li>
            <li>The corrected fact + the source supporting it (link or document)</li>
            <li>Your name and how we can reach you for follow-up questions</li>
          </ul>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Our timeline</h2>
          <ul style={{ paddingLeft: 24, marginBottom: 16 }}>
            <li><strong>Within 24 hours:</strong> the editorial desk acknowledges receipt of your correction request.</li>
            <li><strong>Within 72 hours:</strong> we issue a decision - correction approved, clarification issued, or
              correction declined with a reason. If we need more time to verify (e.g. waiting on official records),
              we tell you why and give an expected resolution date.</li>
            <li><strong>Within seven days:</strong> if approved, the correction appears on the affected article + in
              our public corrections log.</li>
          </ul>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>How we publish corrections</h2>
          <p>
            When an article is corrected, the article's body is updated with the correct information, the
            "Corrections" note at the bottom of the article describes what was wrong and what changed, and the
            <code>dateModified</code> timestamp is updated. We never silently rewrite history - every correction is
            disclosed on the article.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Significant errors</h2>
          <p>
            For errors that materially change the story (e.g. naming the wrong person in a crime story), we issue a
            stand-alone correction article in addition to updating the original, push the correction notification to
            subscribers who saw the original, and notify any aggregators that picked up the wrong version.
          </p>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>Escalation</h2>
          <p>
            If you disagree with how we handled a correction request, escalate to the editorial desk at
            {" "}<a href={`mailto:${editorialEmail}`} style={{ color: "var(--color-brand, #DC2626)" }}>{editorialEmail}</a>.
            We will respond within five working days. If you remain dissatisfied, you may approach the Press Council
            of India.
          </p>

          <p style={{ marginTop: 24 }}>
            See also our <Link href={`${prefix}/ethics-policy`} style={{ color: "var(--color-brand, #DC2626)" }}>ethics policy</Link>{" "}
            and <Link href={`${prefix}/editorial-standards`} style={{ color: "var(--color-brand, #DC2626)" }}>editorial standards</Link>.
          </p>
        </div>
        )}
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
