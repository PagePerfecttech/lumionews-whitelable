
import { getPatchstackProtection, screenPatchstackResponse } from "../../patchstack.next";
import { NextResponse } from "next/server";
import { getSiteConfig } from "@/lib/db-queries";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { tenantPublicHref } from "@/lib/tenant-links";

export const dynamic = "force-dynamic";

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined);

  const name = config.site_title || reqTenant.name || "News Portal";
  const shortName = config.site_short_name || name.slice(0, 12);
  const description =
    config.site_description ||
    config.meta_description ||
    `${name} — Digital News & ePaper`;
  const themeColor = config.brand_color || config.primary_color || "#2563EB";
  const icon192 = config.favicon_url || "/icon-192.png";
  const icon512 = config.favicon_url || "/icon-512.png";

  const manifest = {
    name,
    short_name: shortName,
    description,
    start_url: tenantPublicHref("/", reqTenant.pathPrefix),
    display: "standalone",
    background_color: "#ffffff",
    theme_color: themeColor,
    orientation: "portrait-primary",
    icons: [
      {
        src: icon192,
        sizes: "192x192",
        type: "image/png",
        purpose: "any maskable",
      },
      {
        src: icon512,
        sizes: "512x512",
        type: "image/png",
        purpose: "any maskable",
      },
    ],
  };

  return screenPatchstackResponse((NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      Vary: "Host, x-tenant-slug, x-tenant-custom-domain",
    },
  })), psRequest, psProtection);
}
