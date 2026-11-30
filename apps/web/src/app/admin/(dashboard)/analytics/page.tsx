import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@rayalaseema/db";
import { auth } from "@/lib/auth";
import { tenantAdminHref } from "@/lib/tenant-links";

export const dynamic = "force-dynamic";
export const metadata = { title: "Newsroom Analytics | NewsLinks CMS" };

export default async function TenantAnalyticsPage() {
  const h = await headers();
  const headerTenantSlug = h.get("x-tenant-slug");
  const isCustomDomain = Boolean(h.get("x-tenant-custom-domain"));
  const tenantPrefix = headerTenantSlug && !isCustomDomain ? `/${headerTenantSlug}` : "";

  const session = await auth();
  if (!session?.user) redirect(`${tenantPrefix}/admin/login`);
  const role = ((session.user as any)?.role as string | undefined) || "";
  if (!["ADMIN", "EDITOR"].includes(role)) redirect(`${tenantPrefix}/admin`);

  const tenantId: string | null = (session.user as any)?.tenantId ?? null;
  const tenantWhere = tenantId ? { tenantId } : { tenantId: null };
  const baseWhere = { ...tenantWhere, deletedAt: null };
  const now = new Date();
  const d7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const d30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [
    publishedTotal,
    published7d,
    published30d,
    viewSum,
    topArticles,
    categories,
    reporters,
  ] = await Promise.all([
    prisma.content.count({ where: { ...baseWhere, status: "PUBLISHED" } }),
    prisma.content.count({ where: { ...baseWhere, status: "PUBLISHED", publishedAt: { gte: d7 } } }),
    prisma.content.count({ where: { ...baseWhere, status: "PUBLISHED", publishedAt: { gte: d30 } } }),
    prisma.content.aggregate({ where: { ...baseWhere, status: "PUBLISHED" }, _sum: { viewCount: true } }),
    prisma.content.findMany({
      where: { ...baseWhere, status: "PUBLISHED" },
      select: {
        id: true,
        title: true,
        slug: true,
        viewCount: true,
        publishedAt: true,
        category: { select: { name: true, nameEn: true } },
        author: { select: { name: true } },
      },
      orderBy: { viewCount: "desc" },
      take: 15,
    }),
    prisma.category.findMany({
      where: { ...tenantWhere, active: true },
      select: {
        id: true,
        name: true,
        nameEn: true,
        contents: {
          where: { status: "PUBLISHED", deletedAt: null },
          select: { viewCount: true },
        },
      },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.user.findMany({
      where: { ...tenantWhere, role: { in: ["REPORTER", "SUB_EDITOR", "EDITOR", "ADMIN"] }, active: true },
      select: {
        id: true,
        name: true,
        role: true,
        _count: { select: { contents: true } },
      },
      orderBy: { contents: { _count: "desc" } },
      take: 10,
    }),
  ]);

  const totalViews = viewSum._sum.viewCount ?? 0;
  const ah = (p: string) => tenantAdminHref(p, tenantPrefix);

  const categoryStats = categories
    .map((c) => ({
      id: c.id,
      name: c.name,
      nameEn: c.nameEn,
      articles: c.contents.length,
      views: c.contents.reduce((acc, row) => acc + (row.viewCount || 0), 0),
    }))
    .sort((a, b) => b.views - a.views);

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f8fafc" }}>
      <main className="admin-main">
        <div style={{ marginBottom: 20 }}>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "#0f172a", margin: 0 }}>Newsroom Analytics</h1>
          <p style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>
            Real-time editorial output, category reach, and article view performance from your database.
          </p>
        </div>

        {/* Summary KPI Strip */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14, marginBottom: 24 }}>
          {[
            { label: "Total Tracked Views", value: totalViews },
            { label: "Total Published", value: publishedTotal },
            { label: "Published (Last 7d)", value: published7d },
            { label: "Published (Last 30d)", value: published30d },
          ].map((k) => (
            <div key={k.label} style={{ background: "#fff", borderRadius: 10, padding: 16, border: "1px solid #e2e8f0" }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#64748b" }}>{k.label}</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: "#0f172a", marginTop: 4 }}>{k.value.toLocaleString()}</div>
            </div>
          ))}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(260px, 1fr)", gap: 18, alignItems: "start" }}>
          {/* Top Articles */}
          <section style={{ background: "#fff", borderRadius: 10, border: "1px solid #e2e8f0", overflow: "hidden" }}>
            <div style={{ padding: "14px 18px", borderBottom: "1px solid #f1f5f9" }}>
              <h2 style={{ fontSize: 15, fontWeight: 800, color: "#0f172a", margin: 0 }}>Top Performing Content</h2>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", textAlign: "left" }}>
                    <th style={{ padding: "10px 14px", color: "#475569" }}>Headline</th>
                    <th style={{ padding: "10px 14px", color: "#475569" }}>Category</th>
                    <th style={{ padding: "10px 14px", color: "#475569" }}>Author</th>
                    <th style={{ padding: "10px 14px", color: "#475569", textAlign: "right" }}>Views</th>
                  </tr>
                </thead>
                <tbody>
                  {topArticles.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ padding: 24, textAlign: "center", color: "#64748b" }}>
                        No published articles yet.
                      </td>
                    </tr>
                  ) : (
                    topArticles.map((art) => (
                      <tr key={art.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "10px 14px", maxWidth: 360 }}>
                          <Link href={ah(`/admin/content/${art.id}`)} style={{ color: "#0f172a", fontWeight: 600, textDecoration: "none" }}>
                            {art.title}
                          </Link>
                        </td>
                        <td style={{ padding: "10px 14px", color: "#64748b" }}>{art.category?.nameEn || art.category?.name || "-"}</td>
                        <td style={{ padding: "10px 14px", color: "#64748b" }}>{art.author?.name || "-"}</td>
                        <td style={{ padding: "10px 14px", fontWeight: 700, color: "#0f172a", textAlign: "right" }}>
                          {art.viewCount.toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Side Breakdown: Category Reach & Contributor Output */}
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <section style={{ background: "#fff", borderRadius: 10, border: "1px solid #e2e8f0", padding: 16 }}>
              <h2 style={{ fontSize: 15, fontWeight: 800, color: "#0f172a", margin: "0 0 12px" }}>Category Reach</h2>
              {categoryStats.length === 0 ? (
                <p style={{ fontSize: 13, color: "#64748b", margin: 0 }}>No categories configured.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {categoryStats.slice(0, 10).map((c) => (
                    <div key={c.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, paddingBottom: 6, borderBottom: "1px solid #f8fafc" }}>
                      <span style={{ color: "#0f172a", fontWeight: 600 }}>{c.nameEn || c.name}</span>
                      <span style={{ color: "#64748b" }}>
                        {c.articles} stories · <strong>{c.views.toLocaleString()}</strong> views
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section style={{ background: "#fff", borderRadius: 10, border: "1px solid #e2e8f0", padding: 16 }}>
              <h2 style={{ fontSize: 15, fontWeight: 800, color: "#0f172a", margin: "0 0 12px" }}>Team Output</h2>
              {reporters.length === 0 ? (
                <p style={{ fontSize: 13, color: "#64748b", margin: 0 }}>No editorial staff yet.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {reporters.map((u) => (
                    <div key={u.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, paddingBottom: 6, borderBottom: "1px solid #f8fafc" }}>
                      <span style={{ color: "#0f172a", fontWeight: 600 }}>
                        {u.name} <span style={{ fontSize: 11, color: "#64748b" }}>({u.role})</span>
                      </span>
                      <strong style={{ color: "#0f172a" }}>{u._count.contents}</strong>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
