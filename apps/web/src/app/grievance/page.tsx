export const dynamic = "force-dynamic";
export const revalidate = 0;

import Link from "next/link";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { GrievanceForm } from "@/components/grievance-form";
import { getSiteConfig } from "@/lib/db-queries";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { buildBreadcrumbListSchema, stringifyJsonLd } from "@rayalaseema/seo-schema";

export async function generateMetadata(): Promise<Metadata> {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any));
  const brand = reqTenant.name || config.site_title || "NewsLinks";
  const canonical = `${reqTenant.siteUrl}/grievance`;

  return {
    title: `Grievance Redressal | ${brand}`,
    description: `Grievance Redressal Officer and mechanism under Rule 11 of Information Technology Rules, 2021 for ${brand}.`,
    alternates: { canonical },
  };
}

export default async function GrievancePage() {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any));
  const brand = reqTenant.name || config.site_title || "NewsLinks";
  const legalName = config.publisher_legal_name || brand;
  const siteUrl = reqTenant.siteUrl;
  const grievanceEmail = config.grievance_email || config.contact_email || config.editorial_email || `grievance@${reqTenant.slug || "newslinks"}.in`;
  const phone = config.contact_phone || "+91 (0) News Desk";
  const addressFormatted = config.contact_address || "Corporate Headquarters, News Desk";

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
          Compliance under Rule 11 of Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021
        </p>

        <div className="bg-white p-6 rounded-lg border border-gray-200 mb-8 space-y-4">
          <h2 style={{ fontSize: 20, fontWeight: 800, color: "#111" }}>Grievance Officer Contact Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-gray-700">
            <div>
              <p className="font-semibold text-gray-900">Entity / Publisher:</p>
              <p>{legalName}</p>
            </div>
            <div>
              <p className="font-semibold text-gray-900">Email Address:</p>
              <p><a href={`mailto:${grievanceEmail}`} className="text-red-600 hover:underline">{grievanceEmail}</a></p>
            </div>
            <div>
              <p className="font-semibold text-gray-900">Phone:</p>
              <p>{phone}</p>
            </div>
            <div>
              <p className="font-semibold text-gray-900">Address:</p>
              <p>{addressFormatted}</p>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg border border-gray-200">
          <h2 style={{ fontSize: 20, fontWeight: 800, color: "#111", marginBottom: 16 }}>Submit a Grievance</h2>
          <GrievanceForm />
        </div>
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
