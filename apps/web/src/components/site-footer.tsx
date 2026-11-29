// Server-side wrapper for <Footer />. Fetches the admin-published FOOTER menu
// on the server so the footer's nav columns are in the initial HTML - this
// prevents the empty-then-grow reflow that broke scroll position on refresh
// (refreshing while scrolled to the footer jumped to the top because the
// columns loaded client-side after hydration).
//
// Drop-in replacement for <Footer config={...} /> on SERVER components. Client
// pages keep using <Footer /> directly (it falls back to a client fetch).
import { cache } from "react";
import { headers } from "next/headers";
import { Footer } from "./footer";
import { getMenuItems } from "@/lib/menu";
import { getSiteConfig } from "@/lib/db-queries";
import { prisma } from "@rayalaseema/db";

const getMegaColumns = cache(async (tenantSlug?: string) => {
  try {
    const [districts, categories] = await Promise.all([
      prisma.district.findMany({
        where: { active: true },
        orderBy: { sortOrder: "asc" },
        select: { slug: true, name: true },
      }),
      prisma.category.findMany({
        where: {
          active: true,
          ...(tenantSlug ? { tenant: { slug: tenantSlug } } : { tenantId: null }),
        },
        orderBy: { name: "asc" },
        select: { slug: true, name: true },
      }),
    ]);
    return [
      { heading: "జిల్లా వార్తలు", links: districts.map((d) => ({ name: d.name, href: `/${d.slug}` })) },
      { heading: "విభాగాలు", links: categories.map((c) => ({ name: c.name, href: `/${c.slug}` })) },
    ];
  } catch {
    return [];
  }
});

export async function SiteFooter({ config = {} }: { config?: Record<string, string> }) {
  let tenantSlug: string | undefined;
  try {
    tenantSlug = (await headers()).get("x-tenant-slug") || undefined;
  } catch {}
  const [footerItems, megaColumns, siteConfig] = await Promise.all([
    getMenuItems("FOOTER", tenantSlug),
    getMegaColumns(tenantSlug),
    Object.keys(config).length > 0 ? Promise.resolve(config) : getSiteConfig(tenantSlug),
  ]);
  return <Footer config={siteConfig} footerItems={footerItems} megaColumns={megaColumns} />;
}
