import type { Metadata } from "next";
import { SuperAdminDashboard, type TenantRecord } from "@/components/superadmin/superadmin-dashboard";
import { prisma } from "@rayalaseema/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Super Admin Console | NewsLinks SaaS",
  description: "Multi-tenant fleet management, Cloudflare custom domains, and OneSignal push notification control.",
};

export default async function SuperAdminPage() {
  // Read registered tenants from siteConfig or default tenant
  const defaultTenants: TenantRecord[] = [
    {
      id: "tenant_acps",
      name: "ACPS News",
      slug: "acps",
      customDomain: "acps.smsinfotek.in",
      customDomainStatus: "ACTIVE",
      siteUrl: "https://acps.smsinfotek.in",
      ownerName: "ACPS Editorial Desk",
      ownerEmail: "editor@acps.smsinfotek.in",
      ownerPhone: "+91 94400 12345",
      status: "ACTIVE",
      planId: "bundle",
      planName: "Mobile Bundle",
      amount: 2999,
      validUntil: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString(),
      onesignalAppId: process.env.ONESIGNAL_APP_ID || "b2f7f966-2e2e-4b17-a068-1930263f9da8",
      articleCount: 154,
    },
    {
      id: "tenant_rayalaseema",
      name: "Rayalaseema News",
      slug: "rayalaseema-news",
      customDomain: "rayalaseemanews.com",
      customDomainStatus: "ACTIVE",
      siteUrl: "https://rayalaseemanews.com",
      ownerName: "Rayalaseema Media",
      ownerEmail: "admin@rayalaseemanews.com",
      ownerPhone: "+91 98850 54321",
      status: "ACTIVE",
      planId: "pro",
      planName: "Pro Publisher",
      amount: 1499,
      validUntil: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000).toISOString(),
      articleCount: 342,
    },
  ];

  // Also query any dynamic tenant registrations from DB siteConfig
  try {
    const dynamicRegs = await prisma.siteConfig.findMany({
      where: { key: { startsWith: "saas_tenant_reg_" } },
    });

    for (const reg of dynamicRegs) {
      if (reg.value) {
        try {
          const parsed = JSON.parse(reg.value);
          defaultTenants.unshift({
            id: `tenant_${parsed.slug}`,
            name: parsed.publicationName || parsed.slug,
            slug: parsed.slug,
            customDomain: parsed.customDomain || null,
            customDomainStatus: parsed.customDomain ? "PENDING_DNS" : "NONE",
            siteUrl: `https://newslinks.in/${parsed.slug}`,
            ownerName: parsed.ownerName || "Publisher",
            ownerEmail: parsed.ownerEmail || "",
            ownerPhone: parsed.ownerPhone || "",
            status: parsed.status === "ACTIVE" ? "ACTIVE" : "TRIAL",
            planId: parsed.planId || "pro",
            planName: parsed.planId === "bundle" ? "Mobile Bundle" : "Pro Publisher",
            amount: parsed.planId === "bundle" ? 2999 : 1499,
            validUntil: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
            articleCount: 0,
          });
        } catch {
          // Ignore parse errors
        }
      }
    }
  } catch (err: any) {
    console.warn("[SuperAdminPage] DB query warning:", err?.message);
  }

  return <SuperAdminDashboard initialTenants={defaultTenants} />;
}
