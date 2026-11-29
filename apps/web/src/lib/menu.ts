// Web helpers for the admin-editable menus (Spec #3 E1 #183).
//
// Pages render Header / Footer / MobileMenu as server components and pass the
// fetched items array down as props. The menu items follow the shape Zod-
// validated by packages/db/src/menu-schemas.ts. resolveItemHref turns a target
// into the href the renderer puts on the <a>.
import { unstable_cache } from "next/cache";
import { prisma, MenuLocation, resolveItemHref, type MenuItem } from "@rayalaseema/db";

// Cached behind tag "menu". The admin publish route pings POST /api/revalidate-
// menu in THIS app after publishing, which busts the tag instantly (admin's own
// revalidateTag can't reach this separate process). The short 15s TTL is just a
// safety net so the menu self-heals even if that ping is missed.
async function getMenuImpl(location: MenuLocation, tenantSlug?: string): Promise<MenuItem[]> {
  try {
    let tenantId: string | null = null;
    if (tenantSlug) {
      const tenant = await prisma.tenant.findUnique({
        where: { slug: tenantSlug },
        select: { id: true },
      });
      if (!tenant) return [];
      tenantId = tenant.id;
    }
    const menu = await prisma.menu.findFirst({
      where: { location, tenantId },
    });
    if (!menu || !menu.isPublished) return [];
    return (menu.items as unknown as MenuItem[]) ?? [];
  } catch {
    return [];
  }
}

export async function getMenuItems(
  location: "HEADER" | "FOOTER" | "MOBILE",
  tenantSlug?: string,
): Promise<MenuItem[]> {
  let slug = tenantSlug;
  if (!slug) {
    try {
      const { headers } = await import("next/headers");
      slug = (await headers()).get("x-tenant-slug") || undefined;
    } catch {}
  }
  const cacheScope = slug || "default";
  const enumLoc =
    location === "HEADER"
      ? MenuLocation.HEADER
      : location === "FOOTER"
      ? MenuLocation.FOOTER
      : MenuLocation.MOBILE;

  const cachedFn = unstable_cache(
    () => getMenuImpl(enumLoc, slug),
    [`menu-${location.toLowerCase()}-${cacheScope}`],
    {
      revalidate: 15,
      tags: ["menu", `menu-${cacheScope}`],
    },
  );
  return cachedFn();
}

export { resolveItemHref };
export type { MenuItem };
