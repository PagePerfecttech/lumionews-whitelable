// About page - E-E-A-T trust surface. Dynamically pulls brand, coverage area,
// publisher and editorial details from SiteConfig. Fully white-labeled.

export const dynamic = "force-dynamic";
export const revalidate = 0;

import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getSiteConfig } from "@/lib/db-queries";
import { resolveRequestTenant, tenantCanonicalUrl } from "@/lib/request-tenant";
import { tenantPublicHref } from "@/lib/tenant-links";
import Link from "next/link";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = config.site_title || config.publisher_brand_name || reqTenant.name || "News Portal";
  const brandLocal = config.site_title_local || reqTenant.nameLocal || brand;
  return {
    title: `మా గురించి - About Us | ${brandLocal}`,
    description: `About ${brand} (${brandLocal}) - hyper-local digital Telugu news coverage, editorial mission, standards and publisher details.`,
    alternates: { canonical: tenantCanonicalUrl(reqTenant, "/about") },
  };
}

export default async function AboutPage() {
  const reqTenant = await resolveRequestTenant();
  const ph = (p: string) => tenantPublicHref(p, reqTenant.pathPrefix);
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = config.site_title || config.publisher_brand_name || reqTenant.name || "News Portal";
  const brandLocal = config.site_title_local || reqTenant.nameLocal || brand;
  const legal = config.publisher_legal_name || brand;
  const coverageArea = config.coverage_area || brandLocal;
  const editorialEmail = config.editorial_email || config.contact_email || "";

  return (
    <div className="min-h-screen bg-gray-50">
      <SiteHeader config={config} />
      <main style={{ maxWidth: 800, margin: "0 auto", padding: "40px 16px" }}>
        <h1 style={{ fontSize: 28, fontWeight: 800, marginBottom: 8, color: "#111" }}>మా గురించి</h1>
        <p style={{ fontSize: 16, color: "#888", marginBottom: 32 }}>About {brand}</p>

        {config.page_about ? (
          <div
            className="article-body"
            style={{ fontSize: 16, lineHeight: 2, color: "#333", whiteSpace: "pre-line" }}
          >
            {config.page_about}
          </div>
        ) : (
          <div className="article-body" style={{ fontSize: 16, lineHeight: 2, color: "#333" }}>
            <p>
              డిజిటల్ సమాచార విప్లవంలో ప్రజలకు నిష్పక్షపాత వార్తలను అందించడమే లక్ష్యంగా ఏర్పడిన తెలుగు వార్తా సంస్థ{" "}
              <strong>{brandLocal}</strong> ({brand}). ప్రధాన మీడియా సంస్థల కవరేజీలో తగినంత ప్రాధాన్యం దక్కని
              స్థానిక వార్తలను గ్రామ స్థాయి నుంచి జిల్లా స్థాయి వరకు ప్రతిరోజూ వేగంగా, విశ్వసనీయంగా అందిస్తున్నాం.
            </p>

            <h2>కవరేజీ పరిధి</h2>
            <p>
              {coverageArea} — మా ప్రధాన దృష్టి. క్షేత్రస్థాయి రిపోర్టింగ్, విశ్లేషణలు, రాజకీయ, సామాజిక అంశాలతో పాటు
              ఆంధ్రప్రదేశ్, జాతీయ, అంతర్జాతీయ పరిణామాలు, సినిమా, క్రీడలు, వ్యాపారం, రాశి ఫలాలు, మార్కెట్ ధరలు తదితర
              అంశాలను పాఠకులకు నిరంతరం చేరవేస్తున్నాం.
            </p>

            <h2>సంపాదకీయ ప్రమాణాలు</h2>
            <p>
              ప్రతి కథనం మా <Link href={ph("/editorial-standards")}>సంపాదకీయ ప్రమాణాలకు</Link> లోబడి ఉంటుంది.
              పొరపాటు జరిగినప్పుడు <Link href={ph("/corrections-policy")}>సవరణల విధానం</Link> ప్రకారం బహిరంగంగా
              సరిదిద్దుతాం. మా <Link href={ph("/ethics-policy")}>నైతిక నియమావళి</Link>,{" "}
              <Link href={ph("/diversity-policy")}>వైవిధ్య విధానం</Link>, <Link href={ph("/feedback-policy")}>పాఠకుల అభిప్రాయాల విధానం</Link>{" "}
              అన్నీ బహిరంగంగా ప్రచురితమై ఉన్నాయి. సంపాదకీయ బాధ్యతలు నిర్వహించే బృందం వివరాలు{" "}
              <Link href={ph("/masthead")}>మాస్ట్‌హెడ్</Link> పేజీలో ఉన్నాయి.
            </p>

            <h2>Who we are</h2>
            <p>
              {brand} ({brandLocal}) is a digital news publication committed to independent, high-integrity
              journalism. The publication is operated by {legal}. Details of ownership and funding are published
              on our <Link href={ph("/ownership")}>ownership page</Link>, and the editorial team on the{" "}
              <Link href={ph("/masthead")}>masthead</Link>.
            </p>

            <h2>Editorial independence</h2>
            <p>
              News coverage and editorial opinions are decided by the editorial team alone, under our
              published <Link href={ph("/editorial-standards")}>editorial standards</Link>. Advertising is
              clearly labelled and has no influence on coverage. Errors are corrected openly under our{" "}
              <Link href={ph("/corrections-policy")}>corrections policy</Link>.
            </p>

            {editorialEmail && (
              <>
                <h2>సంప్రదింపు వివరాలు</h2>
                <p>
                  వార్తా సమాచారం, సవరణలు, ఇతర సంప్రదింపుల కోసం{" "}
                  <Link href={ph("/contact")}>సంప్రదింపు పేజీ</Link> చూడవచ్చు. ఎడిటోరియల్ డెస్క్:{" "}
                  <a href={`mailto:${editorialEmail}`}>{editorialEmail}</a>
                </p>
              </>
            )}
          </div>
        )}
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
