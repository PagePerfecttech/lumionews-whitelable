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
    <div style={{ display: "flex", minHeight: "100vh", background: "#f8fafc" }}>
      <main className="admin-main" style={{ maxWidth: 1200, margin: "0 auto", padding: "32px 24px" }}>
        <div style={{ marginBottom: 24 }}>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: "#0f172a", letterSpacing: "-0.02em" }}>
            Subscription & Billing
          </h1>
          <p style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>
            Manage your publication tier, view renewal deadlines, pay invoices, and review feature entitlements.
          </p>
        </div>

        <SubscriptionCockpit
          license={license}
          availablePlans={SAAS_CATALOG_PLANS}
          lockedFeature={locked}
          maskedKey={maskedKey}
        />
      </main>
    </div>
  );
}

