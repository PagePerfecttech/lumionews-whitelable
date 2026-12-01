// Spec #4 K2 (#247) - /mandi-prices page.
//
// Single canonical URL using the existing MandiPrice model. Filter by
// commodity + market name client-side; daily-updated server-side.

import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { prisma } from "@rayalaseema/db";
import { buildBreadcrumbListSchema, stringifyJsonLd } from "@rayalaseema/seo-schema";
import { resolveRequestTenant, tenantCanonicalUrl } from "@/lib/request-tenant";
import { isFeatureAllowed } from "@/lib/saas-license";
import { Button } from "@/components/ui/button";
import { ShoppingBag } from "lucide-react";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const reqTenant = await resolveRequestTenant();
  const brand = reqTenant.nameLocal || reqTenant.name || "NewsLinks";
  const canonical = tenantCanonicalUrl(reqTenant, "/mandi-prices");

  return {
    title: `Today's mandi prices - ఈరోజు మండీ ధరలు | ${brand}`,
    description:
      `Latest commodity prices from regional agricultural markets. Chilli, cotton, turmeric, paddy, groundnut, maize, tomato, onion rates. Updated daily on ${brand}.`,
    alternates: { canonical },
    openGraph: {
      title: `Today's mandi prices - ఈరోజు మండీ ధరలు | ${brand}`,
      description: "Daily commodity rates from agricultural mandis.",
      url: canonical,
      type: "website",
      locale: "te_IN",
    },
  };
}

export default async function MandiPricesPage() {
  const reqTenant = await resolveRequestTenant();
  const tenantSlug = reqTenant.slug || undefined;

  const isMandiAllowed = await isFeatureAllowed("enableMandiRates", tenantSlug);
  if (!isMandiAllowed) {
    return (
      <div style={{ minHeight: "100vh", background: "#f8fafc" }}>
        <SiteHeader />
        <main style={{ maxWidth: 760, margin: "64px auto", padding: "0 20px", textAlign: "center" }}>
          <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 16, padding: "56px 24px", boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)" }}>
            <div style={{ width: 68, height: 68, borderRadius: "50%", background: "#fef3c7", color: "#d97706", display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: 20 }}>
              <ShoppingBag size={34} />
            </div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: "#0f172a", marginBottom: 10 }}>మండీ ధరల ఫీచర్ అందుబాటులో లేదు</h1>
            <p style={{ fontSize: 15, color: "#64748b", maxWidth: 520, margin: "0 auto 26px", lineHeight: 1.7 }}>
              ఈ దినపత్రిక సబ్‌స్క్రిప్షన్ ప్లాన్‌లో వ్యవసాయ మార్కెట్ ధరల విడ్జెట్ ప్రస్తుతం చేర్చబడలేదు. తాజా వార్తల కోసం మా వెబ్‌సైట్ హోమ్‌పేజీని సందర్శించండి.
            </p>
            <Button asChild size="lg" style={{ background: "var(--brand, #B91414)", color: "#fff", fontWeight: 700 }}>
              <a href={reqTenant.pathPrefix || "/"}>తాజా వార్తల హోమ్‌పేజీకి వెళ్లండి &rarr;</a>
            </Button>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const siteUrl = reqTenant.siteUrl;
  const tenantName = reqTenant.nameLocal || reqTenant.name || "News Portal";
  const tenantFilter = reqTenant.tenantId
    ? { OR: [{ tenantId: reqTenant.tenantId }, { tenantId: null }] }
    : { tenantId: null };

  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const rows = await prisma.mandiPrice.findMany({
    where: { active: true, date: { gte: yesterday }, ...tenantFilter },
    orderBy: [{ commodity: "asc" }, { market: "asc" }, { date: "desc" }],
  });

  type Row = typeof rows[number];
  const byCommodity = new Map<string, Row[]>();
  for (const r of rows) {
    const key = r.commodityEn;
    if (!byCommodity.has(key)) byCommodity.set(key, []);
    byCommodity.get(key)!.push(r);
  }

  const breadcrumbLd = buildBreadcrumbListSchema({
    items: [{ name: "Home", url: siteUrl }, { name: "Today's mandi prices" }],
  });
  const articleLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: "Today's mandi prices across regional markets",
    description: "Latest commodity prices - chilli, cotton, turmeric, paddy, groundnut, maize, tomato, onion - from major AP mandis.",
    datePublished: rows[0]?.date.toISOString() || new Date().toISOString(),
    dateModified: rows[0]?.date.toISOString() || new Date().toISOString(),
    publisher: { "@type": "NewsMediaOrganization", name: tenantName, url: siteUrl },
    mainEntityOfPage: { "@type": "WebPage", "@id": tenantCanonicalUrl(reqTenant, "/mandi-prices") },
    inLanguage: "te",
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: stringifyJsonLd(breadcrumbLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: stringifyJsonLd(articleLd as any) }} />
      <SiteHeader />
      <main style={{ maxWidth: 1000, margin: "0 auto", padding: "40px 16px" }}>
        <h1 style={{ fontSize: 30, fontWeight: 900, color: "#111", marginBottom: 4 }}>
          Today's mandi prices
        </h1>
        <p style={{ fontSize: 14, color: "#888", marginBottom: 24 }}>
          ఈరోజు మండీ ధరలు · Updated {rows[0]?.date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) || "-"}
        </p>

        {byCommodity.size === 0 ? (
          <p style={{ fontSize: 14, color: "#888", padding: 24, textAlign: "center", background: "#fff", borderRadius: 8 }}>
            No mandi prices uploaded for today. Check back after 11am IST.
          </p>
        ) : (
          <div style={{ display: "grid", gap: 16 }}>
            {[...byCommodity.entries()].map(([commodity, list]) => (
              <div key={commodity} style={{ background: "#fff", borderRadius: 10, padding: 18, border: "1px solid #e5e7eb" }}>
                <h2 style={{ fontSize: 18, fontWeight: 800, color: "#111", marginBottom: 4 }}>
                  {list[0].commodity} <span style={{ fontSize: 13, color: "#888", fontWeight: 500 }}>· {commodity}</span>
                </h2>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14, marginTop: 6 }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
                      <th style={{ textAlign: "left", padding: "6px 8px", color: "#666" }}>Market</th>
                      <th style={{ textAlign: "right", padding: "6px 8px", color: "#666" }}>{list[0].unit}</th>
                      <th style={{ textAlign: "right", padding: "6px 8px", color: "#666" }}>Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((r) => (
                      <tr key={r.id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                        <td style={{ padding: "8px" }}>
                          {r.market} <span style={{ color: "#888", fontSize: 12 }}>({r.marketEn})</span>
                        </td>
                        <td style={{ padding: "8px", textAlign: "right", fontFamily: "monospace", fontWeight: 600 }}>
                          ₹{r.price.toLocaleString("en-IN")}
                        </td>
                        <td style={{ padding: "8px", textAlign: "right", color: r.change > 0 ? "#16a34a" : r.change < 0 ? "#dc2626" : "#888" }}>
                          {r.change > 0 ? "+" : ""}{r.change.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}

        <p style={{ fontSize: 12, color: "#888", marginTop: 24, lineHeight: 1.6 }}>
          Prices are wholesale arrivals per quintal at the named mandi. Retail prices vary. Source: editorial desk
          + agmarknet.gov.in.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
