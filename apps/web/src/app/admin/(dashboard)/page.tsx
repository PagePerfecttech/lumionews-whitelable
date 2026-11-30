import Link from "next/link";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { RecentArticlesTable } from "@/components/dashboard/recent-articles-table";
import { BreakoutBanner } from "@/components/dashboard/breakout-banner";
import { KycGatedLink } from "@/components/kyc-gated-link";
import { getDashboardStats } from "@/lib/admin-queries";
import { auth } from "@/lib/auth";
import { validateActiveSession } from "@/lib/session-guard";
import { landingFor } from "@/lib/roles";
import { prisma } from "@rayalaseema/db";
import { getSiteConfig } from "@/lib/db-queries";
import {
  computeEffectiveTenantStatus,
  getLicenseStatus,
  getPlanMeta,
  normalizeTenantFeatures,
  type LicenseInfo,
} from "@/lib/saas-license";
import { tenantAdminHref, tenantPublicHref } from "@/lib/tenant-links";

export default async function DashboardPage() {
  const h = await headers();
  const headerTenantSlug = h.get("x-tenant-slug");
  const isCustomDomain = Boolean(h.get("x-tenant-custom-domain"));
  const tenantPrefix = headerTenantSlug && !isCustomDomain ? `/${headerTenantSlug}` : "";

  const session = await auth();
  if (!session?.user) {
    redirect(`${tenantPrefix}/admin/login`);
  }

  const userId = (session.user as any)?.id as string | undefined;
  if (!userId) {
    redirect(`${tenantPrefix}/admin/login`);
  }

  const state = await validateActiveSession(userId);
  if (state.status === "gone") {
    redirect(`${tenantPrefix}/admin/logout?reason=revoked`);
  }
  if (state.mustChangePassword) {
    redirect(`${tenantPrefix}/admin/change-password`);
  }

  const role = ((session.user as any)?.role as string | undefined) ?? state.role;
  if (role === "REPORTER") {
    redirect(`${tenantPrefix}${landingFor("REPORTER")}`);
  }

  if (userId && role && role !== "USER" && role !== "ADMIN") {
    try {
      const cookieStore = await cookies();
      const alreadyNudged = cookieStore.get("kyc_nudge_seen")?.value === "1";
      if (!alreadyNudged) {
        const profile = await prisma.reporterProfile
          .findUnique({
            where: { userId },
            select: { kycStatus: true },
          })
          .catch(() => null);
        if (profile?.kycStatus === "PENDING") {
          redirect("/api/onboarding/kyc-nudge");
        }
      }
    } catch (e: any) {
      if (e?.digest?.startsWith("NEXT_REDIRECT")) throw e;
      console.warn("[DashboardPage] KYC check note:", e);
    }
  }

  const sessionTenantId = ((session.user as any)?.tenantId as string | null | undefined) ?? state.tenantId ?? null;

  const [stats, siteConfig, tenantRecord] = await Promise.all([
    getDashboardStats(sessionTenantId),
    getSiteConfig(headerTenantSlug || undefined).catch(() => ({} as Record<string, string>)),
    sessionTenantId
      ? prisma.tenant
          .findUnique({
            where: { id: sessionTenantId },
            select: { slug: true, name: true, status: true, planId: true, validUntil: true, features: true },
          })
          .catch(() => null)
      : Promise.resolve(null),
  ]);

  const license: LicenseInfo = tenantRecord
    ? {
        isManaged: true,
        status: computeEffectiveTenantStatus(tenantRecord.status, tenantRecord.validUntil),
        planId: tenantRecord.planId,
        planName: getPlanMeta(tenantRecord.planId).name,
        amount: getPlanMeta(tenantRecord.planId).amountInr * 100,
        paymentUrl: tenantAdminHref("/admin/subscription", tenantPrefix),
        validUntil: tenantRecord.validUntil ? tenantRecord.validUntil.toISOString() : null,
        features: normalizeTenantFeatures(tenantRecord.planId, tenantRecord.features),
      }
    : await getLicenseStatus();

  const siteName =
    (siteConfig as Record<string, string>)?.site_title ||
    (siteConfig as Record<string, string>)?.site_title_local ||
    tenantRecord?.name ||
    "NewsLinks";

  const validUntilDate = license?.validUntil ? new Date(license.validUntil) : null;
  const daysLeft = validUntilDate ? Math.ceil((validUntilDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)) : null;
  const ah = (p: string) => tenantAdminHref(p, tenantPrefix);
  const ph = (p: string) => tenantPublicHref(p, tenantPrefix);

  const kpiCards = [
    { label: "Total Articles", value: stats.totalArticles, color: "#0f172a", href: ah("/admin/content"), sub: "All active stories" },
    { label: "Published", value: stats.publishedArticles, color: "#16a34a", href: ah("/admin/content?status=PUBLISHED"), sub: "Live on site" },
    { label: "Drafts", value: stats.draftArticles, color: "#d97706", href: ah("/admin/content?status=DRAFT"), sub: "Work in progress" },
    { label: "Scheduled", value: stats.scheduledArticles, color: "#7c3aed", href: ah("/admin/content?status=SCHEDULED"), sub: "Queued to publish" },
    { label: "Pending Approvals", value: stats.pendingApprovals, color: "#2563eb", href: ah("/admin/review"), sub: "Submitted & in review" },
    { label: "Reporters", value: stats.totalReporters, color: "#0891b2", href: ah("/admin/users?role=REPORTER"), sub: `${stats.activeReporters} active` },
    { label: "Total Views", value: stats.totalViews, color: "#e11d48", href: ah("/admin/analytics"), sub: "Tracked article reads" },
    { label: "Breaking Flashes", value: stats.breakingNewsCount, color: "#ef4444", href: ah("/admin/content?type=BREAKING_NEWS"), sub: "Active tickers" },
  ];

  const shortcuts = [
    { label: "+ New Article", href: "/admin/content/new", gated: true, action: "create articles" },
    { label: "Breaking Flash", href: "/admin/content/new?type=BREAKING_NEWS", gated: true, action: "create breaking news" },
    { label: "Review Queue", href: ah("/admin/review"), gated: false },
    { label: "Upload ePaper", href: ah("/admin/epaper"), gated: false, show: license.features?.enableEpaper !== false },
    { label: "Send Push Alert", href: ah("/admin/push"), gated: false },
    { label: "Page Builder", href: ah("/admin/page-builder"), gated: false },
  ].filter((s) => s.show !== false);

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f8fafc" }}>
      <main className="admin-main">
        {/* Header */}
        <div className="dashboard-header">
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: "#0f172a" }}>Newsroom Operations</h1>
            <p style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>
              Welcome to <strong>{siteName}</strong> editorial CMS
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <a
              href={ph("/")}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                padding: "8px 14px",
                background: "#fff",
                color: "#0f172a",
                border: "1px solid #cbd5e1",
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              View Live Site ↗
            </a>
            <Link
              href={ah("/admin/api-status")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "8px 14px",
                background: "#f0fdf4",
                color: "#16a34a",
                border: "1px solid #bbf7d0",
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#22c55e", display: "inline-block" }} />
              System Health
            </Link>
            <KycGatedLink
              href="/admin/content/new"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "10px 18px",
                background: "#dc2626",
                color: "#fff",
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 700,
                textDecoration: "none",
              }}
              action="create articles"
            >
              + New Article
            </KycGatedLink>
          </div>
        </div>

        <BreakoutBanner />

        {/* Subscription & Plan Status Hero Bar */}
        {license && license.isManaged && (
          <div
            style={{
              background: "#fff",
              borderRadius: 10,
              border: "1px solid #e2e8f0",
              padding: "14px 18px",
              marginBottom: 18,
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 15, fontWeight: 800, color: "#0f172a" }}>
                  {license.planName || "Publisher Plan"}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: 999,
                    background: license.status === "ACTIVE" ? "#dcfce7" : "#fef3c7",
                    color: license.status === "ACTIVE" ? "#15803d" : "#b45309",
                  }}
                >
                  ● {license.status}
                </span>
              </div>
              <p style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                Plan Rate: <strong>₹{((license.amount || 49900) / 100).toLocaleString("en-IN")}/month</strong> •{" "}
                {daysLeft !== null ? `${daysLeft} days remaining` : "Active SaaS Workspace"}
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Link
                href={ah("/admin/subscription")}
                style={{
                  padding: "7px 12px",
                  borderRadius: 7,
                  background: "#f8fafc",
                  color: "#334155",
                  fontSize: 12,
                  fontWeight: 700,
                  textDecoration: "none",
                  border: "1px solid #e2e8f0",
                }}
              >
                Manage Plan →
              </Link>
              <Link
                href={ah("/admin/subscription")}
                style={{
                  padding: "7px 14px",
                  borderRadius: 7,
                  background: "#059669",
                  color: "#fff",
                  fontSize: 12,
                  fontWeight: 700,
                  textDecoration: "none",
                }}
              >
                Renew / Upgrade
              </Link>
            </div>
          </div>
        )}

        {/* Primary KPI Grid */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(195px, 1fr))",
            gap: 14,
            marginBottom: 20,
          }}
        >
          {kpiCards.map((s) => (
            <Link
              key={s.label}
              href={s.href}
              style={{
                background: "#fff",
                borderRadius: 10,
                padding: "16px 18px",
                border: "1px solid #e2e8f0",
                textDecoration: "none",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 6,
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 700, color: "#64748b" }}>{s.label}</span>
              <span style={{ fontSize: 28, fontWeight: 800, color: s.color, lineHeight: 1.1 }}>
                {(s.value ?? 0).toLocaleString()}
              </span>
              <span style={{ fontSize: 11, color: "#94a3b8" }}>{s.sub}</span>
            </Link>
          ))}
        </div>

        {/* Newsroom Shortcuts */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 20 }}>
          {shortcuts.map((a) =>
            a.gated ? (
              <KycGatedLink
                key={a.label}
                href={a.href}
                action={a.action}
                style={{
                  padding: "9px 14px",
                  borderRadius: 8,
                  background: "#fff",
                  border: "1px solid #e2e8f0",
                  color: "#0f172a",
                  fontSize: 13,
                  fontWeight: 700,
                  textDecoration: "none",
                }}
              >
                {a.label}
              </KycGatedLink>
            ) : (
              <Link
                key={a.label}
                href={a.href}
                style={{
                  padding: "9px 14px",
                  borderRadius: 8,
                  background: "#fff",
                  border: "1px solid #e2e8f0",
                  color: "#0f172a",
                  fontSize: 13,
                  fontWeight: 700,
                  textDecoration: "none",
                }}
              >
                {a.label}
              </Link>
            ),
          )}
        </div>

        {/* Two-Column Operational View: Recent Activity + Top Performing Articles */}
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(260px, 1fr)", gap: 18, alignItems: "start" }}>
          <div style={{ background: "#fff", borderRadius: 10, border: "1px solid #e2e8f0", overflow: "hidden" }}>
            <div style={{ padding: "14px 18px", borderBottom: "1px solid #f1f5f9", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ fontSize: 15, fontWeight: 800, color: "#0f172a", margin: 0 }}>Recent Publishing Activity</h2>
              <Link href={ah("/admin/content")} style={{ fontSize: 12, color: "#dc2626", fontWeight: 700, textDecoration: "none" }}>
                View All →
              </Link>
            </div>
            <RecentArticlesTable articles={(stats.recentArticles as any) ?? []} />
          </div>

          <div style={{ background: "#fff", borderRadius: 10, border: "1px solid #e2e8f0", overflow: "hidden" }}>
            <div style={{ padding: "14px 18px", borderBottom: "1px solid #f1f5f9", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ fontSize: 15, fontWeight: 800, color: "#0f172a", margin: 0 }}>Top Performing Articles</h2>
              <Link href={ah("/admin/analytics")} style={{ fontSize: 12, color: "#2563eb", fontWeight: 700, textDecoration: "none" }}>
                Analytics →
              </Link>
            </div>
            <div style={{ padding: 14 }}>
              {(stats.topArticles || []).length === 0 ? (
                <p style={{ fontSize: 13, color: "#64748b", margin: "8px 0" }}>
                  No published articles with tracked views yet.
                </p>
              ) : (
                <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 12 }}>
                  {(stats.topArticles as any[]).map((art, i) => (
                    <li key={art.id} style={{ display: "flex", alignItems: "flex-start", gap: 10, paddingBottom: 10, borderBottom: "1px solid #f8fafc" }}>
                      <span style={{ width: 22, height: 22, borderRadius: 6, background: "#f1f5f9", color: "#475569", fontSize: 11, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                        {i + 1}
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <Link
                          href={ah(`/admin/content/${art.id}`)}
                          style={{ fontSize: 13, fontWeight: 600, color: "#0f172a", textDecoration: "none", display: "block", lineHeight: 1.35 }}
                        >
                          {art.title}
                        </Link>
                        <div style={{ fontSize: 11, color: "#64748b", marginTop: 3, display: "flex", justifyContent: "space-between" }}>
                          <span>{art.category?.name || "News"}</span>
                          <strong>{(art.viewCount ?? 0).toLocaleString()} views</strong>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
