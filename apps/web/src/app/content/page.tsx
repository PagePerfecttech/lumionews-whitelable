import { redirect } from "next/navigation";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { tenantAdminHref } from "@/lib/tenant-links";

export const dynamic = "force-dynamic";

export default async function ContentRootRedirect() {
  const reqTenant = await resolveRequestTenant();
  redirect(tenantAdminHref("/admin/content", reqTenant.pathPrefix));
}

