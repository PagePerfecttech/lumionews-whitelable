import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@rayalaseema/db";
import { auth } from "@/lib/auth";
import { tenantAdminHref } from "@/lib/tenant-links";

export const dynamic = "force-dynamic";
export const metadata = { title: "Editorial Assignments | NewsLinks CMS" };

export default async function EditorialAssignmentsPage() {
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

  const [reviewers, queueArticles] = await Promise.all([
    prisma.user.findMany({
      where: {
        ...tenantWhere,
        role: { in: ["SUB_EDITOR", "EDITOR"] },
        active: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        assignedCategories: {
          include: { category: { select: { id: true, name: true, nameEn: true } } },
        },
        _count: {
          select: {
            assignedReviews: { where: { status: { in: ["SUBMITTED", "IN_REVIEW"] }, deletedAt: null } },
          },
        },
      },
      orderBy: { name: "asc" },
    }),
    prisma.content.findMany({
      where: {
        ...tenantWhere,
        deletedAt: null,
        status: { in: ["SUBMITTED", "IN_REVIEW", "APPROVED"] },
      },
      select: {
        id: true,
        title: true,
        status: true,
        createdAt: true,
        category: { select: { name: true } },
        author: { select: { name: true } },
        assignedReviewer: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
  ]);

  const ah = (p: string) => tenantAdminHref(p, tenantPrefix);

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f8fafc" }}>
      <main className="admin-main">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 20 }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: "#0f172a", margin: 0 }}>Editorial Desk Assignments</h1>
            <p style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>
              Category beats assigned to sub-editors & editors, and active stories currently in review.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <Link
              href={ah("/admin/review")}
              style={{
                padding: "8px 14px",
                borderRadius: 8,
                background: "#dc2626",
                color: "#fff",
                fontSize: 13,
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              Open Approvals Queue →
            </Link>
            {role === "ADMIN" && (
              <Link
                href={ah("/admin/users")}
                style={{
                  padding: "8px 14px",
                  borderRadius: 8,
                  background: "#fff",
                  border: "1px solid #cbd5e1",
                  color: "#0f172a",
                  fontSize: 13,
                  fontWeight: 700,
                  textDecoration: "none",
                }}
              >
                Manage Beat Assignments
              </Link>
            )}
          </div>
        </div>

        {/* Reviewer Beat Workload */}
        <section style={{ marginBottom: 24 }}>
          <h2 style={{ fontSize: 15, fontWeight: 800, color: "#0f172a", marginBottom: 10 }}>Reviewer Workload & Beats</h2>
          {reviewers.length === 0 ? (
            <div style={{ background: "#fff", borderRadius: 10, padding: 20, border: "1px solid #e2e8f0", color: "#64748b", fontSize: 13 }}>
              No active Sub-Editors or Editors found. Add editorial staff under Team & Reporters.
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 14 }}>
              {reviewers.map((r) => (
                <div key={r.id} style={{ background: "#fff", borderRadius: 10, padding: 16, border: "1px solid #e2e8f0" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: "#0f172a" }}>{r.name}</div>
                      <div style={{ fontSize: 11, color: "#64748b" }}>{r.role} · {r.email}</div>
                    </div>
                    <span style={{ padding: "3px 9px", borderRadius: 999, background: "#eff6ff", color: "#1d4ed8", fontSize: 12, fontWeight: 800 }}>
                      {r._count.assignedReviews} active
                    </span>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                    {r.assignedCategories.length === 0 ? (
                      <span style={{ fontSize: 11, color: "#94a3b8" }}>All beats / general pool</span>
                    ) : (
                      r.assignedCategories.map((ac) => (
                        <span
                          key={ac.category.id}
                          style={{
                            padding: "2px 8px",
                            borderRadius: 6,
                            background: "#f1f5f9",
                            color: "#334155",
                            fontSize: 11,
                            fontWeight: 600,
                          }}
                        >
                          {ac.category.nameEn || ac.category.name}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Active Stories in Queue */}
        <section style={{ background: "#fff", borderRadius: 10, border: "1px solid #e2e8f0", overflow: "hidden" }}>
          <div style={{ padding: "14px 18px", borderBottom: "1px solid #f1f5f9" }}>
            <h2 style={{ fontSize: 15, fontWeight: 800, color: "#0f172a", margin: 0 }}>Stories Assigned & Awaiting Decision</h2>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", textAlign: "left" }}>
                  <th style={{ padding: "10px 14px", color: "#475569" }}>Story</th>
                  <th style={{ padding: "10px 14px", color: "#475569" }}>Status</th>
                  <th style={{ padding: "10px 14px", color: "#475569" }}>Author</th>
                  <th style={{ padding: "10px 14px", color: "#475569" }}>Assigned Reviewer</th>
                </tr>
              </thead>
              <tbody>
                {queueArticles.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ padding: 24, textAlign: "center", color: "#64748b" }}>
                      No stories currently awaiting editorial action.
                    </td>
                  </tr>
                ) : (
                  queueArticles.map((art) => (
                    <tr key={art.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "10px 14px" }}>
                        <Link href={ah(`/admin/content/${art.id}`)} style={{ color: "#0f172a", fontWeight: 600, textDecoration: "none" }}>
                          {art.title}
                        </Link>
                        {art.category && (
                          <div style={{ fontSize: 11, color: "#64748b" }}>{art.category.name}</div>
                        )}
                      </td>
                      <td style={{ padding: "10px 14px", fontWeight: 700, color: "#2563eb" }}>{art.status}</td>
                      <td style={{ padding: "10px 14px", color: "#475569" }}>{art.author?.name || "-"}</td>
                      <td style={{ padding: "10px 14px", color: "#0f172a", fontWeight: 600 }}>
                        {art.assignedReviewer?.name || "Unassigned Pool"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
