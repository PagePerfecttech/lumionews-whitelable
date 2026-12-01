// Visual Pages list + create.
import { redirect } from "next/navigation";
import { prisma } from "@rayalaseema/db";
import { auth } from "@/lib/auth";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { tenantAdminHref } from "@/lib/tenant-links";
import { VisualPagesTable } from "@/components/visual-pages-table";

export const dynamic = "force-dynamic";

export default async function VisualPagesListPage() {
  const [reqTenant, session] = await Promise.all([resolveRequestTenant(), auth()]);
  const ah = (p: string) => tenantAdminHref(p, reqTenant.pathPrefix);
  if (!session?.user) redirect(ah("/admin/login"));
  if (!["ADMIN", "EDITOR"].includes((session.user as { role?: string }).role || "")) redirect(ah("/admin"));
  const tenantId: string | null = (session.user as any)?.tenantId ?? null;

  const pages = await (prisma as unknown as {
    visualPage: { findMany: (a: unknown) => Promise<unknown[]> };
  }).visualPage.findMany({
    where: tenantId ? { tenantId } : { tenantId: null },
    select: { id: true, name: true, slug: true, isPublished: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
  });

  const webUrl = reqTenant.siteUrl;

  return (
    <div style={{ marginLeft: 240, padding: 24, background: "#f3f4f6", minHeight: "100vh" }}>
      <VisualPagesTable data={JSON.parse(JSON.stringify(pages))} webUrl={webUrl} />
    </div>
  );
}
