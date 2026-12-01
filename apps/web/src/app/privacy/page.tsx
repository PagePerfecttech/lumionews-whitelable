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
      title: "Privacy Policy | NewsLinks.in SaaS",
      description: "Privacy policy for NewsLinks.in multi-tenant digital newsroom SaaS platform.",
      alternates: { canonical: "/privacy" },
    };
  }
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = config.site_title || config.publisher_brand_name || reqTenant.name || "News Portal";
  return {
    title: `Privacy Policy | ${brand}`,
    description: `How ${brand} collects, uses and protects reader data - cookies, analytics, advertising partners and your rights under Indian data-protection law.`,
    alternates: { canonical: tenantCanonicalUrl(reqTenant, "/privacy") },
  };
}

export default async function PrivacyPage() {
  const isPlatform = await isSaasPlatformRequest();
  const reqTenant = isPlatform ? null : await resolveRequestTenant();
  const config = isPlatform ? {} : await getSiteConfig(reqTenant?.slug || undefined);
  const brand = isPlatform ? "NewsLinks.in" : (config.site_title || config.publisher_brand_name || reqTenant?.name || "News Portal");
  const legal = isPlatform ? "LumioNews / NewsLinks.in" : (config.publisher_legal_name || brand);
  const contactEmail = isPlatform ? "support@newslinks.in" : (config.contact_email || config.editorial_email || "privacy@example.com");

  const mainBody = (
    <>
      <h1 style={isPlatform ? undefined : { fontSize: 28, fontWeight: 800, marginBottom: 24, color: "#111" }}>Privacy Policy</h1>

        {config.page_privacy ? (
          <div className="article-body" style={{ fontSize: 15, lineHeight: 1.8, color: "#333", whiteSpace: "pre-line" }}>
            {config.page_privacy}
          </div>
        ) : (
          <div className="article-body" style={{ fontSize: 15, lineHeight: 1.8, color: "#333" }}>
            <p><strong>Last Updated:</strong> 2026</p>

            <h2>1. Information We Collect</h2>
            <p>{brand} (&ldquo;we&rdquo;, &ldquo;our&rdquo;, operated by {legal}) collects the following information when you visit our website:</p>
            <ul>
              <li><strong>Usage Data:</strong> Pages visited, time spent, browser type, device information, IP address</li>
              <li><strong>Cookies:</strong> We use cookies and similar tracking technologies for analytics and advertising</li>
              <li><strong>Newsletter Subscriptions:</strong> Email address or WhatsApp number when you subscribe</li>
              <li><strong>Comments:</strong> Name and content when you post comments</li>
            </ul>

            <h2>2. How We Use Your Information</h2>
            <ul>
              <li>To provide and improve our news service</li>
              <li>To analyze website traffic and user behavior</li>
              <li>To display relevant advertisements</li>
              <li>To send breaking news alerts and newsletters</li>
            </ul>

            <h2>3. Cookies</h2>
            <p>We use cookies for:</p>
            <ul>
              <li><strong>Essential Cookies:</strong> Required for website functionality</li>
              <li><strong>Analytics Cookies:</strong> To understand how visitors use our site</li>
              <li><strong>Advertising Cookies:</strong> To display relevant ads</li>
            </ul>
            <p>You can control cookies through your browser settings.</p>

            <h2>4. Third-Party Services</h2>
            <p>We may use third-party analytics and advertising services to maintain and optimize the portal.</p>

            <h2>5. Data Security</h2>
            <p>We implement standard security measures to protect your information against unauthorized access, alteration, or disclosure.</p>

            <h2>6. Contact Us</h2>
            <p>
              If you have any questions about this Privacy Policy, please contact our data team at:{" "}
              <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
            </p>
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
      <main style={{ maxWidth: 800, margin: "0 auto", padding: "40px 16px" }}>
        {mainBody}
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
