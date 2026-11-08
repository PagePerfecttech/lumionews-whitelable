import { headers } from "next/headers";
import { getLicenseStatus } from "@/lib/saas-license";
import { getSiteConfig } from "@/lib/db-queries";
import { SuspendedClientView } from "./client-view";

export const dynamic = "force-dynamic";

export default async function AdminSuspendedPage() {
  const [license, siteConfig] = await Promise.all([
    getLicenseStatus(),
    getSiteConfig().catch(() => ({})),
  ]);

  const siteTitle = (siteConfig as any)?.site_title || "News Publication";
  const logoUrl = (siteConfig as any)?.logo_url || "";
  const brandColor = (siteConfig as any)?.brand_color || "#dc2626";

  return (
    <SuspendedClientView
      license={license}
      siteTitle={siteTitle}
      logoUrl={logoUrl}
      brandColor={brandColor}
    />
  );
}

