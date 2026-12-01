// Spec #4 K1 (#246) - /gold-rate page.
//
// Single canonical URL. Daily-updated table of gold + silver rates across
// all 22 Telugu commerce cities in Andhra Pradesh and Telangana.

import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { TodayGoldRate } from "@/components/today-gold-rate";
import { prisma } from "@rayalaseema/db";
import { getSiteConfig } from "@/lib/db-queries";
import { CITIES, CITY_OFFSETS } from "@/lib/jobs/fetch-precious-metals";
import { buildBreadcrumbListSchema, stringifyJsonLd } from "@rayalaseema/seo-schema";
import { resolveRequestTenant, tenantCanonicalUrl } from "@/lib/request-tenant";
import { isFeatureAllowed } from "@/lib/saas-license";
import { Button } from "@/components/ui/button";
import { Coins } from "lucide-react";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = reqTenant.nameLocal || reqTenant.name || config.site_title || "News";
  const canonical = tenantCanonicalUrl(reqTenant, "/gold-rate");
  const title = `Gold & Silver Rate Today - తాజా బంగారం, వెండి ధరలు | ${brand}`;
  const desc = `Today's gold (22K, 24K) and silver rates across regional cities on ${brand}. Daily market rates updated live.`;

  return {
    title,
    description: desc,
    alternates: { canonical },
    openGraph: {
      title,
      description: desc,
      url: canonical,
      type: "website",
      locale: "te_IN",
    },
  };
}

interface CityRateData {
  cityEn: string;
  cityTe: string;
  gold24k: number;
  gold22k: number;
  silver: number;
  updatedAt: string;
  source: string;
}

