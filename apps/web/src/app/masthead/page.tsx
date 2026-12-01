// /masthead public page - Editorial transparency surface.
// Dynamically driven by SiteConfig and active editorial users.

import Link from "next/link";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { prisma } from "@rayalaseema/db";
import { getSiteConfig } from "@/lib/db-queries";
import { buildBreadcrumbListSchema, stringifyJsonLd } from "@rayalaseema/seo-schema";
import { resolveRequestTenant, tenantCanonicalUrl } from "@/lib/request-tenant";
import { tenantPublicHref } from "@/lib/tenant-links";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = config.site_title || config.publisher_brand_name || reqTenant.name || "News Portal";
  const brandLocal = config.site_title_local || reqTenant.nameLocal || brand;
  return {
    title: `Masthead | ${brandLocal}`,
    description: `Editorial team and leadership of ${brand} (${brandLocal}) - Editor-in-Chief, desk leads, and editorial staff.`,
    alternates: { canonical: tenantCanonicalUrl(reqTenant, "/masthead") },
  };
}

const ROLE_ORDER: Record<string, number> = {
  ADMIN: 1,
  EDITOR: 2,
  CHIEF_SUB_EDITOR: 3,
  SUB_EDITOR: 4,
};

const ROLE_LABEL: Record<string, string> = {
  ADMIN: "Editor-in-Chief",
  EDITOR: "Editor",
  CHIEF_SUB_EDITOR: "Chief Sub-Editor",
  SUB_EDITOR: "Sub-Editor",
};

export default async function MastheadPage() {
  const reqTenant = await resolveRequestTenant();
  const ph = (p: string) => tenantPublicHref(p, reqTenant.pathPrefix);
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = config.site_title || config.publisher_brand_name || reqTenant.name || "News Portal";
  const brandLocal = config.site_title_local || reqTenant.nameLocal || brand;
  const siteUrl = reqTenant.siteUrl;

  const team = await prisma.user.findMany({
    where: {
      active: true,
      role: { in: ["ADMIN", "EDITOR", "SUB_EDITOR"] },
      ...(reqTenant.tenantId ? { tenantId: reqTenant.tenantId } : { tenantId: null }),
    },
    select: {
      id: true,
      name: true,
      bio: true,
      avatar: true,
      role: true,
      publicProfileSlug: true,
      twitterHandle: true,
      linkedinUrl: true,
      expertise: true,
    },
    orderBy: { createdAt: "asc" },
  });

  const sortedTeam = [...team].sort(
    (a, b) => (ROLE_ORDER[a.role] ?? 99) - (ROLE_ORDER[b.role] ?? 99)
  );

  const breadcrumbLd = buildBreadcrumbListSchema({
    items: [
      { name: "Home", url: siteUrl },
      { name: "Masthead" },
    ],
  });

  return (
    <div className="min-h-screen bg-gray-50">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: stringifyJsonLd(breadcrumbLd) }} />
      <SiteHeader config={config} />
      <main style={{ maxWidth: 900, margin: "0 auto", padding: "40px 16px" }}>
        <h1 style={{ fontSize: 32, fontWeight: 900, marginBottom: 6, color: "#111" }}>Masthead</h1>
        <p style={{ fontSize: 14, color: "#888", marginBottom: 32 }}>
          The editorial team behind {brand} ({brandLocal}).
        </p>

        {config.page_masthead ? (
          <div className="article-body mb-8" style={{ fontSize: 15, lineHeight: 1.8, color: "#333", whiteSpace: "pre-line" }}>
            {config.page_masthead}
          </div>
        ) : (
          <p style={{ fontSize: 15, color: "#444", lineHeight: 1.8, marginBottom: 32 }}>
            Editorial decisions at {brand} are made by the team listed below. The Editor-in-Chief carries final
            responsibility for published reporting. The masthead is updated whenever team roles change.
            Field correspondents appear on our <Link href={ph("/latest-news-list")} style={{ color: "var(--color-brand, #C41E3A)" }}>latest news</Link> reports.
          </p>
        )}

        {sortedTeam.length === 0 ? (
          <p style={{ fontSize: 14, color: "#888", padding: 24, textAlign: "center" }}>
            Masthead is being assembled. Check back shortly.
          </p>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 16 }}>
            {sortedTeam.map((m) => (
              <div
                key={m.id}
                style={{
                  background: "#fff",
                  borderRadius: 12,
                  padding: 24,
                  display: "flex",
                  gap: 20,
                  alignItems: "flex-start",
                  boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
                }}
              >
                <div
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: "50%",
                    background: "var(--color-brand, #C41E3A)",
                    flexShrink: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#fff",
                    fontSize: 28,
                    fontWeight: 900,
                    overflow: "hidden",
                  }}
                >
                  {m.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.avatar} alt={m.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : (
                    m.name.charAt(0)
                  )}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
                    <h2 style={{ fontSize: 19, fontWeight: 800, margin: 0, color: "#111" }}>{m.name}</h2>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        color: "var(--color-brand, #C41E3A)",
                      }}
                    >
                      {ROLE_LABEL[m.role] || m.role}
                    </span>
                  </div>
                  {m.bio && <p style={{ fontSize: 14, color: "#555", lineHeight: 1.6, margin: "8px 0 0" }}>{m.bio}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
