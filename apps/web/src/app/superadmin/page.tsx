import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SuperAdminConsole } from "@/components/superadmin/superadmin-console";
import type { LeadRecord, PlatformMetrics, TenantRecord } from "@/components/superadmin/types";
import { prisma } from "@rayalaseema/db";
import { getPlanMeta, normalizeTenantFeatures } from "@/lib/saas-license";
import { isSuperAdminAuthenticated } from "@/lib/superadmin-guard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Super Admin Console | NewsLinks SaaS",
  description: "Multi-tenant fleet management, Cloudflare custom domains, OneSignal push notifications, and GST Tax Invoicing.",
};

export default async function SuperAdminPage() {
  if (!(await isSuperAdminAuthenticated())) {
    redirect("/superadmin/login");
  }
  const tenantsList: TenantRecord[] = [];
  let leadsList: LeadRecord[] = [];
  let platformMetrics: PlatformMetrics = {
    totalArticles: 0,
    totalUsers: 0,
    totalReporters: 0,
    failedInvoices: 0,
    expiringSoon: 0,
    leadCount: 0,
    mediaBytes: 0,
  };

  try {
    const [dbTenants, dbLeads, failedInvoices, mediaAgg, userCount, reporterCount] = await Promise.all([
      prisma.tenant.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          _count: {
            select: {
              contents: true,
              invoices: true,
            },
          },
        },
      }),
      prisma.lead.findMany({ orderBy: { createdAt: "desc" }, take: 100 }).catch(() => []),
      prisma.invoice.count({ where: { status: "FAILED" } }).catch(() => 0),
      prisma.media.aggregate({ _sum: { size: true } }).catch(() => ({ _sum: { size: 0 } })),
      prisma.user.count().catch(() => 0),
      prisma.user.count({ where: { role: "REPORTER" } }).catch(() => 0),
    ]);

    const sevenDaysFromNow = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    let totalArticles = 0;
    let expiringSoon = 0;

    for (const t of dbTenants) {
      const meta = getPlanMeta(t.planId);
      totalArticles += t._count.contents;
      if (t.status === "ACTIVE" && t.validUntil && t.validUntil <= sevenDaysFromNow) {
        expiringSoon += 1;
      }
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

    leadsList = dbLeads.map((l) => ({
      id: l.id,
      name: l.name,
      organization: l.organization,
      email: l.email,
      phone: l.phone,
      website: l.website,
      city: l.city,
      publisherType: l.publisherType,
      requirements: l.requirements,
      message: l.message,
      status: l.status,
      notes: l.notes,
      createdAt: l.createdAt.toISOString(),
    }));

    platformMetrics = {
      totalArticles,
      totalUsers: userCount,
      totalReporters: reporterCount,
      failedInvoices,
      expiringSoon,
      leadCount: leadsList.length,
      mediaBytes: mediaAgg._sum?.size || 0,
    };
  } catch (err: any) {
    console.warn("[SuperAdminPage] DB query warning:", err?.message);
  }

  return (
    <SuperAdminConsole
      initialTenants={tenantsList}
      initialLeads={leadsList}
      platformMetrics={platformMetrics}
    />
  );
}
