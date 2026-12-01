import { redirect } from "next/navigation";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { tenantPublicHref } from "@/lib/tenant-links";

export const dynamic = "force-dynamic";

export default async function ArticleRootRedirect() {
  const reqTenant = await resolveRequestTenant();
  redirect(tenantPublicHref("/latest-news-list", reqTenant.pathPrefix));
}

