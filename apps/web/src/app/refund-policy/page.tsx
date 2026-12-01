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
      title: "Cancellation & Refund Policy | NewsLinks.in SaaS",
      description: "Cancellation and refund policy for NewsLinks.in SaaS plans.",
      alternates: { canonical: "/refund-policy" },
    };
  }
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = config.site_title || config.publisher_brand_name || reqTenant.name || "NewsLinks";
  return {
    title: `Cancellation & Refund Policy | ${brand}`,
    description: `Cancellation and refund policy for ${brand} digital subscriptions, SaaS plans, and reader services.`,
    alternates: { canonical: tenantCanonicalUrl(reqTenant, "/refund-policy") },
  };
}

export default async function RefundPolicyPage() {
  const isPlatform = await isSaasPlatformRequest();
  const reqTenant = isPlatform ? null : await resolveRequestTenant();
  const config = isPlatform ? {} : await getSiteConfig(reqTenant?.slug || undefined);
  const brand = isPlatform ? "NewsLinks.in" : (config.site_title || config.publisher_brand_name || reqTenant?.name || "NewsLinks.in");
  const legal = isPlatform ? "LumioNews / NewsLinks.in" : (config.publisher_legal_name || brand);
  const contactEmail = isPlatform ? "support@newslinks.in" : (config.contact_email || config.editorial_email || "support@newslinks.in");
  const contactPhone = config.contact_phone || "+91 94400 12345";

  const mainBody = (
    <>
      <h1 style={isPlatform ? undefined : { fontSize: 32, fontWeight: 800, marginBottom: 8, color: "#0f172a" }}>
        Cancellation &amp; Refund Policy
      </h1>
        <p style={{ fontSize: 13, color: "#64748b", marginBottom: 32 }}>
          Last Updated: November 2026 | Merchant Compliance Standard for Razorpay Payments
        </p>

        {config.page_refund_policy ? (
          <div className="article-body" style={{ fontSize: 15, lineHeight: 1.8, color: "#334155", whiteSpace: "pre-line" }}>
            {config.page_refund_policy}
          </div>
        ) : (
          <div className="article-body" style={{ fontSize: 15, lineHeight: 1.8, color: "#334155" }}>
            <p>
              At <strong>{brand}</strong> (operated by <strong>{legal}</strong>), we are committed to providing reliable digital journalism and SaaS news publishing software. Please review our cancellation and refund guidelines below.
            </p>

            <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 28, marginBottom: 12, color: "#0f172a" }}>
              1. Subscription Cancellation
            </h2>
            <ul>
              <li>
                <strong>Monthly &amp; Annual SaaS Subscriptions:</strong> Publishers and subscribers may cancel their subscription at any time directly through their Admin Cockpit (<strong>/admin/subscription</strong>) or by emailing <a href={`mailto:${contactEmail}`} style={{ color: "#e11d48", fontWeight: 600 }}>{contactEmail}</a>.
              </li>
              <li>
                Upon cancellation, your subscription will remain active until the end of your current paid billing period (`validUntil`), and no further renewal charges will be levied.
              </li>
              <li>
                We do not charge any cancellation penalties or hidden exit fees.
              </li>
            </ul>

            <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 28, marginBottom: 12, color: "#0f172a" }}>
              2. 7-Day Money-Back Guarantee (New Publishers)
            </h2>
            <p>
              We want you to be completely satisfied with your news portal. If you purchase a new SaaS plan and are unsatisfied with the platform, you may request a <strong>100% full refund within 7 calendar days</strong> of your initial payment date.
            </p>

            <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 28, marginBottom: 12, color: "#0f172a" }}>
              3. Refund Eligibility &amp; Exceptions
            </h2>
            <ul>
              <li>
                <strong>Eligible for Refund:</strong> Duplicate payment deductions, technical failures where the service could not be activated within our guaranteed SLA, or refund requests submitted within the 7-day money-back guarantee window.
              </li>
              <li>
                <strong>Non-Refundable:</strong> Domain registration charges paid to third-party registrars, payment gateway transaction convenience fees, and refund requests made after 7 days from the transaction date.
              </li>
            </ul>

            <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 28, marginBottom: 12, color: "#0f172a" }}>
              4. Refund Processing Timeline
            </h2>
            <p>
              Once your refund request is received and verified by our billing team:
            </p>
            <ul>
              <li>Approval decision will be communicated within <strong>24 to 48 business hours</strong>.</li>
              <li>Approved refunds will be processed via <strong>Razorpay</strong> and credited directly back to the original source payment method (UPI, Net Banking, Debit/Credit Card).</li>
              <li>Banks typically reflect the credit within <strong>5 to 7 working days</strong> according to RBI banking settlement cycles.</li>
            </ul>

            <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 28, marginBottom: 12, color: "#0f172a" }}>
              5. Contact Billing &amp; Grievances
            </h2>
            <p>
              For any payment inquiries, charge discrepancies, or refund escalations, please contact our nodal billing desk:
            </p>
            <div style={{ background: isPlatform ? "rgba(15,23,42,0.8)" : "#f8fafc", padding: 20, borderRadius: 12, border: isPlatform ? "1px solid #334155" : "1px solid #e2e8f0", marginTop: 12 }}>
              <p style={{ margin: "4px 0" }}><strong>Entity Name:</strong> {legal}</p>
              <p style={{ margin: "4px 0" }}><strong>Billing Support Email:</strong> <a href={`mailto:${contactEmail}`} style={{ color: "#e11d48" }}>{contactEmail}</a></p>
              <p style={{ margin: "4px 0" }}><strong>Phone / WhatsApp:</strong> {contactPhone}</p>
              <p style={{ margin: "4px 0" }}><strong>Support Hours:</strong> Monday – Saturday, 9:30 AM to 6:30 PM IST</p>
            </div>
          </div>
        )}
    </>
  );

  if (isPlatform) {
    return <SaasPageShell>{mainBody}</SaasPageShell>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <SiteHeader config={config} />
      <main style={{ maxWidth: 860, margin: "0 auto", padding: "48px 20px" }}>
        {mainBody}
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
