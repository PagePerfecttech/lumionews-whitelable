import type { Metadata } from "next";
import { headers } from "next/headers";
import { prisma } from "@rayalaseema/db";
import { SiteHeader } from "@/components/site-header";
import { Newspaper } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EpaperViewer } from "@/components/epaper-viewer";
import { EpaperSearchInline } from "@/components/epaper-search-inline";
import { EpaperDatePicker } from "@/components/epaper-date-picker";
import { getSiteConfig } from "@/lib/db-queries";
import { isFeatureAllowed } from "@/lib/saas-license";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";

export const dynamic = "force-dynamic";

// Share card shows the CURRENT front page, not a generic logo tile - a
// WhatsApp/Facebook share of /epaper sells today's actual paper. Falls back
// to the site-wide OG image (resolved via metadataBase) when nothing is
// published yet.
export async function generateMetadata(): Promise<Metadata> {
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);
  const tenantSlug = reqTenant.slug || undefined;
  const [latest, config] = await Promise.all([
    prisma.epaperEdition.findFirst({
      where: {
        active: true,
        ...tenantWhere,
        OR: [
          { status: "ready" },
          { workflowState: "PUBLISHED", pages: { some: { imageUrl: { not: "" } } } },
        ],
        NOT: { workflowState: "KILLED" },
      },
      orderBy: { date: "desc" },
      select: { pages: { where: { pageNumber: 1 }, select: { imageUrl: true }, take: 1 } },
    }).catch(() => null),
    getSiteConfig(tenantSlug).catch(() => ({} as Record<string, string>)),
  ]);
  const front = latest?.pages[0]?.imageUrl;
  const brandTitle = reqTenant.nameLocal || reqTenant.name || config.site_title || "News";
  const canonical = `${reqTenant.siteUrl}/epaper`;
  return {
    title: `ఈ-పేపర్ | ${brandTitle}`,
    description: `${brandTitle} ఈ-పేపర్ - ప్రధాన + జిల్లా ఎడిషన్లు.`,
    alternates: { canonical },
    openGraph: {
      title: `ఈ-పేపర్ | ${brandTitle}`,
      url: canonical,
      type: "website",
      locale: "te_IN",
      ...(front ? { images: [front] } : {}),
    },
    ...(front ? { twitter: { card: "summary_large_image", images: [front] } } : {}),
  };
}

const EDITION_NAMES: Record<string, string> = {
  main: "ప్రధాన ఎడిషన్",
  kurnool: "కర్నూలు", nandyal: "నంద్యాల", ananthapuramu: "అనంతపురం",
  "sri-sathya-sai": "శ్రీ సత్యసాయి", kadapa: "కడప", annamayya: "అన్నమయ్య",
  tirupati: "తిరుపతి", chittoor: "చిత్తూరు",
};

