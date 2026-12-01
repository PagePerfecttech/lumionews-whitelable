// Press ID card verification - the page a printed card's QR opens.
//
// Audience: police, event security, sources, anyone handed a card. They need
// one answer fast: is this card genuine and still valid, and does the photo
// match the person in front of them. So the status chip is the loudest thing
// on the page and the photo is large. Nothing personal beyond what is already
// printed on the card is shown - no phone, no address, no DOB.
//
// Tokens are random (see packages/db/src/press-card.ts); card numbers are
// deliberately NOT routable so staff cannot be enumerated. noindex + the
// /verify/ disallow in robots.ts keep these out of search.

import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { prisma, computePressCardStatus, isValidPressCardToken, type PressCardLiveStatus } from "@rayalaseema/db";
import { getSiteConfig } from "@/lib/db-queries";
import { resolveRequestTenant } from "@/lib/request-tenant";

export const dynamic = "force-dynamic";

async function fetchCard(token: string) {
  if (!isValidPressCardToken(token)) return null;
  return prisma.pressCard.findUnique({
    where: { token },
    select: {
      cardNo: true, name: true, designation: true, photoUrl: true,
      validFrom: true, validTill: true, status: true, revokedAt: true,
      tenantId: true,
      user: {
        select: {
          joinedAt: true,
          lastWorkingDate: true,
          tenant: {
            select: { id: true, slug: true, name: true, nameLocal: true, logoUrl: true, customDomain: true },
          },
        },
      },
    },
  });
}

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const card = await fetchCard(token);
  const reqTenant = await resolveRequestTenant();
  const brand = card?.user?.tenant?.name || reqTenant.name || "NewsLinks";

  return {
    title: card ? `Press card ${card.cardNo} - ${card.name} | ${brand}` : `Press card not found | ${brand}`,
    robots: { index: false, follow: false },
  };
}

const STATUS_UI: Record<PressCardLiveStatus, { label: string; sub: string; bg: string; fg: string }> = {
  ACTIVE:    { label: "VERIFIED · ACTIVE", sub: "This press card is genuine and currently valid.", bg: "#0f9d58", fg: "#fff" },
  EXPIRED:   { label: "EXPIRED",           sub: "This card's validity period has ended. Treat as not valid.", bg: "#c62828", fg: "#fff" },
  REVOKED:   { label: "REVOKED",           sub: "This card has been cancelled by the publisher. Not valid.", bg: "#b71c1c", fg: "#fff" },
  SEPARATED: { label: "SEPARATED",         sub: "This journalist is no longer with the publication. Treat as not valid.", bg: "#b71c1c", fg: "#fff" },
};

function fmt(d: Date | null) {
  if (!d) return "-";
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(d);
}

