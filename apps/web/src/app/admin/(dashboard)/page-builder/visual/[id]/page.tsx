// Visual page editor host (GrapesJS). Server component: auth + load the page,
// then hand off to the client editor boundary.
import { redirect, notFound } from "next/navigation";
import { prisma } from "@rayalaseema/db";
import { auth } from "@/lib/auth";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { tenantAdminHref } from "@/lib/tenant-links";
import { VisualEditorClient } from "@/components/visual-editor-client";

export const dynamic = "force-dynamic";

export default async function VisualEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const [reqTenant, session, { id }] = await Promise.all([resolveRequestTenant(), auth(), params]);
  const ah = (p: string) => tenantAdminHref(p, reqTenant.pathPrefix);
  if (!session?.user) redirect(ah("/admin/login"));
  if (!["ADMIN", "EDITOR"].includes((session.user as { role?: string }).role || "")) redirect(ah("/admin"));
  const tenantId: string | null = (session.user as any)?.tenantId ?? null;

  const page = await (prisma as unknown as { visualPage: { findFirst: (a: unknown) => Promise<{ id: string; name: string; slug: string; projectData: unknown; html: string | null; css: string | null } | null> } }).visualPage.findFirst({
    where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
    select: { id: true, name: true, slug: true, projectData: true, html: true, css: true },
  });
  if (!page) notFound();

  const webUrl = reqTenant.siteUrl;

  return (
    <div style={{ marginLeft: 240 }}>
      <VisualEditorClient
        id={page.id}
        name={page.name}
        slug={page.slug}
        initialProject={page.projectData ?? null}
        html={page.html}
        css={page.css}
        webUrl={webUrl}
      />
    </div>
  );
}
