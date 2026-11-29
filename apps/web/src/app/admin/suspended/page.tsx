import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getLicenseStatus, getTenantLicenseStatus } from "@/lib/saas-license";
import { getSiteConfig } from "@/lib/db-queries";
import { SuspendedClientView } from "./client-view";

export const dynamic = "force-dynamic";

export default async function AdminSuspendedPage() {
  const h = await headers();
  const slug = h.get("x-tenant-slug");
  const session = await auth();
  const tenantId = (session?.user as any)?.tenantId as string | undefined;

  const [license, siteConfig] = await Promise.all([
    tenantId
      ? getTenantLicenseStatus(tenantId, "id").then((l) => l || getLicenseStatus())
      : slug
        ? getTenantLicenseStatus(slug, "slug").then((l) => l || getLicenseStatus())
        : getLicenseStatus(),
    getSiteConfig(slug || undefined).catch(() => ({})),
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

