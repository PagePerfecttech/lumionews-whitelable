// /redirects - manage site-wide URL redirects (301/308). The public site reads
// these via its own /api/redirects + middleware.
import { redirect } from "next/navigation";
import { prisma } from "@rayalaseema/db";
import { auth } from "@/lib/auth";
import { getServerTenantPrefix } from "@/lib/request-tenant";
import { tenantAdminHref } from "@/lib/tenant-links";
import { RedirectsClient } from "./redirects-client";

export const dynamic = "force-dynamic";

export default async function RedirectsPage() {
  const prefix = await getServerTenantPrefix();
  const session = await auth();
  if (!session?.user) redirect(tenantAdminHref("/admin/login", prefix));
  if (!["ADMIN", "EDITOR"].includes((session.user as any).role)) redirect(tenantAdminHref("/admin", prefix));
  const tenantId: string | null = (session.user as any).tenantId ?? null;

  const rows = await prisma.redirect.findMany({
    where: tenantId ? { tenantId } : { tenantId: null },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f3f4f6" }}>
      <main style={{ marginLeft: 240, flex: 1, padding: 24 }}>
        <RedirectsClient initial={JSON.parse(JSON.stringify(rows))} />
      </main>
    </div>
  );
}
