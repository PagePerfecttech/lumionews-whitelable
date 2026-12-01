"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutDashboard,
  BarChart3,
  Newspaper,
  FolderTree,
  MapPin,
  Zap,
  Clock,
  Rss,
  Users,
  UserCheck,
  GitBranch,
  CheckSquare,
  Image as ImageIcon,
  Video,
  TrendingUp,
  Film,
  BookOpen,
  Radio,
  Sparkles,
  Vote,
  MessageSquare,
  Smartphone,
  Bell,
  Megaphone,
  Wallet,
  LayoutTemplate,
  ListTree,
  ExternalLink,
  Palette,
  Search as SearchIcon,
  KeyRound,
  Activity,
  Settings,
  CreditCard,
  ShieldCheck,
  UserCog,
  FileCheck,
  Coins,
  Wheat,
} from "lucide-react";
import type { Role } from "@/lib/roles";
import { getTenantConfig, type TenantFeatureFlags } from "@rayalaseema/config";
import { useTenantPaths } from "@/lib/use-tenant-paths";

const SIDEBAR_NAV_ID = "admin-sidebar-nav";

const ALL: Role[] = ["ADMIN", "EDITOR", "SUB_EDITOR"];
const EDITORIAL: Role[] = ["ADMIN", "EDITOR"];
const ADMIN_ONLY: Role[] = ["ADMIN"];

interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  roles: Role[];
  feature?: keyof TenantFeatureFlags | "enableMobileApi";
  matchExact?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "OVERVIEW",
    items: [
      { name: "Dashboard", href: "/admin", roles: ALL, icon: LayoutDashboard, matchExact: true },
      { name: "Analytics", href: "/admin/analytics", roles: EDITORIAL, icon: BarChart3 },
    ],
  },
  {
    label: "NEWSROOM",
    items: [
      { name: "Articles", href: "/admin/content", roles: ALL, icon: Newspaper },
      { name: "Categories", href: "/admin/categories", roles: ADMIN_ONLY, icon: FolderTree },
      { name: "Locations", href: "/admin/locations", roles: ADMIN_ONLY, icon: MapPin },
      { name: "Breaking News", href: "/admin/content?type=BREAKING_NEWS", roles: EDITORIAL, icon: Zap },
      { name: "Scheduled News", href: "/admin/content?status=SCHEDULED", roles: EDITORIAL, icon: Clock },
      { name: "RSS & Wire Import", href: "/admin/rss-import", roles: EDITORIAL, icon: Rss },
    ],
  },
  {
    label: "EDITORIAL",
    items: [
      { name: "Reporters", href: "/admin/users?role=REPORTER", roles: ADMIN_ONLY, icon: UserCheck },
      { name: "Editors & Staff", href: "/admin/users", roles: ADMIN_ONLY, icon: Users },
      { name: "Assignments", href: "/admin/assignments", roles: EDITORIAL, icon: GitBranch },
      { name: "Approvals Queue", href: "/admin/review", roles: ALL, icon: CheckSquare },
      { name: "Newsroom Desks", href: "/admin/desks", roles: ADMIN_ONLY, icon: FileCheck },
    ],
  },
  {
    label: "MEDIA",
    items: [
      { name: "Photo Galleries", href: "/admin/content?type=PHOTO_GALLERY", roles: EDITORIAL, icon: ImageIcon },
      { name: "Videos", href: "/admin/content?type=VIDEO", roles: EDITORIAL, icon: Film },
      { name: "YouTube Sync", href: "/admin/youtube", roles: ALL, feature: "enableYouTubeSync", icon: Video },
      { name: "Trending Desk", href: "/admin/trending", roles: ALL, feature: "enableYouTubeSync", icon: TrendingUp },
    ],
  },
  {
    label: "PUBLISHING",
    items: [
      { name: "ePaper Studio", href: "/admin/epaper", roles: EDITORIAL, feature: "enableEpaper", icon: BookOpen },
      { name: "ePaper Templates", href: "/admin/epaper-templates", roles: ADMIN_ONLY, feature: "enableEpaper", icon: LayoutTemplate },
      { name: "ePaper Ads", href: "/admin/epaper-ads", roles: EDITORIAL, feature: "enableEpaper", icon: Megaphone },
      { name: "ePaper Analytics", href: "/admin/epaper-analytics", roles: EDITORIAL, feature: "enableEpaper", icon: BarChart3 },
      { name: "Live TV & Streams", href: "/admin/settings?tab=live-tv", roles: ADMIN_ONLY, icon: Radio },
      { name: "Web Stories & Shorts", href: "/admin/content?type=WEB_STORY", roles: EDITORIAL, icon: Sparkles },
      { name: "Mandi Rates", href: "/admin/mandi", roles: EDITORIAL, feature: "enableMandiRates", icon: Wheat },
      { name: "Gold & Silver", href: "/admin/precious-metals", roles: EDITORIAL, feature: "enablePreciousMetals", icon: Coins },
    ],
  },
  {
    label: "ENGAGEMENT",
    items: [
      { name: "Reader Polls", href: "/admin/polls", roles: EDITORIAL, feature: "enablePolls", icon: Vote },
      { name: "Web Comments", href: "/admin/comments", roles: EDITORIAL, icon: MessageSquare },
      { name: "App Comments", href: "/admin/app-comments", roles: EDITORIAL, feature: "enableMobileApi", icon: Smartphone },
      { name: "Push Notifications", href: "/admin/push", roles: EDITORIAL, icon: Bell },
    ],
  },
  {
    label: "MONETIZATION",
    items: [
      { name: "Advertisements", href: "/admin/ads", roles: ADMIN_ONLY, icon: Megaphone },
      { name: "AdSense", href: "/admin/settings?tab=adsense", roles: ADMIN_ONLY, icon: Coins },
      { name: "Contributor Payouts", href: "/admin/payments", roles: ADMIN_ONLY, icon: Wallet },
    ],
  },
  {
    label: "WEBSITE MANAGEMENT",
    items: [
      { name: "Homepage & Pages", href: "/admin/page-builder", roles: EDITORIAL, icon: LayoutTemplate },
      { name: "Menus & Navigation", href: "/admin/menu-builder/header", roles: EDITORIAL, icon: ListTree },
      { name: "Redirects", href: "/admin/redirects", roles: EDITORIAL, icon: GitBranch },
      { name: "Branding & Theme", href: "/admin/settings?tab=branding", roles: ADMIN_ONLY, icon: Palette },
    ],
  },
  {
    label: "SEO & INTEGRATIONS",
    items: [
      { name: "SEO, Sitemap & RSS", href: "/admin/seo", roles: EDITORIAL, icon: SearchIcon },
      { name: "Integrations & BYOK", href: "/admin/setup-portal", roles: ADMIN_ONLY, icon: KeyRound },
      { name: "Service Health", href: "/admin/api-status", roles: EDITORIAL, icon: Activity },
    ],
  },
  {
    label: "SETTINGS",
    items: [
      { name: "Portal Settings", href: "/admin/settings", roles: ADMIN_ONLY, icon: Settings },
      { name: "Profile Requests", href: "/admin/profile-requests", roles: EDITORIAL, icon: UserCog },
      { name: "Audit Logs", href: "/admin/audit-log", roles: EDITORIAL, icon: ShieldCheck },
      { name: "Subscription & Plan", href: "/admin/subscription", roles: ADMIN_ONLY, icon: CreditCard },
    ],
  },
];

