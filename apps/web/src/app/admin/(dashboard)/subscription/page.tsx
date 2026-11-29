import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@rayalaseema/db";
import {
  getLicenseStatus,
  getTenantLicenseStatus,
  SAAS_CATALOG_PLANS,
  type LicenseInfo,
} from "@/lib/saas-license";
import {
  SubscriptionCockpit,
  type CockpitInvoiceRecord,
} from "@/components/admin/subscription-cockpit";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Subscription, Billing & Verification | Admin CMS",
  description: "Manage publication plan, Razorpay checkout & payment verification, custom domain DNS verification, and GST invoices.",
};

export default async function AdminSubscriptionPage({
  searchParams,
}: {
  searchParams: Promise<{ locked?: string }>;
}) {
  const h = await headers();
  const headerTenantSlug = h.get("x-tenant-slug");
  const isCustomDomain = Boolean(h.get("x-tenant-custom-domain"));
  const prefix = headerTenantSlug && !isCustomDomain ? `/${headerTenantSlug}` : "";

  const session = await auth();
  if (!session?.user) {
    redirect(`${prefix}/admin/login`);
  }

  const role = (session.user as any)?.role as string | undefined;
  if (role && role !== "ADMIN") {
    redirect(`${prefix}/admin`);
  }

  const { locked } = await searchParams.catch(() => ({} as { locked?: string }));
  const sessionTenantId = (session.user as any)?.tenantId as string | null | undefined;

  let license: LicenseInfo;
  let maskedKey = "NL-PLATFORM";
  let invoices: CockpitInvoiceRecord[] = [];
  let customDomain: string | null = null;
  let customDomainVerified = false;
  let tenantSlug: string | null = headerTenantSlug || null;

  if (sessionTenantId) {
    const [tenant, tenantLicense, dbInvoices] = await Promise.all([
      prisma.tenant
        .findUnique({
          where: { id: sessionTenantId },
          select: { slug: true, customDomain: true, customDomainVerified: true },
        })
        .catch(() => null),
      getTenantLicenseStatus(sessionTenantId, "id"),
      prisma.invoice
        .findMany({
          where: { tenantId: sessionTenantId },
          orderBy: { createdAt: "desc" },
          take: 25,
        })
        .catch(() => []),
    ]);

    license = tenantLicense || (await getLicenseStatus());
    if (tenant) {
      maskedKey = `NL-${tenant.slug.toUpperCase()}`;
      tenantSlug = tenant.slug;
      customDomain = tenant.customDomain;
      customDomainVerified = tenant.customDomainVerified;
    }
    invoices = dbInvoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      amount: inv.amount,
      gstAmount: inv.gstAmount,
      currency: inv.currency,
      status: inv.status,
      planName: inv.planName,
      billingPeriod: inv.billingPeriod,
      paymentMethod: inv.paymentMethod,
      razorpayPaymentId: inv.razorpayPaymentId,
      createdAt: inv.createdAt.toISOString(),
    }));
  } else {
    license = await getLicenseStatus();
  }

  const razorpayConfigured = Boolean(
    process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim(),
  );

  return (
    <div className="flex min-h-screen bg-[#f7f6f2]">
      <main className="admin-main" style={{ background: "#f7f6f2" }}>
        <div className="mx-auto max-w-[1360px] space-y-8 py-2">
          <SubscriptionCockpit
            license={license}
            availablePlans={SAAS_CATALOG_PLANS}
            lockedFeature={locked}
            maskedKey={maskedKey}
            initialInvoices={invoices}
            initialCustomDomain={customDomain}
            initialCustomDomainVerified={customDomainVerified}
            tenantSlug={tenantSlug}
            razorpayConfigured={razorpayConfigured}
          />
        </div>
      </main>
    </div>
  );
}
