import type { Metadata } from "next";
import { SuperAdminDashboard, type TenantRecord } from "@/components/superadmin/superadmin-dashboard";
import { prisma } from "@rayalaseema/db";
import { getPlanMeta, normalizeTenantFeatures } from "@/lib/saas-license";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Super Admin Console | NewsLinks SaaS",
  description: "Multi-tenant fleet management, Cloudflare custom domains, OneSignal push notifications, and GST Tax Invoicing.",
};

export default async function SuperAdminPage() {
  const tenantsList: TenantRecord[] = [];

  try {
    const dbTenants = await prisma.tenant.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: {
            contents: true,
            invoices: true,
          },
        },
      },
    });

    for (const t of dbTenants) {
      const meta = getPlanMeta(t.planId);
      tenantsList.push({
        id: t.id,
        name: t.name,
        slug: t.slug,
        customDomain: t.customDomain,
        customDomainVerified: t.customDomainVerified,
        ownerName: t.ownerName,
        ownerEmail: t.ownerEmail,
        ownerPhone: t.ownerPhone,
        status: t.status,
        planId: meta.id,
        planName: meta.name,
        amount: meta.amountInr,
        features: normalizeTenantFeatures(t.planId, t.features),
        validUntil: t.validUntil ? t.validUntil.toISOString() : null,
        articleCount: t._count.contents,
        invoiceCount: t._count.invoices,
        onesignalAppId: t.onesignalAppId,
        createdAt: t.createdAt.toISOString(),
      });
    }
  } catch (err: any) {
    console.warn("[SuperAdminPage] DB query warning:", err?.message);
  }

  return <SuperAdminDashboard initialTenants={tenantsList} />;
}
