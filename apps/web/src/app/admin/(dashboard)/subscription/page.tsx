import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@rayalaseema/db";
import {
  getLicenseStatus,
  getPlanMeta,
  normalizeTenantFeatures,
  SAAS_CATALOG_PLANS,
  type LicenseInfo,
} from "@/lib/saas-license";
import { SubscriptionCockpit } from "@/components/admin/subscription-cockpit";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Subscription & Billing | Admin CMS",
  description: "View publication plan details, active features, renewal dates, and upgrade packages.",
};

export default async function AdminSubscriptionPage({
  searchParams,
}: {
  searchParams: Promise<{ locked?: string }>;
}) {
  const session = await auth();
  if (!session?.user) {
    redirect("/admin/login");
  }

  const role = (session.user as any)?.role as string | undefined;
  if (role && role !== "ADMIN") {
    redirect("/admin");
  }

  const { locked } = await searchParams.catch(() => ({} as { locked?: string }));
  const sessionTenantId = (session.user as any)?.tenantId as string | null | undefined;
  let license: LicenseInfo;
  let maskedKey = "Tenant Managed";

  if (sessionTenantId) {
    const t = await prisma.tenant
      .findUnique({
        where: { id: sessionTenantId },
        select: { slug: true, status: true, planId: true, validUntil: true, features: true },
      })
      .catch(() => null);
    if (t) {
      const meta = getPlanMeta(t.planId);
      license = {
        isManaged: true,
        status: t.status as any,
        planId: meta.id,
        planName: meta.name,
        amount: meta.amountPaise,
        currency: "INR",
        validUntil: t.validUntil ? t.validUntil.toISOString() : null,
        paymentUrl: null,
        features: normalizeTenantFeatures(t.planId, t.features),
      };
      maskedKey = `TENANT-${t.slug.toUpperCase()}`;
    } else {
      license = await getLicenseStatus();
    }
  } else {
    license = await getLicenseStatus();
    const rawKey = process.env.SAAS_LICENSE_KEY || "";
    maskedKey =
      rawKey.length > 12
        ? `${rawKey.slice(0, 11)}-****-****-${rawKey.slice(-4)}`
        : rawKey || "Not configured";
  }

  return (
    <div className="flex min-h-screen bg-[#f7f6f2]">
      <main className="admin-main" style={{ background: "#f7f6f2" }}>
        <div className="mx-auto max-w-[1360px] space-y-8 py-2">
          <SubscriptionCockpit
            license={license}
            availablePlans={SAAS_CATALOG_PLANS}
            lockedFeature={locked}
            maskedKey={maskedKey}
          />
        </div>
      </main>
    </div>
  );
}

