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
import { getTenantConfig } from "@rayalaseema/config";
import { getLicenseStatus } from "@/lib/saas-license";

export default async function DashboardPage() {
  const tenant = getTenantConfig();
  const h = await headers();
  const headerTenantSlug = h.get("x-tenant-slug");
  const isCustomDomain = Boolean(h.get("x-tenant-custom-domain"));
  const tenantPrefix = headerTenantSlug && !isCustomDomain ? `/${headerTenantSlug}` : "";

  // Server-side Defense-in-Depth: Verify authentication before accessing DB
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
    redirect("/logout?reason=revoked");
  }
  if (state.mustChangePassword) {
    redirect(`${tenantPrefix}/admin/change-password`);
  }

  const role = ((session.user as any)?.role as string | undefined) ?? state.role;
  // Reporters get bounced to their own portal
  if (role === "REPORTER") {
    redirect(`${tenantPrefix}${landingFor("REPORTER")}`);
  }

  // First-time KYC nudge: if the staff member hasn't started their KYC
  // (status === PENDING) AND they haven't already been redirected once
  // this session, push them to the onboarding form. Cookie expires in
  // 30 days so a long-idle PENDING user gets the prompt again on next
  // visit.
  //
  // Why we redirect via /api/onboarding/kyc-nudge rather than
  // /onboarding/kyc directly: Next.js 15+ forbids cookie WRITES from
  // Server Components. The route handler at /api/onboarding/kyc-nudge
  // sets the suppression cookie + 302s onward. Pages can still READ
  // cookies, which is all we do here.
  if (userId && role && role !== "USER") {
    try {
      const cookieStore = await cookies();
      const alreadyNudged = cookieStore.get("kyc_nudge_seen")?.value === "1";
      if (!alreadyNudged) {
        const profile = await prisma.reporterProfile.findUnique({
          where: { userId },
          select: { kycStatus: true },
        }).catch(() => null);
        if (profile?.kycStatus === "PENDING") {
          redirect("/api/onboarding/kyc-nudge");
        }
      }
    } catch (e: any) {
      if (e?.digest?.startsWith("NEXT_REDIRECT")) throw e;
      console.warn("[DashboardPage] KYC check note:", e);
    }
  }

  const [stats, siteConfig, license] = await Promise.all([
    getDashboardStats(),
    getSiteConfig().catch(() => ({} as Record<string, string>)),
    getLicenseStatus().catch(() => null),
  ]);
  const siteName = (siteConfig as Record<string, string>)?.site_title || (siteConfig as Record<string, string>)?.site_title_local || tenant.name;

  const validUntilDate = license?.validUntil ? new Date(license.validUntil) : null;
  const daysLeft = validUntilDate ? Math.ceil((validUntilDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)) : null;

  const statCards = [
    { label: "Published", value: stats.publishedArticles, color: "#16a34a", href: "/admin/content?status=PUBLISHED", icon: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" },
    { label: "Drafts", value: stats.draftArticles, color: "#eab308", href: "/admin/content?status=DRAFT", icon: "M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" },
    { label: "In Review", value: stats.inReviewArticles, color: "#3b82f6", href: "/admin/content?status=IN_REVIEW", icon: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" },
    { label: "Categories", value: stats.totalCategories, color: "#8b5cf6", href: "/admin/categories", icon: "M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" },
    { label: "Breaking News", value: stats.breakingNewsCount, color: "#ef4444", href: "/admin/content?type=BREAKING_NEWS", icon: "M13 10V3L4 14h7v7l9-11h-7z" },
    { label: "Videos", value: stats.totalVideos, color: "#ec4899", href: "/admin/content?type=VIDEO", icon: "M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" },
    { label: "Web Stories", value: stats.totalStories, color: "#f59e0b", href: "/admin/content?type=WEB_STORY", icon: "M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" },
    { label: "Reels", value: stats.totalReels, color: "#14b8a6", href: "/admin/content?type=REEL", icon: "M7 4v16M17 4v16M3 8h4m10 0h4M3 12h18M3 16h4m10 0h4M4 20h16a1 1 0 001-1V5a1 1 0 00-1-1H4a1 1 0 00-1 1v14a1 1 0 001 1z" },
    { label: "Cartoons", value: stats.totalCartoons, color: "#6366f1", href: "/admin/content?type=CARTOON", icon: "M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" },
    { label: "Active Ads", value: stats.totalAds, color: "#64748b", href: "/admin/ads", icon: "M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" },
  ];

  // KYC banner state lives entirely in <AdminKycBanner /> (rendered by the
  // (dashboard) layout). That one handles all three states - PENDING (amber),
  // SUBMITTED (blue), REJECTED (red) - and disappears on VERIFIED. The
  // duplicate inline banner that used to live here always rendered red and
  // never reflected the SUBMITTED state, so it's been removed.

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f3f4f6" }}>
      <main className="admin-main">
        {/* Header */}
        <div className="dashboard-header">
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: "#111" }}>Dashboard</h1>
            <p style={{ fontSize: 13, color: "#888", marginTop: 4 }}>Welcome to {siteName} CMS</p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Link
              href="/admin/api-status"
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
              title="Check system health, databases, external APIs, and AI models"
            >
              <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#22c55e", display: "inline-block", boxShadow: "0 0 6px #22c55e" }} />
              API Status
            </Link>
            <KycGatedLink
              href="/admin/content/new"
              style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 20px", background: "#FF2C2C", color: "#fff", borderRadius: 8, fontSize: 14, fontWeight: 700, textDecoration: "none" }}
              action="create articles"
            >
              + New Article
            </KycGatedLink>
          </div>
        </div>

        {/* Trending desk breakout alert (spec 12.11); renders nothing when quiet */}
        <BreakoutBanner />

        {/* Subscription & Plan Status Hero Bar */}
        {license && license.isManaged && (
          <div style={{ background: "#fff", borderRadius: 12, border: "1px solid #e5e7eb", padding: "16px 20px", marginBottom: 20, display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 14, boxShadow: "0 1px 2px rgba(0,0,0,0.04)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ width: 44, height: 44, borderRadius: 10, background: "#f0fdf4", border: "1px solid #bbf7d0", color: "#16a34a", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 15, fontWeight: 800, color: "#111827" }}>
                    {license.planName || "Website Basic Plan"}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 999, background: license.status === "ACTIVE" ? "#dcfce7" : "#fef3c7", color: license.status === "ACTIVE" ? "#15803d" : "#b45309" }}>
                    ● {license.status}
                  </span>
                </div>
                <p style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>
                  Subscription Fee: <strong>₹{((license.amount || 49900) / 100).toLocaleString("en-IN")}/month</strong> • {daysLeft !== null ? `${daysLeft} days until next renewal` : "Managed license"}
                </p>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Link
                href="/admin/subscription"
                style={{ padding: "8px 14px", borderRadius: 8, background: "#f3f4f6", color: "#374151", fontSize: 12, fontWeight: 700, textDecoration: "none", border: "1px solid #e5e7eb" }}
              >
                Plan Features & Details &rarr;
              </Link>
              {license.paymentUrl ? (
                <a
                  href={license.paymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ padding: "8px 16px", borderRadius: 8, background: "#10b981", color: "#fff", fontSize: 12, fontWeight: 700, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6 }}
                >
                  💳 Renew / Pay Now
                </a>
              ) : (
                <Link
                  href="/admin/subscription"
                  style={{ padding: "8px 16px", borderRadius: 8, background: "#10b981", color: "#fff", fontSize: 12, fontWeight: 700, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6 }}
                >
                  💳 Renew / Pay Now
                </Link>
              )}
            </div>
          </div>
        )}

        {/* Stats Grid */}
        <div className="stat-grid">
          {statCards.map((s) => (
            <Link key={s.label} href={s.href} className="stat-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ width: 40, height: 40, borderRadius: 10, background: `${s.color}1a`, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                  <svg width="20" height="20" fill="none" stroke={s.color} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={s.icon} />
                  </svg>
                </span>
                <span className="stat-value">{(s.value ?? 0).toLocaleString()}</span>
              </div>
              <p style={{ fontSize: 13, color: "#6b7280", fontWeight: 600, marginTop: 14 }}>{s.label}</p>
            </Link>
          ))}
        </div>

        {/* Quick Actions */}
        <div className="quick-grid">
          {[
            { label: "New Content", href: "/admin/content/new", icon: "+", gated: true, action: "create articles" },
            { label: "Breaking News", href: "/admin/content/new", icon: "!", gated: true, action: "create breaking news" },
            { label: "Upload ePaper", href: "/admin/epaper", icon: "^", gated: false },
            { label: "Add Category", href: "/admin/categories", icon: "#", gated: false },
          ].map((a) => {
            const cardStyle = { background: "#fff", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,0.06)", textDecoration: "none", textAlign: "center" as const };
            const inner = (
              <>
                <span style={{ fontSize: 28, display: "block", marginBottom: 8 }}>{a.icon}</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: "#555" }}>{a.label}</span>
              </>
            );
            return a.gated ? (
              <KycGatedLink key={a.label} href={a.href} style={cardStyle} action={a.action}>
                {inner}
              </KycGatedLink>
            ) : (
              <Link key={a.label} href={a.href} style={cardStyle}>
                {inner}
              </Link>
            );
          })}
        </div>

        {/* Recent Articles */}
        <div style={{ background: "#fff", borderRadius: 10, boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
          <div style={{ padding: "16px 20px", borderBottom: "1px solid #f3f4f6", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: "#111" }}>Recent Articles</h2>
            <Link href="/admin/content" style={{ fontSize: 13, color: "#FF2C2C", fontWeight: 600, textDecoration: "none" }}>View All</Link>
          </div>
          <RecentArticlesTable articles={(stats.recentArticles as any) ?? []} />
        </div>
      </main>
    </div>
  );
}
