import { redirect } from "next/navigation";
import { getServerTenantPrefix } from "@/lib/request-tenant";
import { tenantAdminHref } from "@/lib/tenant-links";

export const dynamic = "force-dynamic";

export default async function MenuBuilderIndexPage() {
  const prefix = await getServerTenantPrefix();
  redirect(tenantAdminHref("/admin/menu-builder/header", prefix));
}

