// District "edition" header - Eenadu pattern (owner-directed, 2026-08-10):
// on district pages the edition strip REPLACES the main site header entirely.
// No main menu. Current district top-left, brand center, neighbour district
// top-right, then a slim utility bar (date + home links), then the
// constituency link row.
//
// Landmark artwork per district in apps/web/public/district-banners/
// (owner-picked Commons photos; CREDITS in the source folder). A district
// without artwork degrades to the solid brand-red strip.

import Link from "next/link";
import Image from "next/image";
import { cache } from "react";
import { prisma } from "@rayalaseema/db";
import { getTenantConfig } from "@rayalaseema/config";

const getEditionData = cache(async (districtSlug: string) => {
  const [district, all] = await Promise.all([
    prisma.district.findUnique({
      where: { slug: districtSlug },
      select: {
        slug: true,
        name: true,
        nameEn: true,
        sortOrder: true,
        constituencies: {
          where: { acNumber: { not: null }, active: true },
          orderBy: { acNumber: "asc" },
          select: { slug: true, name: true },
        },
      },
    }),
    prisma.district.findMany({
      where: { active: true },
      orderBy: { sortOrder: "asc" },
      select: { slug: true, name: true, sortOrder: true },
    }),
  ]);
  if (!district) return null;
  const i = all.findIndex((d) => d.slug === district.slug);
  const next = all[(i + 1) % all.length];
  return { district, next };
});

function HomeIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
      <path d="M12 3 2 12h3v8h6v-6h2v6h6v-8h3L12 3z" />
    </svg>
  );
}

function teluguDate(): string {
  // Weekday + date in Telugu, IST - the edition's slim-bar date line.
  return new Intl.DateTimeFormat("te-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
}

export async function DistrictEditionBanner({ districtSlug }: { districtSlug: string }) {
  const data = await getEditionData(districtSlug);
  if (!data) return null;
  const { district, next } = data;

  return (
    <header>
      {/* Edition masthead on the landmark artwork. */}
      <div
        style={{
          backgroundColor: "var(--color-brand)",
          backgroundImage: `url(/district-banners/${district.slug}.webp)`,
          backgroundSize: "cover",
          backgroundPosition: "right center",
          color: "#fff",
        }}
      >
        <div
          className="edition-top"
          style={{
            maxWidth: 1280,
            margin: "0 auto",
            padding: "14px 12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          {/* Current district - the edition identity, big, top-left. */}
          <Link
            href={`/${district.slug}`}
            className="edition-side"
            style={{ color: "#fff", textDecoration: "none", fontSize: 26, fontWeight: 900, textShadow: "0 1px 3px rgba(0,0,0,0.45)", whiteSpace: "nowrap" }}
          >
            {district.name}
          </Link>
          {/* Brand center - links to the main homepage */}
          <Link href="/" style={{ textDecoration: "none", flexShrink: 0, display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ background: "#fff", color: "#c41e3a", fontWeight: 900, fontSize: 13, padding: "2px 7px", borderRadius: 4, letterSpacing: "-0.02em" }}>
              {getTenantConfig().shortName || "NEWS"}
            </span>
            <span style={{ color: "#fff", fontSize: 22, fontWeight: 900, textShadow: "0 1px 3px rgba(0,0,0,0.5)" }}>
              {getTenantConfig().name || "News"}
            </span>
          </Link>
          {/* Neighbour district top-right. */}
          <Link
            href={`/${next.slug}`}
            className="edition-side edition-neighbour"
            style={{ color: "#fff", textDecoration: "none", fontSize: 20, fontWeight: 800, textShadow: "0 1px 3px rgba(0,0,0,0.45)", whiteSpace: "nowrap" }}
          >
            {next.name}
          </Link>
        </div>
      </div>

      {/* Slim utility bar: date left, home links right - no main menu. */}
      <div style={{ background: "#8f0f0f", color: "#fff" }}>
        <div
          style={{
            maxWidth: 1280,
            margin: "0 auto",
            padding: "5px 12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            fontSize: 13,
          }}
        >
          <span suppressHydrationWarning style={{ fontWeight: 800 }}>{teluguDate()}</span>
        </div>
      </div>

      {/* Constituency row - home links LEFT (owner call: above the తాజా
          వార్తలు rail), then every seat in the district. */}
      <div style={{ background: "var(--color-brand)", padding: "6px 12px", borderTop: "1px solid rgba(255,255,255,0.25)" }}>
        <div
          style={{
            maxWidth: 1280,
            margin: "0 auto",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            columnGap: 18,
            rowGap: 4,
          }}
        >
          <span style={{ display: "inline-flex", gap: 14, alignItems: "center", paddingRight: 8, borderRight: "1px solid rgba(255,255,255,0.4)" }}>
            <Link href={`/${district.slug}`} style={{ color: "#fff", textDecoration: "none", fontSize: 13, fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 5 }}>
              <HomeIcon /> {district.name} హోం
            </Link>
            <Link href="/" style={{ color: "#fff", textDecoration: "none", fontSize: 13, fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 5 }}>
              <HomeIcon /> హోం
            </Link>
          </span>
          {district.constituencies.map((c) => (
            <Link
              key={c.slug}
              href={`/${district.slug}/${c.slug}`}
              style={{ color: "#fff", textDecoration: "none", fontSize: 13, fontWeight: 600 }}
            >
              {c.name}
            </Link>
          ))}
        </div>
      </div>
    </header>
  );
}
