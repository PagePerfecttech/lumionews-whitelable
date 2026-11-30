import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@rayalaseema/db";
import { auth } from "@/lib/auth";
import { AdsTabsClient } from "./ads-tabs-client";
import { type AdRow } from "@/components/ads-manager";

export const dynamic = "force-dynamic";

export default async function AdsPage() {
  const h = await headers();
  const headerTenantSlug = h.get("x-tenant-slug");
  const isCustomDomain = Boolean(h.get("x-tenant-custom-domain"));
  const tenantPrefix = headerTenantSlug && !isCustomDomain ? `/${headerTenantSlug}` : "";

  const session = await auth();
  if (!session?.user) redirect(`${tenantPrefix}/admin/login`);
  const tenantId: string | null = (session.user as any)?.tenantId ?? null;

  const data = await prisma.ad.findMany({
    where: tenantId ? { tenantId } : { tenantId: null },
    orderBy: { createdAt: "desc" },
  });

  const initialAds: AdRow[] = data.map((a) => ({
    id: a.id,
    name: a.name,
    position: a.position,
    targetPath: a.targetPath,
    imageUrl: a.imageUrl,
    linkUrl: a.linkUrl,
    htmlContent: a.htmlContent,
    bgColor: a.bgColor,
    textColor: a.textColor,
    active: a.active,
    startDate: a.startDate ? a.startDate.toISOString() : null,
    endDate: a.endDate ? a.endDate.toISOString() : null,
    clicks: a.clicks,
    impressions: a.impressions,
  }));

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f8fafc" }}>
      <main className="admin-main">
        <AdsTabsClient initialAds={initialAds} isPlatformOwner={!tenantId} />
      </main>
    </div>
  );
}