export function Sidebar({
  initialRole,
  siteTitle,
  logoUrl,
  brandColor,
  planFeatures,
  tenantPrefix: explicitPrefix,
}: {
  initialRole?: Role;
  siteTitle?: string;
  logoUrl?: string;
  brandColor?: string;
  planFeatures?: Record<string, boolean>;
  tenantPrefix?: string;
}) {
  const tenant = getTenantConfig();
  const { tenantPrefix, internalPathname, adminHref, publicHref } = useTenantPaths(explicitPrefix);
  const searchParams = useSearchParams();
  const currentSearch = searchParams?.toString() ? `?${searchParams.toString()}` : "";

  let session: any = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const sessionRes = useSession();
    session = sessionRes?.data;
  } catch {
    session = null;
  }

  const clientRole = (session?.user as any)?.role as string | undefined;
  const rawRole = (clientRole || initialRole || "ADMIN") as string;
  const normalizedRole = rawRole.toUpperCase() as Role;
  const effectiveRole: Role = (["ADMIN", "EDITOR", "SUB_EDITOR", "REPORTER"].includes(normalizedRole)
    ? normalizedRole
    : "ADMIN") as Role;

  const [open, setOpen] = useState(false);
  const [navFilter, setNavFilter] = useState("");
  const close = () => setOpen(false);
  const navRef = useRef<HTMLElement>(null);

  const displayName = siteTitle || tenant.name || "NewsLinks";
  const displayShortName =
    (siteTitle || tenant.shortName || tenant.name || "NL")
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .join("")
      .slice(0, 3)
      .toUpperCase() || "NL";
  const effectiveLogo =
    logoUrl ||
    (tenant.assets.logoHorizontalWhite &&
      tenant.assets.logoHorizontalWhite !== "/logo-horizontal-white.webp"
      ? tenant.assets.logoHorizontalWhite
      : "");
  const effectiveBrandColor = brandColor || "var(--color-brand, #dc2626)";

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  useEffect(() => {
    try {
      const n = navRef.current || document.getElementById(SIDEBAR_NAV_ID);
      if (n) {
        n.style.visibility = "visible";
        const a = n.querySelector("[data-active-nav]") as HTMLElement | null;
        if (a) {
          const t = a.offsetTop - (n.clientHeight - a.clientHeight) / 2;
          n.scrollTop = Math.max(0, t);
        }
      }
    } catch { }
  }, [internalPathname]);

  const filteredGroups = useMemo(() => {
    const q = navFilter.trim().toLowerCase();
    return NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (item.feature && planFeatures && planFeatures[item.feature] === false) return false;
        if (item.feature && tenant?.features && (tenant.features as unknown as Record<string, boolean | undefined>)[item.feature] === false) return false;
        if (!item.roles.some((r) => r.toUpperCase() === effectiveRole)) return false;
        if (q && !item.name.toLowerCase().includes(q) && !group.label.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      }),
    })).filter((g) => g.items.length > 0);
  }, [effectiveRole, navFilter, planFeatures, tenant?.features]);

  const isNavItemActive = (item: NavItem) => {
    const [baseHref, queryPart] = item.href.split("?");
    if (queryPart) {
      return internalPathname === baseHref && currentSearch.includes(queryPart);
    }
    if (item.matchExact) {
      return internalPathname === baseHref;
    }
    // Avoid highlighting base `/admin/content` when a query sub-item matches
    if (baseHref === "/admin/content" && currentSearch) {
      const matchesSub = ["type=BREAKING_NEWS", "status=SCHEDULED", "type=PHOTO_GALLERY", "type=VIDEO", "type=WEB_STORY"].some((q) =>
        currentSearch.includes(q),
      );
      if (matchesSub) return false;
    }
    if (baseHref === "/admin/settings" && currentSearch) {
      const matchesSub = ["tab=live-tv", "tab=adsense", "tab=branding"].some((q) =>
        currentSearch.includes(q),
      );
      if (matchesSub) return false;
    }
    if (baseHref === "/admin/users" && currentSearch.includes("role=REPORTER")) {
      return false;
    }
    return (
      internalPathname === baseHref ||
      (baseHref !== "/" && baseHref !== "/admin" && internalPathname.startsWith(baseHref + "/"))
    );
  };

  return (
    <>
      {/* Mobile top bar */}
      <header className="admin-topbar">
        <button
          aria-label="Open menu"
          onClick={() => setOpen(true)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 38,
            height: 38,
            border: "none",
            background: "transparent",
            borderRadius: 8,
            cursor: "pointer",
            color: "#111827",
          }}
        >
          <svg width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        {effectiveLogo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={effectiveLogo} alt={displayName} style={{ height: 26, objectFit: "contain" }} />
        ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ background: effectiveBrandColor, color: "#fff", fontWeight: 900, fontSize: 13, padding: "2px 6px", borderRadius: 4 }}>
              {displayShortName}
            </div>
            <span style={{ fontWeight: 800, fontSize: 16, color: "#111" }}>{displayName}</span>
          </div>
        )}
      </header>

      <div className={`admin-backdrop${open ? " open" : ""}`} onClick={close} aria-hidden="true" />

      <aside
        className={`admin-sidebar${open ? " open" : ""}`}
        style={{
          width: 240,
          height: "100vh",
          background: "#0f172a",
          color: "#fff",
          position: "fixed",
          left: 0,
          top: 0,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          zIndex: 50,
          borderRight: "1px solid #1e293b",
        }}
      >
        {/* Publication Masthead + Quick Site Preview */}
        <div style={{ padding: "14px 16px", borderBottom: "1px solid #1e293b", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <Link href={adminHref("/admin")} onClick={close} style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            {effectiveLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={effectiveLogo} alt={displayName} style={{ height: 32, maxWidth: 148, objectFit: "contain", display: "block" }} />
            ) : (
              <>
                <div style={{ background: effectiveBrandColor, color: "#fff", fontWeight: 900, fontSize: 14, padding: "4px 8px", borderRadius: 6, minWidth: 32, textAlign: "center" }}>
                  {displayShortName}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: 14, color: "#fff", lineHeight: 1.2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {displayName}
                  </div>
                  <div style={{ fontSize: 10, color: "#94a3b8", fontWeight: 600 }}>Newsroom CMS</div>
                </div>
              </>
            )}
          </Link>
          <a
            href={publicHref("/")}
            target="_blank"
            rel="noopener noreferrer"
            title="View live website"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 28,
              height: 28,
              borderRadius: 6,
              background: "#1e293b",
              color: "#cbd5e1",
              flexShrink: 0,
            }}
          >
            <ExternalLink size={14} />
          </a>
        </div>

        {/* Quick Nav Filter */}
        <div style={{ padding: "10px 12px 6px" }}>
          <input
            type="search"
            value={navFilter}
            onChange={(e) => setNavFilter(e.target.value)}
            placeholder="Jump to tool..."
            style={{
              width: "100%",
              padding: "6px 10px",
              fontSize: 12,
              background: "#1e293b",
              border: "1px solid #334155",
              borderRadius: 6,
              color: "#f1f5f9",
              outline: "none",
            }}
          />
        </div>

        {/* Grouped Newsroom Navigation */}
        <nav
          ref={navRef}
          id={SIDEBAR_NAV_ID}
          className="sidebar-nav"
          style={{ flex: 1, overflowY: "auto", padding: "6px 0 14px", visibility: "visible" }}
        >
          {filteredGroups.map((group) => (
            <div key={group.label} style={{ marginBottom: 10 }}>
              <div
                style={{
                  padding: "6px 16px 4px",
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  color: "#64748b",
                  textTransform: "uppercase",
                }}
              >
                {group.label}
              </div>
              {group.items.map((item) => {
                const active = isNavItemActive(item);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={adminHref(item.href)}
                    onClick={close}
                    data-active-nav={active ? "" : undefined}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "7px 16px",
                      fontSize: 13,
                      fontWeight: active ? 700 : 500,
                      color: active ? "#ffffff" : "#cbd5e1",
                      background: active ? effectiveBrandColor : "transparent",
                      textDecoration: "none",
                      borderLeft: active ? "3px solid #ffffff" : "3px solid transparent",
                      transition: "background 120ms, color 120ms",
                    }}
                  >
                    <Icon size={16} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {item.name}
                    </span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* User Profile & Tenant-Aware Sign Out */}
        <div style={{ padding: "12px 16px", borderTop: "1px solid #1e293b", fontSize: 12, background: "#0b1220" }}>
          <Link
            href={adminHref("/admin/profile")}
            onClick={close}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginBottom: 8,
              textDecoration: "none",
              padding: "4px 6px",
              margin: "-4px -6px 6px -6px",
              borderRadius: 6,
            }}
            title="View profile"
          >
            <div
              style={{
                width: 30,
                height: 30,
                borderRadius: "50%",
                background: effectiveBrandColor,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 12,
                fontWeight: 800,
                color: "#fff",
                flexShrink: 0,
              }}
            >
              {session?.user?.name?.[0] || "A"}
            </div>
            <div style={{ minWidth: 0 }}>
              <p style={{ color: "#f8fafc", fontWeight: 600, margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {session?.user?.name || "Admin"}
              </p>
              <p style={{ color: "#94a3b8", fontSize: 10, margin: 0 }}>
                {(session?.user as any)?.role || effectiveRole}
              </p>
            </div>
          </Link>
          <button
            onClick={() => signOut({ callbackUrl: adminHref("/admin/login") })}
            style={{
              width: "100%",
              padding: "6px 0",
              background: "#1e293b",
              color: "#cbd5e1",
              border: "1px solid #334155",
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Sign Out
          </button>
        </div>
      </aside>
    </>
  );
}
