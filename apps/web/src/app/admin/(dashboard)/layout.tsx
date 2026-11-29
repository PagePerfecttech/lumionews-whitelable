// Shared layout for every /admin page in the (dashboard) route group.
// Renders:
//   1. The fixed Sidebar - hoisted here from each page so it doesn't
//      re-mount on every navigation.
//   2. The KYC nag banner - follows the user wherever they navigate
//      until they hit VERIFIED.
//   3. Server-side defense-in-depth: enforces authentication, active session
//      state, password rotation, and role-based route access independently of middleware.

import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { validateActiveSession } from "@/lib/session-guard";
import { AdminKycBanner } from "@/components/admin-kyc-banner";
import { KycSessionRefresher } from "@/components/kyc-session-refresher";
import { Sidebar } from "@/components/sidebar";
import { AdminProviders } from "@/components/admin-providers";
import { canVisit, landingFor, type Role } from "@/lib/roles";
import { getSiteConfig } from "@/lib/db-queries";
import { getLicenseStatus, type LicenseInfo } from "@/lib/saas-license";
import { prisma } from "@rayalaseema/db";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const h = await headers();
  const headerTenantSlug = h.get("x-tenant-slug");
  const session = await auth();
  if (!session?.user) {
    redirect(headerTenantSlug ? `/${headerTenantSlug}/admin/login` : "/admin/login");
  }

  const userId = (session.user as any)?.id as string | undefined;
  if (!userId) {
    redirect(headerTenantSlug ? `/${headerTenantSlug}/admin/login` : "/admin/login");
  }

  // Server-side active session and revocation validation
  const sessionState = await validateActiveSession(userId);
  if (sessionState.status === "gone") {
    redirect("/admin/logout?reason=revoked");
  }

  const pathname = h.get("x-pathname") || h.get("x-invoke-path") || "";

  // Enforce password rotation
  if (sessionState.mustChangePassword && pathname !== "/admin/change-password" && pathname !== "/change-password") {
    redirect("/admin/change-password");
  }

  // Per-tenant SaaS subscription & feature guard (falls back to global license only for non-tenant platform admins)
  const sessionTenantId = (session.user as any)?.tenantId as string | null | undefined;
  let tenantRecord: { slug: string; status: string; planId: string; features: any } | null = null;
  if (sessionTenantId) {
    tenantRecord = await prisma.tenant
      .findUnique({
        where: { id: sessionTenantId },
        select: { slug: true, status: true, planId: true, features: true },
      })
      .catch(() => null);
  }

  const license: LicenseInfo = tenantRecord
    ? {
        isManaged: true,
        status: tenantRecord.status as any,
        planId: tenantRecord.planId,
        planName:
          tenantRecord.planId === "bundle"
            ? "Mobile Bundle"
            : tenantRecord.planId === "basic"
              ? "Basic Portal"
              : "Pro Publisher",
        paymentUrl: null,
        features: {
          enableEpaper: (tenantRecord.features as any)?.epaper !== false,
          enableMobileApi: (tenantRecord.features as any)?.mobileApi !== false,
          enableYouTubeSync: (tenantRecord.features as any)?.youtubeSync !== false,
          enableMandiRates: true,
          enablePreciousMetals: true,
          enablePolls: true,
        },
      }
    : await getLicenseStatus();
  if (license.status === "UNLICENSED") {
    if (!pathname.startsWith("/admin/subscription")) {
      redirect("/admin/subscription?unlicensed=true");
    }
  }
  if (
    license.status === "SUSPENDED" ||
    license.status === "EXPIRED" ||
    license.status === "CANCELLED"
  ) {
    if (!pathname.startsWith("/admin/subscription")) {
      redirect("/admin/subscription?locked=subscription");
    }
  }

  const initialRole = ((session.user as any)?.role as Role | undefined) ?? (sessionState.role as Role | undefined);

  // Enforce role-based access control on server side
  if (initialRole && pathname && !canVisit(initialRole, pathname)) {
    redirect(landingFor(initialRole));
  }

  // Modular Plan Feature Gates: If the client's current subscription disables a module,
  // block direct URL navigation and redirect to /admin/subscription with locked notice.
  const features = license.features || {};
  if (pathname.startsWith("/admin/epaper") && features.enableEpaper === false) {
    redirect("/admin/subscription?locked=epaper");
  }
  if (pathname.startsWith("/admin/mandi") && features.enableMandiRates === false) {
    redirect("/admin/subscription?locked=mandi");
  }
  if (pathname.startsWith("/admin/precious-metals") && features.enablePreciousMetals === false) {
    redirect("/admin/subscription?locked=precious-metals");
  }
  if (pathname.startsWith("/admin/polls") && features.enablePolls === false) {
    redirect("/admin/subscription?locked=polls");
  }
  if ((pathname.startsWith("/admin/youtube") || pathname.startsWith("/admin/trending")) && features.enableYouTubeSync === false) {
    redirect("/admin/subscription?locked=youtube");
  }
  if (pathname.startsWith("/admin/app-comments") && features.enableMobileApi === false) {
    redirect("/admin/subscription?locked=mobile");
  }

  // Suppress the banner on screens that already render their own KYC UI:
  //   - /onboarding/*  - the full onboarding form (admin staff)
  //   - /reporter/*    - the reporter portal has its own big KYC card
  //                      with the 3-step progress (Account → Documents →
  //                      Verification). Doubling them up looks broken.
  // Next 16 exposes the current pathname via the `x-pathname` header set
  // by middleware; fall back to a string match for safety.
  const suppressBanner =
    pathname.startsWith("/onboarding") ||
    pathname.startsWith("/admin/onboarding") ||
    pathname.startsWith("/reporter") ||
    pathname.startsWith("/admin/reporter") ||
    // Forced password change has the floor - KYC nudge would just be noise
    // on top of "you can't navigate elsewhere until you set a password".
    pathname === "/change-password" ||
    pathname === "/admin/change-password";

  // Reporter portal has its own chrome (ReporterShell: red header + bottom
  // tab bar). The admin sidebar would just sit behind it as dead space -
  // and worse, a REPORTER has nothing to click in the admin nav anyway.
  // Same suppression for /change-password where the user is locked to a
  // single screen.
  const suppressSidebar =
    pathname.startsWith("/reporter") ||
    pathname.startsWith("/admin/reporter") ||
    pathname === "/change-password" ||
    pathname === "/admin/change-password";

  // ADMINs are exempt from KYC server-side (see lib/kyc-guard.ts) - they
  // can publish without verification, so nagging them with a banner that
  // says "Complete your KYC to enable publishing" is factually wrong.
  // Editors + sub-editors still see the banner because publish APIs gate
  // them on VERIFIED.
  const suppressKycForRole = initialRole === "ADMIN";

  // Fetch client publication branding from DB (scoped to logged-in tenant when available)
  const siteConfig: Record<string, string> = await getSiteConfig(tenantRecord?.slug || headerTenantSlug || undefined).catch(() => ({}));
  const siteTitle = siteConfig.site_title || siteConfig.site_title_local || "";
  const logoUrl = siteConfig.logo_url || "";
  const brandColor = siteConfig.brand_color || "";

  return (
    <AdminProviders session={session}>
      {/* Re-reads kycStatus from the DB into the JWT so a user verified by
          an admin sees the gate clear without logging out. Self-gates to
          non-verified non-admins; inert otherwise. */}
      <KycSessionRefresher />
      {!suppressSidebar && (
        <Sidebar
          initialRole={initialRole}
          siteTitle={siteTitle}
          logoUrl={logoUrl}
          brandColor={brandColor}
          planFeatures={license.features as Record<string, boolean> | undefined}
        />
      )}
      {/* SaaS Grace Period Renewal Reminder */}
      {license.isManaged && license.status === "GRACE_PERIOD" && (
        <div style={{ marginLeft: suppressSidebar ? 0 : 240, background: "#fef3c7", borderBottom: "1px solid #fde68a", padding: "10px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 13, color: "#92400e", zIndex: 30, position: "relative" }}>
          <span>
            ⚠️ <strong>Subscription Renewal Due:</strong> Your monthly plan ({license.planName || "Website Plan"}) is pending payment. Please renew to avoid CMS access suspension.
          </span>
          {license.paymentUrl && (
            <a
              href={license.paymentUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ background: "#d97706", color: "#fff", padding: "4px 12px", borderRadius: 6, fontWeight: 700, textDecoration: "none", fontSize: 12 }}
            >
              Pay via Razorpay &rarr;
            </a>
          )}
        </div>
      )}
      {/* The KYC banner does its own prisma.findUnique on every render,
          which used to block the WHOLE layout from streaming on every
          soft-nav between dashboard pages - that delay is what made the
          page swap look like a flash. Wrapping it in <Suspense> lets the
          rest of the layout (sidebar + children) stream immediately;
          the banner pops in once the query resolves (~10–30ms). */}
      {userId && !suppressBanner && !suppressKycForRole && (
        <Suspense fallback={null}>
          <AdminKycBanner userId={userId} />
        </Suspense>
      )}
      {children}
    </AdminProviders>
  );
}
