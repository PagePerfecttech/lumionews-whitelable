import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ApiStatusDashboard } from "@/components/admin/api-status-dashboard";
import { getServerTenantPrefix } from "@/lib/request-tenant";
import { tenantAdminHref } from "@/lib/tenant-links";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "API & Service Status | Admin CMS",
  description: "Live diagnostic dashboard monitoring external APIs, database health, AI models, and internal endpoints.",
};

export default async function AdminApiStatusPage() {
  const prefix = await getServerTenantPrefix();
  const session = await auth();
  if (!session?.user) {
    redirect(tenantAdminHref("/admin/login", prefix));
  }

  const role = (session.user as any)?.role as string | undefined;
  if (role && role !== "ADMIN" && role !== "EDITOR") {
    redirect(tenantAdminHref("/admin", prefix));
  }

  return (
    <div className="flex min-h-screen bg-[#f7f6f2]">
      <main className="admin-main w-full" style={{ background: "#f7f6f2" }}>
        <div className="mx-auto max-w-[1360px] space-y-6 py-2">
          <ApiStatusDashboard />
        </div>
      </main>
    </div>
  );
}
