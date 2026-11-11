import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getLicenseStatus, SAAS_CATALOG_PLANS } from "@/lib/saas-license";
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
  const license = await getLicenseStatus();

  const rawKey = process.env.SAAS_LICENSE_KEY || "";
  const maskedKey =
    rawKey.length > 12
      ? `${rawKey.slice(0, 11)}-****-****-${rawKey.slice(-4)}`
      : rawKey || "Not configured";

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