function teluguDate(d: Date): string {
  if (!d || isNaN(d.getTime())) d = new Date();
  const months = ["జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జులై", "ఆగస్టు", "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్"];
  const days = ["ఆదివారం", "సోమవారం", "మంగళవారం", "బుధవారం", "గురువారం", "శుక్రవారం", "శనివారం"];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()] || ""} ${d.getUTCFullYear()}, ${days[d.getUTCDay()] || ""}`;
}


export default async function EpaperPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; edition?: string }>;
}) {
  const { date, edition } = await searchParams.catch(() => ({} as { date?: string; edition?: string }));
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);
  const tenantSlug = reqTenant.slug || undefined;
  const config = await getSiteConfig(tenantSlug).catch(() => ({} as Record<string, string>));
  const brandTitle = reqTenant.nameLocal || reqTenant.name || (config as Record<string, string>).site_title || "NewsLinks";
  const editionKey = edition || "main";

  // SaaS Plan Feature Gate: Check if digital ePaper is enabled for this publication tier
  const isEpaperAllowed = await isFeatureAllowed("enableEpaper", tenantSlug);
  if (!isEpaperAllowed) {
    return (
      <div style={{ minHeight: "100vh", background: "#f8fafc" }}>
        <SiteHeader />
        <main style={{ maxWidth: 760, margin: "64px auto", padding: "0 20px", textAlign: "center" }}>
          <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 16, padding: "56px 24px", boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)" }}>
            <div style={{ width: 68, height: 68, borderRadius: "50%", background: "#fef3c7", color: "#d97706", display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: 20 }}>
              <Newspaper size={34} />
            </div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: "#0f172a", marginBottom: 10 }}>డిజిటల్ ఈ-పేపర్ అందుబాటులో లేదు</h1>
            <p style={{ fontSize: 15, color: "#64748b", maxWidth: 520, margin: "0 auto 26px", lineHeight: 1.7 }}>
              ఈ దినపత్రిక సబ్‌స్క్రిప్షన్ ప్లాన్‌లో ఈ-పేపర్ ఎడిషన్ ప్రస్తుతం చేర్చబడలేదు. తాజా వార్తలు మరియు బ్రేకింగ్ అప్‌డేట్స్ కోసం మా వెబ్‌సైట్ హోమ్‌పేజీని సందర్శించండి.
            </p>
            <Button asChild size="lg" style={{ background: "var(--brand, #B91414)", color: "#fff", fontWeight: 700 }}>
              <a href={reqTenant.pathPrefix || "/"}>తాజా వార్తల హోమ్‌పేజీకి వెళ్లండి &rarr;</a>
            </Button>
          </div>
        </main>
      </div>
    );
  }

  // On the epaper.* subdomain the /epaper subtree is served at the root, so
  // emit root-relative links instead of "/epaper..." to keep URLs clean.
  const headerList = await headers();
  const host = (headerList.get("host") || "").toLowerCase();
  const onSub = host.startsWith("epaper.");

  // Ready editions, newest first. Explicitly exclude KILLED workflow state.
  let editions: Array<{ id: string; date: Date; edition: string }> = [];
  try {
    editions = await prisma.epaperEdition.findMany({
      where: {
        active: true,
        ...tenantWhere,
        OR: [
          { status: "ready" },
          { workflowState: "PUBLISHED", pages: { some: { imageUrl: { not: "" } } } },
        ],
        NOT: { workflowState: "KILLED" },
      },
      orderBy: { date: "desc" },
      select: { id: true, date: true, edition: true },
      take: 200,
    });
  } catch (dbErr) {
    console.error("[epaper] Failed to fetch editions:", dbErr);
  }

  const dates = [...new Set(editions.map((e) => e.date.toISOString().slice(0, 10)))];
  const todayStr = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  // Default to the MOST RECENT published edition, not "today" - today's edition
  // is often not rendered yet, which would leave the reader on an empty date.
  const selDate = (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) ? date : (dates[0] ?? todayStr);

  let selected: any = null;
  if (selDate) {
    try {
      selected = await prisma.epaperEdition.findFirst({
        where: {
          date: new Date(`${selDate}T00:00:00.000Z`),
          edition: editionKey,
          ...tenantWhere,
          OR: [
            { status: "ready" },
            { workflowState: "PUBLISHED", pages: { some: { imageUrl: { not: "" } } } },
          ],
          active: true,
          NOT: { workflowState: "KILLED" },
        },
        include: { pages: { orderBy: { pageNumber: "asc" } } },
      });
      // Fallback: if exact UTC midnight wasn't found, try finding by date range
      if (!selected) {
        const start = new Date(`${selDate}T00:00:00.000Z`);
        const end = new Date(start.getTime() + 86400000);
        selected = await prisma.epaperEdition.findFirst({
          where: {
            date: { gte: start, lt: end },
            edition: editionKey,
            ...tenantWhere,
            OR: [
              { status: "ready" },
              { workflowState: "PUBLISHED", pages: { some: { imageUrl: { not: "" } } } },
            ],
            active: true,
            NOT: { workflowState: "KILLED" },
          },
          include: { pages: { orderBy: { pageNumber: "asc" } } },
        });
        if (!selected && editionKey !== "main") {
          selected = await prisma.epaperEdition.findFirst({
            where: {
              date: { gte: start, lt: end },
              edition: "main",
              ...tenantWhere,
              OR: [
                { status: "ready" },
                { workflowState: "PUBLISHED", pages: { some: { imageUrl: { not: "" } } } },
              ],
              active: true,
              NOT: { workflowState: "KILLED" },
            },
            include: { pages: { orderBy: { pageNumber: "asc" } } },
          });
        }
      }
    } catch (selErr) {
      console.error("[epaper] Failed to load selected edition:", selErr);
    }
  }

  // District editions available for the selected date (excluding "main")
  const districtEditions = selDate
    ? editions
      .filter((e) => e.date.toISOString().slice(0, 10) === selDate)
      .map((e) => e.edition)
      .filter((ek) => ek !== "main")
    : [];

  const hasViewer = !!(selected && selected.pages.length > 0);

  return (
    <div className="min-h-screen" style={{ background: "#fff" }}>
      <SiteHeader config={config} breakingNews={[]} />

      {/* ── Brand bar ── only when the viewer is NOT shown. When an edition is
          open, the title + search live inside the viewer toolbar (one bar). */}
      {!hasViewer && (
        <div style={{ background: "var(--brand)", position: "relative", zIndex: 40 }}>
          <div style={{ maxWidth: 1280, margin: "0 auto", padding: "12px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <span style={{ fontFamily: "var(--font-telugu-heading), serif", fontSize: 26, lineHeight: 1, fontWeight: 800, color: "#fff" }}>
                  ఈ-పేపర్
                </span>
                {/* Same white-text date trigger the viewer toolbar uses - the
                    date picker is ALWAYS reachable, even with nothing published. */}
                <EpaperDatePicker
                  availableDates={dates}
                  selectedDate={selDate}
                  editionKey={editionKey}
                  districtEditions={districtEditions}
                  onSub={onSub}
                  toolbarMode
                />
              </div>
              <EpaperSearchInline />
            </div>
          </div>
        </div>
      )}

      <main style={{ maxWidth: 1280, margin: "0 auto", padding: hasViewer ? "16px 12px 24px" : "0 12px 24px" }}>
        {/* District edition pills above the viewer / empty state. The date
            picker itself always lives in a red bar: the brand bar when no
            edition is open, the viewer toolbar when one is. */}
        {districtEditions.length > 0 && (
          <div className="pt-4 pb-2">
            <EpaperDatePicker
              availableDates={dates}
              selectedDate={selDate}
              editionKey={editionKey}
              districtEditions={districtEditions}
              onSub={onSub}
              editionsOnly
            />
          </div>
        )}

        {/* E-paper viewer */}
        {selected && selected.pages.length > 0 ? (
          <EpaperViewer
            // Remount per edition: picking another date must swap the WHOLE
            // viewer (pages, PDF link, back to page 1) instead of reusing the
            // previous edition's client state.
            key={selected.id}
            brandName={brandTitle}
            pages={selected.pages.map((p: any) => ({
              pageNumber: p.pageNumber,
              label: p.label,
              imageUrl: p.imageUrl,
              hotspots: (p.hotspots as any) || [],
            }))}
            pdfUrl={selected.pdfUrl}
            editionId={selected.id}
            dateLabel={editionKey !== "main" ? (EDITION_NAMES[editionKey] || editionKey) : ""}
            titleSlot={<span>ఈ-పేపర్</span>}
            searchSlot={<EpaperSearchInline />}
            dateSlot={
              selDate ? (
                <EpaperDatePicker
                  availableDates={dates}
                  selectedDate={selDate}
                  editionKey={editionKey}
                  districtEditions={districtEditions}
                  onSub={onSub}
                  toolbarMode
                />
              ) : undefined
            }
          />
        ) : (
          <div
            style={{
              background: "#fff", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 14,
              padding: "72px 24px", textAlign: "center", marginTop: 16,
              fontFamily: "var(--font-telugu-body), sans-serif",
              display: "flex", flexDirection: "column", alignItems: "center",
            }}
          >
            <div style={{
              width: 84, height: 84, borderRadius: 999, display: "flex", alignItems: "center", justifyContent: "center",
              background: "#FEF2F2", color: "var(--brand, #B91414)", marginBottom: 20,
            }}>
              <Newspaper size={38} />
            </div>
            <h2 style={{ fontFamily: "var(--font-telugu-heading), serif", fontSize: 24, fontWeight: 800, color: "#111", margin: 0 }}>
              ఈ ఎడిషన్ త్వరలో అందుబాటులోకి వస్తుంది
            </h2>
            <p style={{ fontSize: 15, color: "#6b7280", margin: "12px 0 0", maxWidth: 460, lineHeight: 1.8 }}>
              {teluguDate(new Date(selDate))} ఈ-పేపర్ ఇంకా ప్రచురించబడలేదు.
              ప్రచురించిన వెంటనే ఇక్కడే కనిపిస్తుంది.
            </p>
            {dates.length === 0 && (
              <div style={{ marginTop: 22, maxWidth: 520, background: "#f8fafc", padding: "14px 18px", borderRadius: 10, border: "1px dashed #cbd5e1" }}>
                <p style={{ fontSize: 13, color: "#475569", margin: 0, lineHeight: 1.6 }}>
                  <strong>నిర్వాహకుల సూచన:</strong> మీ దినపత్రిక ప్రింట్ PDF లేదా పేజీలను అడ్మిన్ డాష్‌బోర్డ్ <code>/epaper</code> నందు <strong>Upload Edition</strong> బటన్ ద్వారా నేరుగా అప్‌లోడ్ చేసి క్షణాల్లో ప్రచురించవచ్చు.
                </p>
              </div>
            )}
            {dates[0] && dates[0] !== selDate && (
              <Button asChild size="lg" style={{ marginTop: 26, background: "var(--brand, #B91414)", color: "#fff", fontWeight: 700, fontFamily: "var(--font-telugu-body), sans-serif" }}>
                <a href={onSub ? `/?date=${dates[0]}&edition=${editionKey}` : `${reqTenant.pathPrefix}/epaper?date=${dates[0]}&edition=${editionKey}`}>
                  తాజా ఎడిషన్ చదవండి ({teluguDate(new Date(dates[0]))})
                </a>
              </Button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
