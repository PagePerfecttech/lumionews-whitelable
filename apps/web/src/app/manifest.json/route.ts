import { NextResponse } from "next/server";
import { getTenantConfig } from "@rayalaseema/config";
import { getSiteConfig } from "@/lib/db-queries";

export const dynamic = "force-dynamic";

export async function GET() {
  const tenant = getTenantConfig();
  const config = await getSiteConfig();

  const name = config.site_title || tenant.name || "News Portal";
  const shortName = config.site_short_name || tenant.shortName || name.slice(0, 12);
  const description =
    config.site_description ||
    config.meta_description ||
    tenant.tagline ||
    `${name} — Digital News & ePaper`;
  const themeColor = config.brand_color || config.primary_color || tenant.theme.primaryColor || "#2563EB";
  const icon192 = config.favicon_url || "/icon-192.png";
  const icon512 = config.favicon_url || "/icon-512.png";

  const manifest = {
    name,
    short_name: shortName,
    description,
    start_url: "/",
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

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
