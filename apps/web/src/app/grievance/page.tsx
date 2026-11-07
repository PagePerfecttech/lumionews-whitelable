export const dynamic = "force-dynamic";
export const revalidate = 0;

import Link from "next/link";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { GrievanceForm } from "@/components/grievance-form";
import { getSiteConfig } from "@/lib/db-queries";
import { getTenantConfig } from "@rayalaseema/config";
import { buildBreadcrumbListSchema, stringifyJsonLd } from "@rayalaseema/seo-schema";

export async function generateMetadata(): Promise<Metadata> {
  const config = await getSiteConfig();
  const tenant = getTenantConfig();
  const brand = config.site_title || tenant.name;
  const siteUrl = config.site_url || tenant.siteUrl;

  return {
    title: `Grievance Redressal | ${brand}`,
    description: `Grievance Redressal Officer and mechanism under Rule 11 of Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021 for ${brand}.`,
    alternates: { canonical: `${siteUrl}/grievance` },
  };
}

export default async function GrievancePage() {
  const config = await getSiteConfig();
  const tenant = getTenantConfig();
  const brand = config.site_title || tenant.name;
  const legalName = config.publisher_legal_name || tenant.organization.legalName || brand;
  const publisherName = config.publisher_brand_name || tenant.organization.publisherName || brand;
  const siteUrl = config.site_url || tenant.siteUrl;
  const grievanceEmail = config.grievance_email || config.contact_email || config.editorial_email || tenant.organization.contactEmail || "grievance@example.com";
  const phone = config.contact_phone || tenant.organization.contactPhone || "+91 (0) News Desk";

  const address = tenant.organization.address;
  const addressFormatted = config.contact_address || (address
    ? `${address.streetAddress || ""}, ${address.locality || ""}, ${address.region || ""}, ${address.postalCode || ""}, ${address.country || "IN"}`
    : "Corporate Headquarters, News Desk");

  const ld = buildBreadcrumbListSchema({
    items: [{ name: "Home", url: siteUrl }, { name: "Grievance Redressal" }],
  });

  return (
    <div className="min-h-screen bg-gray-50">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: stringifyJsonLd(ld) }} />
      <SiteHeader config={config} />
      <main style={{ maxWidth: 800, margin: "0 auto", padding: "40px 16px" }}>
        <h1 style={{ fontSize: 32, fontWeight: 900, marginBottom: 6, color: "#111" }}>
          Grievance Redressal Mechanism
        </h1>
        <p style={{ fontSize: 13, color: "#888", marginBottom: 24 }}>
          Statutory Compliance under Rule 11 of the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021
        </p>

        <div className="article-body" style={{ fontSize: 16, lineHeight: 1.85, color: "#333" }}>
          <p>
            <strong>{brand}</strong> ({legalName}) is committed to ethical, fair, and responsible journalism. In compliance with Rule 11 of the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021 and the Digital Personal Data Protection Act, 2023, we have appointed a designated Grievance Redressal Officer to address grievances concerning content published on our website, e-paper, and digital platforms.
          </p>

          <div style={{ backgroundColor: "#f3f4f6", padding: 24, borderRadius: 8, margin: "24px 0", borderLeft: "4px solid #dc2626" }}>
            <h2 style={{ fontSize: 20, fontWeight: 800, marginTop: 0, marginBottom: 12, color: "#111" }}>
              Grievance Redressal Officer Details
            </h2>
            <p style={{ margin: "4px 0" }}><strong>Publication:</strong> {publisherName}</p>
            <p style={{ margin: "4px 0" }}><strong>Entity:</strong> {legalName}</p>
            <p style={{ margin: "4px 0" }}><strong>Designation:</strong> Grievance Redressal Officer / Compliance Head</p>
            <p style={{ margin: "4px 0" }}>
              <strong>Email:</strong>{" "}
              <a href={`mailto:${grievanceEmail}`} style={{ color: "#dc2626", textDecoration: "underline" }}>
                {grievanceEmail}
              </a>
            </p>
            <p style={{ margin: "4px 0" }}><strong>Telephone:</strong> {phone}</p>
            <p style={{ margin: "4px 0" }}><strong>Postal Address:</strong> {addressFormatted}</p>
          </div>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>
            Procedure for Filing a Grievance
          </h2>
          <p>
            Any person aggrieved by any news story, editorial content, video, or e-paper clipping published on our platform may lodge a formal grievance within thirty (30) days from the date of first publication.
          </p>
          <p>Please ensure your complaint contains the following mandatory details:</p>
          <ul>
            <li>Full Name, address, and verified contact number of the complainant.</li>
            <li>Exact URL/web link of the news article, video, or e-paper edition page.</li>
            <li>Specific headline and date of publication.</li>
            <li>Precise paragraph, statement, or visual objected to, along with statutory grounds (e.g. inaccuracy, defamation, copyright infringement, privacy violation).</li>
            <li>Clear documentary evidence supporting the objection.</li>
          </ul>

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>
            Timelines for Acknowledgment and Disposal
          </h2>
          <ul>
            <li><strong>Acknowledgment:</strong> The Grievance Officer will acknowledge receipt of the complaint within <strong>24 hours</strong> of receiving the email.</li>
            <li><strong>Disposal:</strong> The grievance will be examined and resolved in accordance with applicable Indian laws and the Press Council of India (PCI) Norms of Journalistic Conduct within <strong>15 days</strong> of receipt.</li>
          </ul>

          <GrievanceForm />

          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 32, marginBottom: 10 }}>
            Related Statutory Policies
          </h2>
          <p>
            For more information on our editorial and privacy standards, please refer to our:
          </p>
          <ul>
            <li><Link href="/ethics-policy" style={{ color: "#dc2626", textDecoration: "underline" }}>Code of Ethics &amp; Editorial Standards</Link></li>
            <li><Link href="/corrections-policy" style={{ color: "#dc2626", textDecoration: "underline" }}>Corrections &amp; Takedown Policy</Link></li>
            <li><Link href="/privacy" style={{ color: "#dc2626", textDecoration: "underline" }}>Privacy Policy &amp; DPDP Act 2023 Notice</Link></li>
          </ul>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
