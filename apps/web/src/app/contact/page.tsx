// Contact page - E-E-A-T trust surface. Dynamically driven by SiteConfig.
// Fully white-labeled with support for custom CMS page overrides.

export const dynamic = "force-dynamic";
export const revalidate = 0;

import { headers } from "next/headers";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { SaasPageShell } from "@/components/saas/saas-shell";
import { SaasContactForm } from "@/components/saas/contact-form";
import { getSiteConfig } from "@/lib/db-queries";
import { resolveRequestTenant, tenantCanonicalUrl } from "@/lib/request-tenant";
import { tenantPublicHref } from "@/lib/tenant-links";
import Link from "next/link";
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
      title: "Contact & Request Demo | NewsLinks.in SaaS",
      description: "Book a live demo or contact the NewsLinks.in team for regional newsroom SaaS onboarding.",
      alternates: { canonical: "/contact" },
    };
  }
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = config.site_title || config.publisher_brand_name || reqTenant.name || "News Portal";
  const brandLocal = config.site_title_local || reqTenant.nameLocal || brand;
  return {
    title: `సంప్రదించండి - Contact Us | ${brandLocal}`,
    description: `Contact ${brand} (${brandLocal}) - editorial desk, news tips, advertising, grievance officer and reader feedback.`,
    alternates: { canonical: tenantCanonicalUrl(reqTenant, "/contact") },
  };
}

const card: React.CSSProperties = {
  background: "#fff",
  borderRadius: 12,
  padding: 24,
  boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
};

export default async function ContactPage() {
  const isPlatform = await isSaasPlatformRequest();
  if (isPlatform) {
    return (
      <SaasPageShell>
        <div className="not-prose space-y-6">
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-rose-400 mb-1.5">
              Sales &amp; Onboarding
            </div>
            <h1 className="text-3xl font-black text-white">Contact NewsLinks.in &amp; Request a Demo</h1>
            <p className="text-sm text-slate-300 mt-2">
              Share your publication details below. Every enquiry is saved directly to our CRM for a fast walkthrough.
            </p>
          </div>
          <SaasContactForm />
        </div>
      </SaasPageShell>
    );
  }

  const reqTenant = await resolveRequestTenant();
  const ph = (p: string) => tenantPublicHref(p, reqTenant.pathPrefix);
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = config.site_title || config.publisher_brand_name || reqTenant.name || "News Portal";
  const brandLocal = config.site_title_local || reqTenant.nameLocal || brand;
  const editorialEmail = config.editorial_email || config.contact_email || "editor@example.com";
  const newsEmail = config.news_tips_email || config.editorial_email || editorialEmail;
  const adsEmail = config.ads_email || config.contact_email || editorialEmail;
  const grievanceEmail = config.grievance_email || config.editorial_email || editorialEmail;
  const generalEmail = config.contact_email || editorialEmail;
  const phone = config.contact_phone || "";
  const address = config.contact_address || "";

  return (
    <div className="min-h-screen bg-gray-50">
      <SiteHeader config={config} />
      <main style={{ maxWidth: 800, margin: "0 auto", padding: "40px 16px" }}>
        <h1 style={{ fontSize: 28, fontWeight: 800, marginBottom: 8, color: "#111" }}>సంప్రదించండి</h1>
        <p style={{ fontSize: 16, color: "#888", marginBottom: 24 }}>Contact {brand} ({brandLocal})</p>

        {config.page_contact ? (
          <div className="article-body mb-8" style={{ fontSize: 15, lineHeight: 1.9, color: "#333", whiteSpace: "pre-line" }}>
            {config.page_contact}
          </div>
        ) : (
          <p style={{ fontSize: 15, color: "#444", lineHeight: 1.9, marginBottom: 28 }}>
            వార్తా సూచనలు, సవరణలు, ప్రకటనలు, పాఠకుల స్పందనలు — దేని కోసమైనా మమ్మల్ని సంప్రదించవచ్చు.
            వార్తల్లో పొరపాట్లు కనిపిస్తే మా{" "}
            <Link href={ph("/corrections-policy")} style={{ color: "var(--color-brand, #C41E3A)" }}>సవరణల విధానం</Link> ప్రకారం
            ఎడిటోరియల్ డెస్క్‌కు తెలియజేయండి — తగిన విధంగా పరిశీలించి సరిదిద్దుతాము.
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div style={card}>
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16, color: "#111" }}>Editorial / ఎడిటోరియల్ డెస్క్</h3>
            <p style={{ fontSize: 14, color: "#555", lineHeight: 2 }}>
              Email: <a href={`mailto:${editorialEmail}`} style={{ color: "var(--color-brand, #C41E3A)" }}>{editorialEmail}</a><br />
              News tips / వార్తా సూచనలు: <a href={`mailto:${newsEmail}`} style={{ color: "var(--color-brand, #C41E3A)" }}>{newsEmail}</a><br />
              Corrections: see <Link href={ph("/corrections-policy")} style={{ color: "var(--color-brand, #C41E3A)" }}>corrections policy</Link>
            </p>
          </div>

          <div style={card}>
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16, color: "#111" }}>Advertising / ప్రకటనలు</h3>
            <p style={{ fontSize: 14, color: "#555", lineHeight: 2 }}>
              Email: <a href={`mailto:${adsEmail}`} style={{ color: "var(--color-brand, #C41E3A)" }}>{adsEmail}</a><br />
              {phone && <>Phone: <a href={`tel:${phone.replace(/\s+/g, "")}`} style={{ color: "var(--color-brand, #C41E3A)" }}>{phone}</a><br /></>}
              Tariffs &amp; banners: <Link href={ph("/ownership")} style={{ color: "var(--color-brand, #C41E3A)" }}>ad policy</Link>
            </p>
          </div>

          <div style={card}>
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16, color: "#111" }}>Grievances / ఫిర్యాదులు</h3>
            <p style={{ fontSize: 14, color: "#555", lineHeight: 2 }}>
              Grievance Officer: <a href={`mailto:${grievanceEmail}`} style={{ color: "var(--color-brand, #C41E3A)" }}>{grievanceEmail}</a><br />
              Under Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021.
            </p>
          </div>

          <div style={card}>
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16, color: "#111" }}>Office / ప్రధాన కార్యాలయం</h3>
            <p style={{ fontSize: 14, color: "#555", lineHeight: 2 }}>
              {address ? (
                <>
                  {address}<br />
                </>
              ) : null}
              General: <a href={`mailto:${generalEmail}`} style={{ color: "var(--color-brand, #C41E3A)" }}>{generalEmail}</a>
              {phone && <><br />Phone: <a href={`tel:${phone.replace(/\s+/g, "")}`} style={{ color: "var(--color-brand, #C41E3A)" }}>{phone}</a></>}
            </p>
          </div>
        </div>
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
