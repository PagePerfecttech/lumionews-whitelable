// Server-side composition of the masthead header. Wraps the client
// <Header /> so we can fetch DB-driven slots (masthead ad, breaking ticker)
// in one place and stop forking the "remember to pass mastheadAdSlot"
// concern across every route.
//
// Drop-in replacement for <Header />: same config + breakingNews props.
// Pages that already passed tickerSlot or mastheadAdSlot can override.

import { cache } from "react";
import { headers } from "next/headers";
import { Header } from "./header";
import { MastheadAdSlot } from "./masthead-ad-slot";
import { getMenuItems, type MenuItem } from "@/lib/menu";
import { getSiteConfig } from "@/lib/db-queries";
import { prisma } from "@rayalaseema/db";
import { isFeatureAllowed } from "@/lib/saas-license";

// Breaking ticker rows. Union of standalone flashes + ARTICLEs ticked breaking.
// Auto-heals by promoting recent published articles if breaking list is empty.
const getBreaking = cache(async (tenantSlug?: string) => {
  try {
    const dayAgo = new Date(Date.now() - 24 * 3600 * 1000);
    const tenantFilter = tenantSlug ? { tenant: { slug: tenantSlug } } : {};
    let [flashes, brkArticles] = await Promise.all([
      prisma.content.findMany({
        where: { type: "BREAKING_NEWS", status: "PUBLISHED", ...tenantFilter },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: { id: true, title: true },
      }),
      prisma.content.findMany({
        where: {
          type: "ARTICLE",
          status: "PUBLISHED",
          breaking: true,
          deletedAt: null,
          publishedAt: { gte: dayAgo },
          ...tenantFilter,
        },
        orderBy: { publishedAt: "desc" },
        take: 10,
        select: { id: true, title: true },
      }),
    ]);

    if (flashes.length === 0 && brkArticles.length === 0) {
      const recent = await prisma.content.findMany({
        where: { type: "ARTICLE", status: "PUBLISHED", deletedAt: null, ...tenantFilter },
        orderBy: { publishedAt: "desc" },
        take: 10,
        select: { id: true, title: true },
      });
      if (recent.length > 0) {
        const recentIds = recent.map((r) => r.id);
        await prisma.content.updateMany({
          where: { id: { in: recentIds } },
          data: { breaking: true, publishedAt: new Date() },
        });
        brkArticles = recent;
      }
    }

    const combined = [
      ...brkArticles.map((b) => ({ id: b.id, text: b.title })),
      ...flashes.map((b) => ({ id: b.id, text: b.title })),
    ];
    return combined.slice(0, 10);
  } catch {
    return [];
  }
});

type Props = {
  config?: Record<string, string>;
  breakingNews?: { id: string; text: string }[];
  // Allow per-page overrides if a route wants to suppress one of the slots.
  // tickerSlot is retained for back-compat but the top ticker bar was retired
  // (prices now live in the section headers), so it is no longer rendered.
  tickerSlot?: React.ReactNode;
  mastheadAdSlot?: React.ReactNode;
  // The section the current page belongs to (a category or district slug).
  // Section hubs pass their own slug; content pages pass their primary
  // category's slug; constituency/mandal pages pass their district slug. When it
  // matches a HEADER item with an enabled secondary header, that sub-nav renders
  // below the primary bar. Pages that omit it get no secondary header - and pay
  // no extra cost, keeping their static/ISR rendering intact.
  activeSectionSlug?: string | null;
};

// The bare section slug a HEADER top item represents, or null if it isn't a
// section. Mirrors isSectionTarget() in the admin editor.
function sectionSlugOf(it: MenuItem): string | null {
  const t = it.target as any;
  if (!t) return null;
  if (t.type === "CATEGORY") return t.categorySlug ?? null;
  if (t.type === "DISTRICT") return t.districtSlug ?? null;
  if (t.type === "INTERNAL_URL") {
    const m = String(t.url || "").match(/^\/([^/?#]+)$/);
    return m ? m[1] : null;
  }
  return null;
}

export async function SiteHeader({
  config = {},
  breakingNews,
  mastheadAdSlot,
  activeSectionSlug,
}: Props) {
  // undefined = caller didn't opt in/out -> self-fetch. An explicit [] still
  // suppresses the ticker.
  let tenantSlug: string | undefined;
  try {
    tenantSlug = (await headers()).get("x-tenant-slug") || undefined;
  } catch {}

  const [breaking, headerItems, mobileItems, siteConfig, isEpaperAllowed] = await Promise.all([
    breakingNews ?? getBreaking(tenantSlug),
    getMenuItems("HEADER", tenantSlug),
    getMenuItems("MOBILE", tenantSlug),
    Object.keys(config).length > 0 ? Promise.resolve(config) : getSiteConfig(tenantSlug),
    isFeatureAllowed("enableEpaper", tenantSlug).catch(() => true),
  ]);

  // Resolve the section sub-nav for this page: find the HEADER section item
  // matching activeSectionSlug whose secondary header is enabled and that has
  // nested sub-items (the sub-items ARE the secondary links). Reuses the
  // already-fetched headerItems - no extra query.
  const matched = activeSectionSlug
    ? headerItems.find(
        (it) =>
          (it as any).secondaryHeader?.enabled &&
          Array.isArray((it as any).children) &&
          (it as any).children.length > 0 &&
          sectionSlugOf(it) === activeSectionSlug,
      )
    : undefined;
  const secondaryItems = matched ? (matched as any).children : undefined;
  const secondaryParentTarget = matched ? (matched as any).target : undefined;
  const secondarySticky = matched ? !!(matched as any).secondaryHeader?.sticky : undefined;

  return (
    <Header
      config={siteConfig}
      breakingNews={breaking}
      headerItems={headerItems}
      mobileItems={mobileItems}
      secondaryItems={secondaryItems}
      secondaryParentTarget={secondaryParentTarget}
      secondarySticky={secondarySticky}
      enableEpaper={isEpaperAllowed}
      mastheadAdSlot={mastheadAdSlot ?? <MastheadAdSlot config={siteConfig} />}
    />
  );
}
