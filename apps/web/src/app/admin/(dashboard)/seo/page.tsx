import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma, Prisma } from "@rayalaseema/db";
import { auth } from "@/lib/auth";
import { getSiteConfig } from "@/lib/db-queries";
import { tenantAdminHref, tenantPublicHref } from "@/lib/tenant-links";

export const metadata = { title: "SEO, Sitemap & Feeds | Newsroom CMS" };

const ANALYTICS_KEYS = [
  ["google_analytics_id", "Google Analytics 4"],
  ["google_tag_manager_id", "Google Tag Manager"],
  ["google_adsense_id", "Google AdSense"],
  ["bing_webmaster_id", "Bing Webmaster"],
  ["clarity_project_id", "Microsoft Clarity"],
  ["indexnow_key", "IndexNow (Bing / Yandex)"],
  ["google_news_publisher_id", "Google News Publisher"],
  ["google_site_verification", "Google Search Console Verification"],
];

export default async function SeoDashboardPage() {
  const h = await headers();
  const headerTenantSlug = h.get("x-tenant-slug");
  const isCustomDomain = Boolean(h.get("x-tenant-custom-domain"));
  const tenantPrefix = headerTenantSlug && !isCustomDomain ? `/${headerTenantSlug}` : "";

  const session = await auth();
  if (!session?.user) redirect(`${tenantPrefix}/admin/login`);
  const role = ((session.user as any)?.role as string | undefined) || "";
  if (!["ADMIN", "EDITOR", "SUB_EDITOR"].includes(role)) {
    redirect(`${tenantPrefix}/admin`);
  }

  const tenantId: string | null = (session.user as any)?.tenantId ?? null;
  const tenantWhere = tenantId ? { tenantId } : { tenantId: null };
  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const [
    last24h,
    publishedTotal,
    missingLocation,
    missingImage,
    missingSummary,
    byDistrict,
    configMap,
  ] = await Promise.all([
    prisma.content.count({
      where: { type: "ARTICLE", status: "PUBLISHED", deletedAt: null, ...tenantWhere, publishedAt: { gte: yesterday } },
    }),
    prisma.content.count({
      where: { type: "ARTICLE", status: "PUBLISHED", deletedAt: null, ...tenantWhere },
    }),
    prisma.content.count({
      where: { type: "ARTICLE", status: "PUBLISHED", deletedAt: null, ...tenantWhere, constituencyId: null },
    }),
    prisma.content.count({
      where: { type: "ARTICLE", status: "PUBLISHED", deletedAt: null, ...tenantWhere, featuredImage: null },
    }),
    prisma.content.count({
      where: {
        type: "ARTICLE",
        status: "PUBLISHED",
        deletedAt: null,
        ...tenantWhere,
        OR: [{ summary: null }, { summary: "" }],
      },
    }),
    tenantId
      ? prisma.$queryRaw<Array<{ district: string; n: bigint }>>(Prisma.sql`
          SELECT d."nameEn" as district, COUNT(*)::bigint as n
          FROM contents c
          JOIN constituencies con ON con.id = c."constituencyId"
          JOIN districts d ON d.id = con."districtId"
          WHERE c.type = 'ARTICLE' AND c.status = 'PUBLISHED' AND c."deletedAt" IS NULL AND c."tenantId" = ${tenantId}
          GROUP BY d."nameEn"
          ORDER BY n DESC
        `)
      : prisma.$queryRaw<Array<{ district: string; n: bigint }>>(Prisma.sql`
          SELECT d."nameEn" as district, COUNT(*)::bigint as n
          FROM contents c
          JOIN constituencies con ON con.id = c."constituencyId"
          JOIN districts d ON d.id = con."districtId"
          WHERE c.type = 'ARTICLE' AND c.status = 'PUBLISHED' AND c."deletedAt" IS NULL AND c."tenantId" IS NULL
          GROUP BY d."nameEn"
          ORDER BY n DESC
        `),
    getSiteConfig(headerTenantSlug || undefined).catch(() => ({} as Record<string, string>)),
  ]);

  const ah = (p: string) => tenantAdminHref(p, tenantPrefix);
  const ph = (p: string) => tenantPublicHref(p, tenantPrefix);

  const feedLinks = [
    { label: "Sitemap Index XML", href: ph("/sitemap-index.xml") },
    { label: "Google News Sitemap XML", href: ph("/news-sitemap.xml") },
    { label: "Sections & Hubs Sitemap", href: ph("/sitemap-sections.xml") },
    { label: "Web Stories Sitemap", href: ph("/story-sitemap.xml") },
    { label: "Videos Sitemap", href: ph("/video-sitemap.xml") },
    { label: "Latest RSS Feed", href: ph("/rss/latest.xml") },
    { label: "Robots.txt", href: ph("/robots.txt") },
  ];

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f8fafc" }}>
      <main className="admin-main">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 24 }}>
          <div>
            <h1 style={{ fontSize: 26, fontWeight: 800, color: "#0f172a", margin: 0 }}>SEO, Sitemaps & RSS</h1>
            <p style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>
              Publication indexing health, structured data endpoints, and analytics telemetry.
            </p>
          </div>
          <Link
            href={ah("/admin/settings")}
            style={{
              padding: "8px 14px",
              borderRadius: 8,
              background: "#0f172a",
              color: "#fff",
              fontSize: 13,
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            Configure SEO & Analytics IDs →
          </Link>
        </div>

        {/* Stat tiles */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 14, marginBottom: 24 }}>
          <Tile label="Published last 24h" value={last24h} />
          <Tile label="Total published" value={publishedTotal} />
          <Tile label="Missing primary location" value={missingLocation} flag={missingLocation > 0 ? "warn" : "ok"} />
          <Tile label="Missing featured image" value={missingImage} flag={missingImage > 0 ? "warn" : "ok"} />
          <Tile label="Missing meta summary" value={missingSummary} flag={missingSummary > 0 ? "warn" : "ok"} />
        </div>

        {/* Live Sitemaps & RSS Feeds */}
        <Section title="Published Sitemaps & Structured Data Endpoints">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 }}>
            {feedLinks.map((f) => (
              <a
                key={f.href}
                href={f.href}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 12px",
                  borderRadius: 8,
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  color: "#0f172a",
                  fontSize: 13,
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                <span>{f.label}</span>
                <span style={{ color: "#2563eb" }}>↗</span>
              </a>
            ))}
          </div>
        </Section>

        {/* By district */}
        <Section title="Published Coverage by District">
          {byDistrict.length === 0 ? (
            <p style={{ color: "#64748b", fontSize: 13, margin: 0 }}>
              No published articles tagged to a district/constituency yet.
            </p>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 10 }}>
              {byDistrict.map((r) => (
                <div key={r.district} style={{ background: "#f8fafc", padding: 12, borderRadius: 8, border: "1px solid #e2e8f0" }}>
                  <div style={{ fontSize: 12, color: "#64748b" }}>{r.district}</div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: "#0f172a" }}>{Number(r.n)}</div>
                </div>
              ))}
            </div>
          )}
        </Section>

        {/* Analytics & Webmaster Telemetry */}
        <Section title="Analytics & Verification Configuration">
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
            <tbody>
              {ANALYTICS_KEYS.map(([key, label]) => {
                const value = (configMap[key] || "").trim();
                const configured = value.length > 0;
                return (
                  <tr key={key} style={{ borderBottom: "1px solid #f1f5f9" }}>
                    <td style={{ padding: "10px 0", color: "#0f172a", fontWeight: 500 }}>{label}</td>
                    <td style={{ padding: "10px 0", textAlign: "right" }}>
                      {configured ? (
                        <span style={{ fontSize: 12, color: "#16a34a", fontWeight: 700 }}>✓ Configured</span>
                      ) : (
                        <Link href={ah("/admin/settings")} style={{ fontSize: 12, color: "#d97706", fontWeight: 700, textDecoration: "none" }}>
                          Set in Settings →
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Section>
      </main>
    </div>
  );
}

function Tile({ label, value, flag = "ok" }: { label: string; value: number; flag?: "ok" | "warn" }) {
  return (
    <div style={{ background: "#fff", padding: 16, borderRadius: 10, border: "1px solid #e2e8f0" }}>
      <div style={{ fontSize: 12, color: "#64748b", fontWeight: 600, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 800, color: flag === "warn" ? "#d97706" : "#0f172a" }}>
        {value.toLocaleString()}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ marginBottom: 24 }}>
      <h2 style={{ fontSize: 16, fontWeight: 800, color: "#0f172a", marginBottom: 10 }}>{title}</h2>
      <div style={{ background: "#fff", padding: 16, borderRadius: 10, border: "1px solid #e2e8f0" }}>{children}</div>
    </section>
  );
}
