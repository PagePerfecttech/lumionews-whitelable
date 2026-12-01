import { prisma } from "@rayalaseema/db";
import { auth } from "@/lib/auth";
import { ensureTenantCategories } from "@/lib/seed-tenant-starter";
import { CategoriesTable, type CategoryRow } from "./categories-table";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const session = await auth();
  const tenantId: string | null = (session?.user as any)?.tenantId ?? null;
  const tenantWhere = tenantId ? { tenantId } : { tenantId: null };

  // Auto-populate missing standard categories for tenants created when only 4 starter categories existed
  const existingCount = await prisma.category.count({ where: tenantWhere });
  if (existingCount <= 4) {
    const tenant = tenantId
      ? await prisma.tenant.findUnique({ where: { id: tenantId }, select: { slug: true, primaryColor: true } })
      : null;
    await ensureTenantCategories(tenantId, {
      tenantSlug: tenant?.slug,
      primaryColor: tenant?.primaryColor,
    }).catch(() => {});
  }

  const raw = await prisma.category.findMany({
    where: tenantWhere,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    include: {
      _count: { select: { contents: true } },
      parent: { select: { id: true, nameEn: true, slug: true } },
    },
  });
  // JSON round-trip strips Date/etc. so it crosses the server → client boundary
  // cleanly. The cast is safe because the include shape matches CategoryRow.
  const data: CategoryRow[] = JSON.parse(JSON.stringify(raw));

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f3f4f6" }}>
      <main className="admin-main">
        <h1 style={{ fontSize: 24, fontWeight: 800, color: "#111", marginBottom: 4 }}>Categories</h1>
        <p style={{ fontSize: 13, color: "#888", marginBottom: 20 }}>
          {data.length} categories · Telugu + English display names, hierarchy supported
        </p>
        <CategoriesTable data={data} />
      </main>
    </div>
  );
}