export default async function GoldRatePage() {
  const reqTenant = await resolveRequestTenant();
  const tenantSlug = reqTenant.slug || undefined;

  const isGoldAllowed = await isFeatureAllowed("enablePreciousMetals", tenantSlug);
  if (!isGoldAllowed) {
    return (
      <div style={{ minHeight: "100vh", background: "#f8fafc" }}>
        <SiteHeader />
        <main style={{ maxWidth: 760, margin: "64px auto", padding: "0 20px", textAlign: "center" }}>
          <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 16, padding: "56px 24px", boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)" }}>
            <div style={{ width: 68, height: 68, borderRadius: "50%", background: "#fef3c7", color: "#d97706", display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: 20 }}>
              <Coins size={34} />
            </div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: "#0f172a", marginBottom: 10 }}>బంగారం & వెండి ధరల విడ్జెట్ అందుబాటులో లేదు</h1>
            <p style={{ fontSize: 15, color: "#64748b", maxWidth: 520, margin: "0 auto 26px", lineHeight: 1.7 }}>
              ఈ దినపత్రిక సబ్‌స్క్రిప్షన్ ప్లాన్‌లో మార్కెట్ ధరల విడ్జెట్ ప్రస్తుతం చేర్చబడలేదు. తాజా వార్తల కోసం మా వెబ్‌సైట్ హోమ్‌పేజీని సందర్శించండి.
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

  const config = await getSiteConfig(tenantSlug);
  const siteTitle = reqTenant.name || config.site_title || "News";
  const siteTitleLocal = reqTenant.nameLocal || config.site_title_local || "వార్తలు";

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const tenantFilter = reqTenant.tenantId
    ? { OR: [{ tenantId: reqTenant.tenantId }, { tenantId: null }] }
    : { tenantId: null };

  // Latest rows within the current 48h window.
  const dbRows = await prisma.preciousMetalRate.findMany({
    where: { active: true, date: { gte: new Date(today.getTime() - 48 * 60 * 60 * 1000) }, ...tenantFilter },
    orderBy: [{ date: "desc" }],
  });

  // Base spot rates derived from DB or calibrated fallback
  let baseGold24 = 7650;
  let baseSilver = 96;
  let rateSource = "Editorial Desk / Spot";
  let latestDate = new Date();

  // If DB rows exist, determine base from Hyderabad or first available city
  const hydRow = dbRows.find((r) => r.city === "Hyderabad" && r.metal === "GOLD" && r.purity === "24K");
  if (hydRow) {
    baseGold24 = hydRow.pricePerGram;
    rateSource = hydRow.source || "Editorial Desk / Spot";
    latestDate = hydRow.date;
  } else if (dbRows.length > 0) {
    const firstGold = dbRows.find((r) => r.metal === "GOLD" && r.purity === "24K");
    if (firstGold) {
      baseGold24 = firstGold.pricePerGram;
      rateSource = firstGold.source || "Editorial Desk / Spot";
      latestDate = firstGold.date;
    }
  }

  const hydSilver = dbRows.find((r) => r.city === "Hyderabad" && r.metal === "SILVER");
  if (hydSilver) {
    baseSilver = hydSilver.pricePerGram;
  } else {
    const firstSilver = dbRows.find((r) => r.metal === "SILVER");
    if (firstSilver) baseSilver = firstSilver.pricePerGram;
  }

  // Construct complete city-wise list for all 22 cities
  const cityRates: CityRateData[] = CITIES.map((c) => {
    const offset = CITY_OFFSETS[c.en] || { gold: 0, silver: 0, platinum: 0 };
    const cityDb24 = dbRows.find((r) => r.city === c.en && r.metal === "GOLD" && r.purity === "24K");
    const cityDb22 = dbRows.find((r) => r.city === c.en && r.metal === "GOLD" && r.purity === "22K");
    const cityDbSil = dbRows.find((r) => r.city === c.en && r.metal === "SILVER");

    const gold24k = cityDb24 ? cityDb24.pricePerGram : Math.round(baseGold24 + offset.gold);
    const gold22k = cityDb22 ? cityDb22.pricePerGram : Math.round(gold24k * 0.916);
    const silver = cityDbSil ? cityDbSil.pricePerGram : Math.round(baseSilver + offset.silver);

    return {
      cityEn: c.en,
      cityTe: c.te,
      gold24k,
      gold22k,
      silver,
      updatedAt: latestDate.toLocaleDateString("te-IN", { dateStyle: "medium" }),
      source: rateSource,
    };
  });

  const siteUrl = reqTenant.siteUrl;

  const breadcrumbLd = buildBreadcrumbListSchema({
    items: [{ name: "Home", url: siteUrl }, { name: "Gold rate today" }],
  });

  const articleLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: `ఈరోజు బంగారం, వెండి ధరలు - అన్ని నగరాలు | ${siteTitle}`,
    description: `22K + 24K బంగారం మరియు వెండి తాజా ధరలు - హైదరాబాద్, విజయవాడ, విశాఖపట్నం, తిరుపతి, కర్నూలు, అనంతపురం, వరంగల్ తదితర 22 నగరాలు.`,
    datePublished: latestDate.toISOString(),
    dateModified: latestDate.toISOString(),
    publisher: { "@type": "NewsMediaOrganization", name: siteTitle, url: siteUrl },
    mainEntityOfPage: { "@type": "WebPage", "@id": `${siteUrl}/gold-rate` },
    inLanguage: "te",
  };

  const fmtInr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

  return (
    <div className="min-h-screen bg-gray-50">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: stringifyJsonLd(breadcrumbLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: stringifyJsonLd(articleLd as any) }} />
      <SiteHeader />
      <main style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 16px" }}>
        <div style={{ marginBottom: 24 }}>
          <h1 style={{ fontSize: 28, fontWeight: 900, color: "#111", marginBottom: 6 }}>
            ఈరోజు బంగారం, వెండి ధరలు · Gold &amp; Silver Rates Today
          </h1>
          <p style={{ fontSize: 14, color: "#64748b" }}>
            ఆంధ్రప్రదేశ్ మరియు తెలంగాణలోని 22 ప్రధాన నగరాల తాజా మార్కెట్ రేట్లు · {latestDate.toLocaleString("te-IN", { dateStyle: "medium", timeStyle: "short" })}
          </p>
        </div>

        {/* Andhra Pradesh State Today's Gold Rate Live Card */}
        <div style={{ marginBottom: 28 }}>
          <TodayGoldRate />
        </div>

        {/* Quick Summary Table: All Cities Comparison */}
        <div style={{ background: "#fff", borderRadius: 12, padding: "20px 24px", border: "1px solid #e2e8f0", marginBottom: 32, boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
          <h2 style={{ fontSize: 20, fontWeight: 800, color: "#1e293b", marginBottom: 14, display: "flex", alignItems: "center", gap: 8 }}>
            <span>🏛️</span> అన్ని నగరాల ధరల పట్టిక (All 22 Cities Table)
          </h2>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
              <thead>
                <tr style={{ background: "#f8fafc", borderBottom: "2px solid #cbd5e1", textAlign: "left" }}>
                  <th style={{ padding: "12px 14px", fontWeight: 700, color: "#334155" }}>నగరం / City</th>
                  <th style={{ padding: "12px 14px", fontWeight: 700, color: "#b45309", textAlign: "right" }}>22K Gold (10g)</th>
                  <th style={{ padding: "12px 14px", fontWeight: 700, color: "#b45309", textAlign: "right" }}>24K Gold (10g)</th>
                  <th style={{ padding: "12px 14px", fontWeight: 700, color: "#475569", textAlign: "right" }}>Silver (1 Kg)</th>
                </tr>
              </thead>
              <tbody>
                {cityRates.map((c, i) => (
                  <tr key={c.cityEn} style={{ borderBottom: "1px solid #f1f5f9", background: i % 2 === 0 ? "#fff" : "#fafafa" }}>
                    <td style={{ padding: "10px 14px", fontWeight: 700, color: "#0f172a" }}>
                      {c.cityTe} <span style={{ fontSize: 12, color: "#64748b", fontWeight: 500 }}>({c.cityEn})</span>
                    </td>
                    <td style={{ padding: "10px 14px", textAlign: "right", fontFamily: "monospace", fontWeight: 700, color: "#b45309" }}>
                      {fmtInr(c.gold22k * 10)} <span style={{ fontSize: 11, color: "#94a3b8" }}>({fmtInr(c.gold22k)}/g)</span>
                    </td>
                    <td style={{ padding: "10px 14px", textAlign: "right", fontFamily: "monospace", fontWeight: 700, color: "#d97706" }}>
                      {fmtInr(c.gold24k * 10)} <span style={{ fontSize: 11, color: "#94a3b8" }}>({fmtInr(c.gold24k)}/g)</span>
                    </td>
                    <td style={{ padding: "10px 14px", textAlign: "right", fontFamily: "monospace", fontWeight: 700, color: "#475569" }}>
                      {fmtInr(c.silver * 1000)} <span style={{ fontSize: 11, color: "#94a3b8" }}>({fmtInr(c.silver)}/g)</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Detailed Per-City Cards Grid */}
        <h2 style={{ fontSize: 20, fontWeight: 800, color: "#1e293b", marginBottom: 16 }}>
          నగరాల వారీగా పూర్తి వివరాలు (City-wise Detailed Breakdown)
        </h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(310px, 1fr))", gap: 16 }}>
          {cityRates.map((c) => (
            <div key={c.cityEn} style={{ background: "#fff", borderRadius: 10, padding: 18, border: "1px solid #e5e7eb", boxShadow: "0 1px 2px rgba(0,0,0,0.03)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 12, borderBottom: "1px solid #f1f5f9", paddingBottom: 8 }}>
                <h3 style={{ fontSize: 17, fontWeight: 800, color: "#111" }}>
                  {c.cityTe} <span style={{ fontSize: 13, color: "#64748b", fontWeight: 500 }}>({c.cityEn})</span>
                </h3>
                <span style={{ fontSize: 11, color: "#10b981", fontWeight: 700, background: "#ecfdf5", padding: "2px 8px", borderRadius: 99 }}>Live</span>
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <tbody>
                  <tr style={{ borderBottom: "1px solid #f8fafc" }}>
                    <td style={{ padding: "6px 0", color: "#475569" }}>Gold 24K (1 gram)</td>
                    <td style={{ padding: "6px 0", textAlign: "right", fontFamily: "monospace", fontWeight: 700, color: "#d97706" }}>{fmtInr(c.gold24k)}</td>
                  </tr>
                  <tr style={{ borderBottom: "1px solid #f8fafc" }}>
                    <td style={{ padding: "6px 0", color: "#475569" }}>Gold 22K (1 gram)</td>
                    <td style={{ padding: "6px 0", textAlign: "right", fontFamily: "monospace", fontWeight: 700, color: "#b45309" }}>{fmtInr(c.gold22k)}</td>
                  </tr>
                  <tr style={{ borderBottom: "1px solid #f8fafc" }}>
                    <td style={{ padding: "6px 0", color: "#475569" }}>Gold 24K (10 grams)</td>
                    <td style={{ padding: "6px 0", textAlign: "right", fontFamily: "monospace", fontWeight: 700, color: "#d97706" }}>{fmtInr(c.gold24k * 10)}</td>
                  </tr>
                  <tr style={{ borderBottom: "1px solid #f8fafc" }}>
                    <td style={{ padding: "6px 0", color: "#475569" }}>Gold 22K (10 grams)</td>
                    <td style={{ padding: "6px 0", textAlign: "right", fontFamily: "monospace", fontWeight: 700, color: "#b45309" }}>{fmtInr(c.gold22k * 10)}</td>
                  </tr>
                  <tr style={{ borderBottom: "1px solid #f8fafc" }}>
                    <td style={{ padding: "6px 0", color: "#475569" }}>Silver (1 gram)</td>
                    <td style={{ padding: "6px 0", textAlign: "right", fontFamily: "monospace", fontWeight: 700, color: "#475569" }}>{fmtInr(c.silver)}</td>
                  </tr>
                  <tr>
                    <td style={{ padding: "6px 0", color: "#475569" }}>Silver (1 Kg)</td>
                    <td style={{ padding: "6px 0", textAlign: "right", fontFamily: "monospace", fontWeight: 700, color: "#475569" }}>{fmtInr(c.silver * 1000)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ))}
        </div>

        <p style={{ fontSize: 12, color: "#94a3b8", marginTop: 28, lineHeight: 1.6 }}>
          గమనిక: ఇక్కడ పేర్కొన్న ధరలు సూచిక మాత్రమే. నగల తయారీ ఛార్జీలు (Making charges) మరియు జీఎస్టీ (GST) అదనంగా ఉంటాయి. స్థానిక జ్యువెలరీ దుకాణాలలో ధరల్లో స్వల్ప తేడాలు ఉండవచ్చు.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
