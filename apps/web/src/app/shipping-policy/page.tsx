export const dynamic = "force-dynamic";
export const revalidate = 0;

import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getSiteConfig } from "@/lib/db-queries";
import { resolveRequestTenant, tenantCanonicalUrl } from "@/lib/request-tenant";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = config.site_title || config.publisher_brand_name || reqTenant.name || "NewsLinks";
  return {
    title: `Shipping & Delivery Policy | ${brand}`,
    description: `Shipping, digital service delivery, and activation policy for ${brand} online software and subscriptions.`,
    alternates: { canonical: tenantCanonicalUrl(reqTenant, "/shipping-policy") },
  };
}

export default async function ShippingPolicyPage() {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = config.site_title || config.publisher_brand_name || reqTenant.name || "NewsLinks.in";
  const legal = config.publisher_legal_name || brand;
  const contactEmail = config.contact_email || config.editorial_email || "support@newslinks.in";
  const contactPhone = config.contact_phone || "+91 94400 12345";

  return (
    <div className="min-h-screen bg-gray-50">
      <SiteHeader config={config} />
      <main style={{ maxWidth: 860, margin: "0 auto", padding: "48px 20px" }}>
        <h1 style={{ fontSize: 32, fontWeight: 800, marginBottom: 8, color: "#0f172a" }}>
          Shipping &amp; Delivery Policy
        </h1>
        <p style={{ fontSize: 13, color: "#64748b", marginBottom: 32 }}>
          Last Updated: November 2026 | Digital Service Delivery Standards for Razorpay Merchant Verification
        </p>

        {config.page_shipping_policy ? (
          <div className="article-body" style={{ fontSize: 15, lineHeight: 1.8, color: "#334155", whiteSpace: "pre-line" }}>
            {config.page_shipping_policy}
          </div>
        ) : (
          <div className="article-body" style={{ fontSize: 15, lineHeight: 1.8, color: "#334155" }}>
            <p>
              <strong>{brand}</strong> (operated by <strong>{legal}</strong>) provides cloud-based digital news publishing software, online news reader access, and Software-as-a-Service (SaaS) subscriptions.
            </p>

            <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 28, marginBottom: 12, color: "#0f172a" }}>
              1. Digital Service Nature (No Physical Goods)
            </h2>
            <p>
              All products, plans, and subscriptions sold on this platform are <strong>100% digital electronic services</strong>. No physical goods, print hardware, or tangible items are shipped through physical courier or postal services.
            </p>

            <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 28, marginBottom: 12, color: "#0f172a" }}>
              2. Delivery &amp; Activation Timeline (SLA)
            </h2>
            <ul>
              <li>
                <strong>SaaS News Portal Subscriptions:</strong> Instant automated digital activation upon successful payment verification via Razorpay. Your tenant admin credentials and access link are delivered immediately on-screen and confirmed via email within <strong>5 to 15 minutes</strong>.
              </li>
              <li>
                <strong>Custom Domain Provisioning:</strong> Once a publisher configures their CNAME DNS record (`cname.newslinks.in`), Cloudflare SSL provisioning and edge propagation occur within <strong>15 minutes to 24 hours</strong> depending on global DNS TTL.
              </li>
              <li>
                <strong>Reader Subscriptions &amp; Paid e-Paper:</strong> Immediate digital unlock upon payment confirmation. Access to premium PDF editions and subscriber features is active immediately in the reader's account.
              </li>
            </ul>

            <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 28, marginBottom: 12, color: "#0f172a" }}>
              3. Confirmation of Delivery
            </h2>
            <p>
              Upon successful payment processing, a digital GST tax invoice and access receipt will be sent automatically to the customer&apos;s registered email address. This email receipt serves as the official confirmation of electronic service delivery.
            </p>

            <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 28, marginBottom: 12, color: "#0f172a" }}>
              4. Non-Receipt of Digital Access or Support
            </h2>
            <p>
              If you experience any delay in receiving your digital credentials, subscription access, or invoice receipt following payment completion, please reach out immediately:
            </p>
            <div style={{ background: "#f8fafc", padding: 20, borderRadius: 12, border: "1px solid #e2e8f0", marginTop: 12 }}>
              <p style={{ margin: "4px 0" }}><strong>Entity Name:</strong> {legal}</p>
              <p style={{ margin: "4px 0" }}><strong>Helpdesk Email:</strong> <a href={`mailto:${contactEmail}`} style={{ color: "#e11d48" }}>{contactEmail}</a></p>
              <p style={{ margin: "4px 0" }}><strong>Direct Hotline:</strong> {contactPhone}</p>
              <p style={{ margin: "4px 0" }}><strong>Guaranteed Response Time:</strong> Within 4 business hours</p>
            </div>
          </div>
        )}
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