export default async function PressCardVerifyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const card = await fetchCard(token);
  if (!card) notFound();

  const reqTenant = await resolveRequestTenant();
  const issuingTenant = card.user?.tenant || (card.tenantId ? await prisma.tenant.findUnique({
    where: { id: card.tenantId },
    select: { id: true, slug: true, name: true, nameLocal: true, logoUrl: true, customDomain: true },
  }).catch(() => null) : null);

  const tenantSlug = issuingTenant?.slug || reqTenant.slug || undefined;
  const config = await getSiteConfig(tenantSlug).catch(() => ({} as any));

  const brand = issuingTenant?.name || config.site_title || reqTenant.name || "NewsLinks";
  const publisherName = config.publisher_brand_name || brand;
  const legalName = config.publisher_legal_name || publisherName;
  const cin = config.publisher_cin || "";
  const reportEmail = config.contact_email || config.editorial_email || `editor@${tenantSlug || "newslinks"}.in`;

  const live = computePressCardStatus(card as any);
  const ui = STATUS_UI[live];
  const dim = live !== "ACTIVE";
  const homeUrl = issuingTenant?.customDomain
    ? `https://${issuingTenant.customDomain}`
    : tenantSlug
      ? `https://newslinks.in/${tenantSlug}`
      : "/";

  return (
    <div className="min-h-screen bg-gray-50">
      <SiteHeader config={config} />
      <main style={{ maxWidth: 640, margin: "0 auto", padding: "32px 16px 48px" }}>
        <div style={{ background: ui.bg, color: ui.fg, padding: "16px 20px", borderRadius: 12, marginBottom: 20, boxShadow: "0 2px 8px rgba(0,0,0,.08)" }}>
          <div style={{ fontSize: 20, fontWeight: 900, letterSpacing: 0.5 }}>{ui.label}</div>
          <div style={{ fontSize: 13.5, opacity: 0.95, marginTop: 4 }}>{ui.sub}</div>
          {live === "REVOKED" && card.revokedAt && (
            <div style={{ fontSize: 12, opacity: 0.9, marginTop: 6 }}>
              Cancelled on {fmt(card.revokedAt)}.
            </div>
          )}
          {live === "SEPARATED" && card.user?.lastWorkingDate && (
            <div style={{ fontSize: 12, opacity: 0.9, marginTop: 6 }}>
              Worked with {brand} {card.user.joinedAt ? `from ${fmt(card.user.joinedAt)} ` : ""}until {fmt(card.user.lastWorkingDate)}.
            </div>
          )}
        </div>

        <section style={{ background: "#fff", border: "1px solid #e5e5e5", borderRadius: 14, overflow: "hidden", boxShadow: "0 2px 12px rgba(0,0,0,.05)" }}>
          <div style={{ background: "#D50000", color: "#fff", padding: "10px 16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontWeight: 900, letterSpacing: 4, fontSize: 18 }}>PRESS</span>
            <span style={{ fontSize: 13, fontWeight: 700 }}>{card.cardNo}</span>
          </div>

          <div style={{ display: "flex", gap: 18, padding: 18, alignItems: "flex-start", filter: dim ? "grayscale(0.6)" : undefined }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={card.photoUrl}
              alt={`Photo of ${card.name}`}
              width={150}
              height={200}
              style={{ width: 150, height: 200, objectFit: "cover", borderRadius: 8, border: "2px solid #D50000", flexShrink: 0, background: "#eee" }}
            />
            <div style={{ minWidth: 0 }}>
              <h1 style={{ fontSize: 22, fontWeight: 900, lineHeight: 1.15, color: "#111", margin: 0 }}>{card.name}</h1>
              <p style={{ color: "#D50000", fontWeight: 800, fontSize: 13, letterSpacing: 0.5, textTransform: "uppercase", margin: "6px 0 14px" }}>
                {card.designation}
              </p>
              <dl style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 12px", fontSize: 14, color: "#222", margin: 0 }}>
                <dt style={{ color: "#777", fontSize: 12, textTransform: "uppercase", letterSpacing: 0.5 }}>Valid from</dt>
                <dd style={{ margin: 0, fontWeight: 600 }}>{fmt(card.validFrom)}</dd>
                <dt style={{ color: "#777", fontSize: 12, textTransform: "uppercase", letterSpacing: 0.5 }}>Valid till</dt>
                <dd style={{ margin: 0, fontWeight: 600 }}>{fmt(card.validTill)}</dd>
              </dl>
            </div>
          </div>

          <div style={{ borderTop: "1px solid #eee", padding: "12px 18px", fontSize: 12.5, color: "#555", lineHeight: 1.5 }}>
            Issued by <strong>{legalName || publisherName}</strong>, publisher of <Link href={homeUrl} style={{ color: "#D50000", fontWeight: 700 }}>{brand}</Link>.
            {cin ? ` CIN ${cin}.` : ""} The holder is authorised to gather news on behalf of {brand} only while this page shows ACTIVE.
            Always compare the photo above with the person presenting the card.
          </div>
        </section>

        <p style={{ fontSize: 12.5, color: "#666", marginTop: 16, lineHeight: 1.5 }}>
          Suspect misuse, or the photo does not match?{" "}
          <a href={`mailto:${reportEmail}?subject=Press%20card%20${encodeURIComponent(card.cardNo)}`} style={{ color: "#D50000", fontWeight: 700 }}>
            Report to {reportEmail}
          </a>
          .
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
