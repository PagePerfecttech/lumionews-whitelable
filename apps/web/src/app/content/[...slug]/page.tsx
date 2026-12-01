import { redirect } from "next/navigation";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { tenantAdminHref } from "@/lib/tenant-links";

export const dynamic = "force-dynamic";

export default async function ContentSubrouteRedirect({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const [{ slug }, reqTenant] = await Promise.all([params, resolveRequestTenant()]);
  const path = Array.isArray(slug) ? slug.join("/") : "";
  redirect(tenantAdminHref(`/admin/content${path ? `/${path}` : ""}`, reqTenant.pathPrefix));
}

