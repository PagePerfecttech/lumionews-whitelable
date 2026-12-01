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
import { resolveRequestTenant } from "@/lib/request-tenant";
import { tenantPublicHref } from "@/lib/tenant-links";
import { ensureAllTeluguDistricts } from "@/lib/ensure-locations";

const getMegaColumns = cache(async (tenantId?: string | null, tenantPrefix = "") => {
  try {
    let [districts, categories] = await Promise.all([
      prisma.district.findMany({
        where: { active: true },
        orderBy: { sortOrder: "asc" },
        select: { slug: true, name: true },
      }),
      prisma.category.findMany({
        where: {
          active: true,
          ...(tenantId ? { tenantId } : { tenantId: null }),
        },
        orderBy: { name: "asc" },
        select: { slug: true, name: true },
      }),
    ]);
    if (districts.length === 0) {
      await ensureAllTeluguDistricts().catch(() => {});
      districts = await prisma.district.findMany({
        where: { active: true },
        orderBy: { sortOrder: "asc" },
        select: { slug: true, name: true },
      });
    }
    return [
      {
        heading: "జిల్లా వార్తలు",
        links: districts.map((d) => ({ name: d.name, href: tenantPublicHref(`/${d.slug}`, tenantPrefix) })),
      },
      {
        heading: "విభాగాలు",
        links: categories.map((c) => ({ name: c.name, href: tenantPublicHref(`/${c.slug}`, tenantPrefix) })),
      },
    ];
  } catch {
    return [];
  }
});

export async function SiteFooter({ config = {} }: { config?: Record<string, string> }) {
  const reqTenant = await resolveRequestTenant();
  const tenantSlug = reqTenant.slug || undefined;
  const [footerItems, megaColumns, siteConfig] = await Promise.all([
    getMenuItems("FOOTER", tenantSlug),
    getMegaColumns(reqTenant.tenantId, reqTenant.pathPrefix),
    Object.keys(config).length > 0 ? Promise.resolve(config) : getSiteConfig(tenantSlug),
  ]);
  return (
    <Footer
      config={siteConfig}
      footerItems={footerItems}
      megaColumns={megaColumns}
      tenantPrefix={reqTenant.pathPrefix}
    />
  );
}
