"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Bell,
  Building2,
  ChevronRight,
  Cloud,
  CreditCard,
  Database,
  Download,
  ExternalLink,
  Eye,
  Globe,
  HardDrive,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  Package,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  Trash2,
  User,
  X,
  Zap,
} from "lucide-react";
import { SuperAdminOverview } from "./superadmin-overview";
import { PublisherDetailDrawer } from "./publisher-detail-drawer";
import { SuperAdminSyndicateView } from "./superadmin-syndicate-view";
import {
  HealthAndSecurityView,
  LeadsCrmView,
  PackagesView,
  SubscriptionsAndBillingView,
} from "./superadmin-ops-views";
import type {
  AuditLogItem,
  HealthSnapshot,
  InvoiceRecord,
  LeadRecord,
  PlatformMetrics,
  SaaSAdsConfig,
  SaaSRevenueMetrics,
  SuperAdminSection,
  TenantRecord,
} from "./types";

const NAV_GROUPS: {
  label: string;
  items: { id: SuperAdminSection; label: string; icon: React.ComponentType<{ className?: string }> }[];
}[] = [
  {
    label: "Overview",
    items: [
      { id: "overview", label: "Dashboard", icon: LayoutDashboard },
      { id: "audit", label: "Platform Activity", icon: Activity },
    ],
  },
  {
    label: "Publisher Management",
    items: [
      { id: "publishers", label: "All Publishers", icon: Building2 },
      { id: "syndicate", label: "Syndicate News", icon: Zap },
    ],
  },
  {
    label: "Subscriptions & Revenue",
    items: [
      { id: "packages", label: "Packages & Modules", icon: Package },
      { id: "subscriptions", label: "Subscriptions", icon: SlidersHorizontal },
      { id: "billing", label: "Billing & Invoices", icon: CreditCard },
    ],
  },
  {
    label: "Marketing & Sales",
    items: [
      { id: "leads", label: "Leads & Enquiries", icon: Target },
    ],
  },
  {
    label: "Monetization",
    items: [
      { id: "ads", label: "Network Ads & AdSense", icon: Megaphone },
    ],
  },
  {
    label: "Infrastructure",
    items: [
      { id: "domains", label: "Custom Domains", icon: Globe },
      { id: "storage", label: "Cloudflare & Storage", icon: HardDrive },
      { id: "onesignal", label: "OneSignal Push", icon: Bell },
      { id: "integrations", label: "Integrations & BYOK", icon: KeyRound },
      { id: "health", label: "Platform Health", icon: Database },
    ],
  },
  {
    label: "Security & System",
    items: [
      { id: "security", label: "Security Center", icon: ShieldCheck },
      { id: "settings", label: "Platform Settings", icon: Settings },
      { id: "profile", label: "Admin Profile", icon: User },
    ],
  },
];

const SECTION_LABELS: Record<SuperAdminSection, string> = {
  overview: "Overview",
  publishers: "All Publishers",
  syndicate: "Syndicate News",
  packages: "Packages & Modules",
  subscriptions: "Subscriptions",
  billing: "Billing & Invoices",
  leads: "Leads & Enquiries",
  ads: "Network Ads & AdSense",
  domains: "Custom Domains",
  storage: "Cloudflare & Storage",
  onesignal: "OneSignal Push",
  integrations: "Integrations & BYOK",
  health: "Platform Health",
  security: "Security Center",
  audit: "Platform Activity & Audit Logs",
  settings: "Platform Settings",
  profile: "Admin Profile & Password",
};

export function SuperAdminConsole({
  initialTenants,
  initialLeads = [],
  platformMetrics,
}: {
  initialTenants: TenantRecord[];
  initialLeads?: LeadRecord[];
  platformMetrics: PlatformMetrics;
}) {
  const [tenants, setTenants] = useState<TenantRecord[]>(initialTenants);
  const [leads, setLeads] = useState<LeadRecord[]>(initialLeads);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [adsConfig, setAdsConfig] = useState<SaaSAdsConfig | null>(null);
  const [adsMetrics, setAdsMetrics] = useState<SaaSRevenueMetrics | null>(null);
  const [health, setHealth] = useState<HealthSnapshot | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [platformAdmins, setPlatformAdmins] = useState<{ id: string; name: string; email: string; active: boolean }[]>([]);

  const [section, setSection] = useState<SuperAdminSection>("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState("");
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);

  // Publisher table filters & drawer
  const [tenantSearch, setTenantSearch] = useState("");
  const [tenantStatusFilter, setTenantStatusFilter] = useState("ALL");
  const [tenantPlanFilter, setTenantPlanFilter] = useState("ALL");
  const [detailTenantId, setDetailTenantId] = useState<string | null>(null);

  // Add Publisher Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    name: "",
    slug: "",
    customDomain: "",
    ownerName: "",
    ownerEmail: "",
    ownerPhone: "",
    planId: "pro",
  });
  const [addSaving, setAddSaving] = useState(false);
  const [addErr, setAddErr] = useState<string | null>(null);
  const [addResult, setAddResult] = useState<{ email: string; tempPassword: string; loginCode: string; slug: string } | null>(null);

  // Edit Publisher Modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<TenantRecord | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    ownerName: "",
    ownerEmail: "",
    ownerPhone: "",
    customDomain: "",
    validUntil: "",
  });
  const [editSaving, setEditSaving] = useState(false);

  // Plan & Module Modal
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [planTarget, setPlanTarget] = useState<TenantRecord | null>(null);
  const [planDraftId, setPlanDraftId] = useState("pro");
  const [planDraftFeatures, setPlanDraftFeatures] = useState<Record<string, boolean>>({});
  const [planSaving, setPlanSaving] = useState(false);

  // Client Password Modal
  const [passModalOpen, setPassModalOpen] = useState(false);
  const [passTarget, setPassTarget] = useState<TenantRecord | null>(null);
  const [passInput, setPassInput] = useState("");
  const [passForceChange, setPassForceChange] = useState(true);
  const [passSaving, setPassSaving] = useState(false);
  const [passResult, setPassResult] = useState<{ email: string; password: string; loginCode: string } | null>(null);

  // Vault Modal
  const [vaultModalOpen, setVaultModalOpen] = useState(false);
  const [vaultTarget, setVaultTarget] = useState<TenantRecord | null>(null);
  const [vaultForm, setVaultForm] = useState({
    r2AccountId: "",
    r2AccessKeyId: "",
    r2SecretAccessKey: "",
    r2BucketName: "",
    r2PublicUrl: "",
    onesignalAppId: "",
    onesignalApiKey: "",
    aiProvider: "gemini",
    aiApiKey: "",
    googleAdsenseId: "",
    googleAnalyticsId: "",
    razorpayKeyId: "",
    razorpayKeySecret: "",
  });
  const [vaultSaving, setVaultSaving] = useState(false);

  // Pay Link Modal
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<TenantRecord | null>(null);
  const [payAmount, setPayAmount] = useState(1499);
  const [payLoading, setPayLoading] = useState(false);
  const [payUrl, setPayUrl] = useState<string | null>(null);
  const [payErr, setPayErr] = useState<string | null>(null);

  // Cloudflare Domain form
  const [cfDomain, setCfDomain] = useState("");
  const [cfTenantId, setCfTenantId] = useState(initialTenants[0]?.id || "");
  const [cfMsg, setCfMsg] = useState<string | null>(null);
  const [cfBusy, setCfBusy] = useState(false);

  // OneSignal Push form
  const [pushTargetMode, setPushTargetMode] = useState<"TENANT" | "GLOBAL">("TENANT");
  const [pushTenantId, setPushTenantId] = useState(initialTenants[0]?.id || "");
  const [pushTitle, setPushTitle] = useState("");
  const [pushMessage, setPushMessage] = useState("");
  const [pushUrl, setPushUrl] = useState("https://newslinks.in");
  const [pushConfirmGlobal, setPushConfirmGlobal] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatus, setPushStatus] = useState<string | null>(null);

  // Network Ads form
  const [toastMsg, setToastMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const pushToast = (text: string, type: "success" | "error" = "success") => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg((prev) => (prev?.text === text ? null : prev)), 4000);
  };
  const [newAd, setNewAd] = useState({
    name: "",
    position: "LEADERBOARD",
    imageUrl: "",
    linkUrl: "",
    htmlContent: "",
    cpmRate: 25,
    cpcRate: 2,
    revenueSharePct: 60,
    marketplaceEnabled: true,
  });
  const [adSaving, setAdSaving] = useState(false);

  // Admin Profile & Password
  const [saProfile, setSaProfile] = useState({ name: "", email: "", phone: "" });
  const [saProfileMsg, setSaProfileMsg] = useState<string | null>(null);
  const [saPassForm, setSaPassForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [saPassMsg, setSaPassMsg] = useState<string | null>(null);

  const loadHealthAndAudit = () => {
    fetch("/api/superadmin/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success) {
          setHealth(d.health);
          setAuditLogs(d.auditLogs || []);
          setPlatformAdmins(d.platformAdmins || []);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    fetch("/api/superadmin/billing/invoices")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success) setInvoices(d.invoices || []);
      })
      .catch(() => {});

    fetch("/api/saas/ads")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success) {
          setAdsConfig(d.config);
          setAdsMetrics(d.metrics);
        }
      })
      .catch(() => {});

    fetch("/api/superadmin/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && d.profile) {
          setSaProfile({
            name: d.profile.name || "",
            email: d.profile.email || "",
            phone: d.profile.phone || "",
          });
        }
      })
      .catch(() => {});

    loadHealthAndAudit();
  }, []);

  // Global search results across Publishers, Invoices, Leads, Domains
  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return null;
    return {
      publishers: tenants
        .filter(
          (t) =>
            t.name.toLowerCase().includes(q) ||
            t.slug.toLowerCase().includes(q) ||
            (t.customDomain || "").toLowerCase().includes(q) ||
            (t.ownerEmail || "").toLowerCase().includes(q),
        )
        .slice(0, 5),
      invoices: invoices
        .filter(
          (i) =>
            i.invoiceNumber.toLowerCase().includes(q) ||
            i.tenantName.toLowerCase().includes(q) ||
            (i.razorpayPaymentId || "").toLowerCase().includes(q),
        )
        .slice(0, 4),
      leads: leads
        .filter(
          (l) =>
            l.name.toLowerCase().includes(q) ||
            l.organization.toLowerCase().includes(q) ||
            l.email.toLowerCase().includes(q),
        )
        .slice(0, 4),
    };
  }, [globalQuery, tenants, invoices, leads]);

  const filteredTenants = useMemo(() => {
    const q = tenantSearch.trim().toLowerCase();
    return tenants.filter((t) => {
      const matchQ =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        (t.ownerEmail || "").toLowerCase().includes(q) ||
        (t.customDomain || "").toLowerCase().includes(q);
      const matchS = tenantStatusFilter === "ALL" || t.status === tenantStatusFilter;
      const matchP = tenantPlanFilter === "ALL" || t.planId === tenantPlanFilter;
      return matchQ && matchS && matchP;
    });
  }, [tenants, tenantSearch, tenantStatusFilter, tenantPlanFilter]);

  const handleToggleStatus = async (id: string) => {
    const res = await fetch("/api/superadmin/tenants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle-status", id }),
    });
    const d = await res.json();
    if (d.success && d.tenant) {
      setTenants((prev) => prev.map((t) => (t.id === id ? { ...t, status: d.tenant.status } : t)));
      loadHealthAndAudit();
    }
  };

  const handleExportCsv = () => {
    const header = ["Name", "Slug", "CustomDomain", "OwnerEmail", "Plan", "AmountINR", "Status", "ValidUntil"];
    const rows = filteredTenants.map((t) => [
      `"${(t.name || "").replace(/"/g, '""')}"`,
      t.slug,
      t.customDomain || "",
      t.ownerEmail || "",
      t.planName,
      String(t.amount),
      t.status,
      t.validUntil ? t.validUntil.slice(0, 10) : "",
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `newslinks-publishers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLogout = async () => {
    await fetch("/api/superadmin/auth", { method: "DELETE" });
    window.location.href = "/superadmin/login";
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#0F172A] text-slate-300 select-none">
      {/* Brand */}
      <div className="h-14 px-4 border-b border-slate-800/80 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="w-7 h-7 rounded-lg bg-rose-600 text-white font-black text-xs flex items-center justify-center shrink-0">
            NL
          </div>
          {!sidebarCollapsed && (
            <div className="truncate">
              <div className="text-sm font-bold text-white leading-tight">NewsLinks</div>
              <div className="text-[10px] text-slate-400 font-medium">Super Admin Console</div>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setSidebarCollapsed((c) => !c)}
          className="hidden lg:inline-flex p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
          title="Toggle Sidebar"
        >
          <Menu className="w-4 h-4" />
        </button>
      </div>

      {/* Nav Groups */}
      <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!sidebarCollapsed && (
              <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {group.label}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id);
                      setMobileNavOpen(false);
                    }}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                      active
                        ? "bg-slate-800 text-white font-semibold"
                        : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/50"
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? "text-rose-400" : "text-slate-400"}`} />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="p-3 border-t border-slate-800/80 shrink-0">
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-rose-300 hover:bg-slate-800/60 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!sidebarCollapsed && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex font-sans">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 border-r border-slate-800 transition-all duration-200 ${
          sidebarCollapsed ? "w-16" : "w-64"
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent()}</div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{renderSidebarContent()}</div>
          <div className="flex-1 bg-slate-950/50" onClick={() => setMobileNavOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-slate-200 text-slate-600"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500">
              <span className="font-medium text-slate-700">NewsLinks</span>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="font-semibold text-slate-900">{SECTION_LABELS[section]}</span>
            </div>
          </div>

          {/* Global Search */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              placeholder="Search publishers, domains, invoices, leads..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:bg-white focus:border-slate-400 focus:outline-none"
            />
            {searchResults && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl p-2 z-50 max-h-80 overflow-y-auto space-y-2">
                <div className="flex items-center justify-between px-2 py-1 text-[10px] font-bold uppercase text-slate-400">
                  <span>Search Results</span>
                  <button type="button" onClick={() => setGlobalQuery("")} className="text-slate-500 hover:text-slate-800">
                    Clear
                  </button>
                </div>
                {searchResults.publishers.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setDetailTenantId(t.id);
                      setGlobalQuery("");
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-50 text-left flex items-center justify-between text-xs"
                  >
                    <span className="font-semibold text-slate-900">{t.name}</span>
                    <span className="font-mono text-slate-500">/{t.slug}</span>
                  </button>
                ))}
                {searchResults.invoices.map((inv) => (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => {
                      setSection("billing");
                      setGlobalQuery("");
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-50 text-left flex items-center justify-between text-xs"
                  >
                    <span className="font-mono text-slate-800">{inv.invoiceNumber}</span>
                    <span className="text-slate-500">₹{inv.amount} · {inv.tenantName}</span>
                  </button>
                ))}
                {searchResults.leads.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      setSection("leads");
                      setGlobalQuery("");
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-50 text-left flex items-center justify-between text-xs"
                  >
                    <span className="font-semibold text-slate-800">{l.organization}</span>
                    <span className="text-indigo-600">{l.status}</span>
                  </button>
                ))}
                {searchResults.publishers.length === 0 &&
                  searchResults.invoices.length === 0 &&
                  searchResults.leads.length === 0 && (
                    <div className="px-2.5 py-3 text-xs text-slate-400 text-center">No matching records.</div>
                  )}
              </div>
            )}
          </div>

          {/* Quick Actions & Profile */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setQuickActionsOpen((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Quick Actions</span>
              </button>
              {quickActionsOpen && (
                <div className="absolute right-0 mt-1.5 w-52 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickActionsOpen(false);
                      setAddResult(null);
                      setAddErr(null);
                      setAddModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 font-medium text-slate-800"
                  >
                    + Add New Publisher
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickActionsOpen(false);
                      setSection("leads");
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 font-medium text-slate-800"
                  >
                    Review Sales Leads ({leads.filter((l) => l.status === "NEW").length} New)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickActionsOpen(false);
                      setSection("onesignal");
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 font-medium text-slate-800"
                  >
                    Send Push Broadcast
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickActionsOpen(false);
                      setSection("health");
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 font-medium text-slate-800"
                  >
                    Run Platform Health Check
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSection("profile")}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5"
            >
              <User className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden md:inline">{saProfile.name || "Super Admin"}</span>
            </button>
          </div>
        </header>

        {/* Workspace Canvas */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {section === "overview" && (
            <SuperAdminOverview
              tenants={tenants}
              invoices={invoices}
              leads={leads}
              metrics={platformMetrics}
              auditLogs={auditLogs}
              onNavigate={setSection}
              onOpenPublisher={(id) => setDetailTenantId(id)}
            />
          )}

          {section === "syndicate" && <SuperAdminSyndicateView onToast={pushToast} />}
          {toastMsg && (
            <div
              className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg shadow-lg text-xs font-semibold border ${
                toastMsg.type === "error"
                  ? "bg-rose-600 text-white border-rose-700"
                  : "bg-slate-900 text-white border-slate-800"
              }`}
            >
              {toastMsg.text}
            </div>
          )}

          {section === "publishers" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">Publishers Fleet ({filteredTenants.length})</h1>
                  <p className="text-xs text-slate-500">Manage tenant portals, plans, modules, BYOK keys, and passwords.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddResult(null);
                      setAddErr(null);
                      setAddModalOpen(true);
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Publisher
                  </button>
                </div>
              </div>

              {/* Filter Bar */}
              <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center gap-3 shadow-xs">
                <input
                  type="text"
                  value={tenantSearch}
                  onChange={(e) => setTenantSearch(e.target.value)}
                  placeholder="Filter by name, slug, email, domain..."
                  className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                />
                <select
                  value={tenantStatusFilter}
                  onChange={(e) => setTenantStatusFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="TRIAL">Trial</option>
                  <option value="SUSPENDED">Suspended</option>
                </select>
                <select
                  value={tenantPlanFilter}
                  onChange={(e) => setTenantPlanFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  <option value="ALL">All Packages</option>
                  <option value="basic">Basic Portal</option>
                  <option value="pro">Pro Publisher</option>
                  <option value="bundle">Mobile Bundle</option>
                </select>
              </div>

              {/* Fleet Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="py-3 px-4">Publisher</th>
                        <th className="py-3 px-4">URLs &amp; Domain</th>
                        <th className="py-3 px-4">Package</th>
                        <th className="py-3 px-4">Articles</th>
                        <th className="py-3 px-4">Expiry</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredTenants.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => setDetailTenantId(t.id)}
                              className="font-bold text-slate-900 hover:text-indigo-600 text-left"
                            >
                              {t.name}
                            </button>
                            <div className="text-slate-500">{t.ownerEmail || "—"}</div>
                          </td>
                          <td className="py-3 px-4">
                            <a href={`/${t.slug}`} target="_blank" rel="noreferrer" className="font-mono text-indigo-600 hover:underline">
                              /{t.slug}
                            </a>
                            {t.customDomain && <div className="text-slate-500">{t.customDomain}</div>}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-800">{t.planName}</div>
                            <div className="text-slate-500">₹{t.amount}/mo</div>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-700">{t.articleCount ?? 0}</td>
                          <td className="py-3 px-4 text-slate-600">
                            {t.validUntil ? new Date(t.validUntil).toLocaleDateString("en-IN") : "—"}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                t.status === "ACTIVE"
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : "bg-rose-50 text-rose-700 border border-rose-200"
                              }`}
                            >
                              {t.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await fetch(`/api/superadmin/tenants/${encodeURIComponent(t.id)}/sso`, {
                                  method: "POST",
                                });
                                const d = await res.json();
                                if (d.success && d.url) {
                                  window.open(d.url, "_blank", "noopener,noreferrer");
                                } else {
                                  pushToast(d.error || "1-Click Login failed", "error");
                                }
                              }}
                              className="px-2 py-1 rounded bg-indigo-600 text-white hover:bg-indigo-700 inline-flex items-center gap-1 font-semibold"
                              title="1-Click Login as Tenant Admin"
                            >
                              <KeyRound className="w-3 h-3" /> Login
                            </button>
                            <button
                              type="button"
                              onClick={() => setDetailTenantId(t.id)}
                              className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1"
                              title="Inspect Publisher Workspace"
                            >
                              <Eye className="w-3 h-3" /> Detail
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditTarget(t);
                                setEditForm({
                                  name: t.name || "",
                                  ownerName: t.ownerName || "",
                                  ownerEmail: t.ownerEmail || "",
                                  ownerPhone: t.ownerPhone || "",
                                  customDomain: t.customDomain || "",
                                  validUntil: t.validUntil ? t.validUntil.slice(0, 10) : "",
                                });
                                setEditModalOpen(true);
                              }}
                              className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-100"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPassTarget(t);
                                setPassInput("");
                                setPassForceChange(true);
                                setPassResult(null);
                                setPassModalOpen(true);
                              }}
                              className="px-2 py-1 rounded border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                            >
                              Password
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPlanTarget(t);
                                setPlanDraftId(t.planId || "pro");
                                setPlanDraftFeatures({
                                  enableWebPortal: t.features?.enableWebPortal ?? true,
                                  enableBreakingNews: t.features?.enableBreakingNews ?? true,
                                  enableLiveTv: t.features?.enableLiveTv ?? true,
                                  enablePolls: t.features?.enablePolls ?? true,
                                  enableByokStorage: t.features?.enableByokStorage ?? true,
                                  enableEpaper: t.features?.enableEpaper ?? true,
                                  enableYouTubeSync: t.features?.enableYouTubeSync ?? true,
                                  enableMandiRates: t.features?.enableMandiRates ?? true,
                                  enablePreciousMetals: t.features?.enablePreciousMetals ?? true,
                                  enableStringers: t.features?.enableStringers ?? true,
                                  enableCustomDomain: t.features?.enableCustomDomain ?? true,
                                  enableMobileApi: t.features?.enableMobileApi ?? false,
                                });
                                setPlanModalOpen(true);
                              }}
                              className="px-2 py-1 rounded border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                            >
                              Plan
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setVaultTarget(t);
                                setVaultForm({
                                  r2AccountId: t.r2AccountId || "",
                                  r2AccessKeyId: t.r2AccessKeyId || "",
                                  r2SecretAccessKey: t.r2SecretAccessKey || "",
                                  r2BucketName: t.r2BucketName || "",
                                  r2PublicUrl: t.r2PublicUrl || "",
                                  onesignalAppId: t.onesignalAppId || "",
                                  onesignalApiKey: t.onesignalApiKey || "",
                                  aiProvider: t.aiProvider || "gemini",
                                  aiApiKey: t.aiApiKey || "",
                                  googleAdsenseId: t.googleAdsenseId || "",
                                  googleAnalyticsId: t.googleAnalyticsId || "",
                                  razorpayKeyId: t.razorpayKeyId || "",
                                  razorpayKeySecret: t.razorpayKeySecret || "",
                                });
                                setVaultModalOpen(true);
                              }}
                              className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-100"
                            >
                              BYOK
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(t.id)}
                              className={`px-2 py-1 rounded font-semibold ${
                                t.status === "ACTIVE"
                                  ? "bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
                                  : "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                              }`}
                            >
                              {t.status === "ACTIVE" ? "Suspend" : "Activate"}
                            </button>
                          </td>
                        </tr>
                      ))}
                      {filteredTenants.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-slate-400">
                            No publishers match your filter criteria.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {section === "packages" && <PackagesView tenants={tenants} />}

          {(section === "subscriptions" || section === "billing") && (
            <SubscriptionsAndBillingView
              mode={section}
              tenants={tenants}
              invoices={invoices}
              onOpenPayLink={(t) => {
                setPayTarget(t);
                setPayAmount(t.amount || 1499);
                setPayUrl(null);
                setPayErr(null);
                setPayModalOpen(true);
              }}
              onOpenPlan={(t) => {
                setPlanTarget(t);
                setPlanDraftId(t.planId || "pro");
                setPlanModalOpen(true);
              }}
            />
          )}

          {section === "leads" && (
            <LeadsCrmView
              leads={leads}
              onLeadsChange={setLeads}
              onLeadConverted={(newTenant) => {
                setTenants((prev) => [newTenant, ...prev]);
                loadHealthAndAudit();
              }}
            />
          )}

          {section === "ads" && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-bold text-slate-900">Network Ads &amp; AdSense</h1>
                <p className="text-xs text-slate-500">
                  Fallback hierarchy: Tenant House Ad → Tenant AdSense → Platform Network Ad.
                </p>
              </div>
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Active Network Ads</div>
                  <div className="text-2xl font-bold text-slate-900 mt-1">{adsMetrics?.activeAdsCount ?? 0}</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Total Impressions / Clicks</div>
                  <div className="text-2xl font-bold text-slate-900 mt-1">
                    {adsMetrics?.totalImpressions ?? 0} / {adsMetrics?.totalClicks ?? 0}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Estimated Ad Revenue</div>
                  <div className="text-2xl font-bold text-emerald-600 mt-1">
                    ₹{(adsMetrics?.estimatedRevenue ?? 0).toLocaleString("en-IN")}
                  </div>
                </div>
              </div>

              <div className="grid lg:grid-cols-12 gap-5">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setAdSaving(true);
                    try {
                      const res = await fetch("/api/saas/ads", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "add_ad", ad: newAd }),
                      });
                      const d = await res.json();
                      if (d.success) {
                        setAdsConfig(d.config);
                        setAdsMetrics(d.metrics);
                        setNewAd({
                          name: "",
                          position: "LEADERBOARD",
                          imageUrl: "",
                          linkUrl: "",
                          htmlContent: "",
                          cpmRate: 25,
                          cpcRate: 2,
                          revenueSharePct: 60,
                          marketplaceEnabled: true,
                        });
                        pushToast("Network & Marketplace ad created", "success");
                      } else {
                        pushToast(d.error || "Failed to add ad", "error");
                      }
                    } finally {
                      setAdSaving(false);
                    }
                  }}
                  className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                >
                  <h2 className="text-sm font-bold text-slate-900">Create Network / Marketplace Ad</h2>
                  <input
                    type="text"
                    required
                    value={newAd.name}
                    onChange={(e) => setNewAd({ ...newAd, name: e.target.value })}
                    placeholder="Campaign Name"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                  <select
                    value={newAd.position}
                    onChange={(e) => setNewAd({ ...newAd, position: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="LEADERBOARD">LEADERBOARD (728×90)</option>
                    <option value="HEADER_LEADERBOARD">HEADER_LEADERBOARD</option>
                    <option value="BANNER_MID">BANNER_MID</option>
                    <option value="SIDEBAR_SQUARE">SIDEBAR_SQUARE (300×250)</option>
                    <option value="SIDEBAR_TALL">SIDEBAR_TALL (300×600)</option>
                    <option value="IN_FEED">IN_FEED</option>
                    <option value="IN_ARTICLE">IN_ARTICLE</option>
                    <option value="MOBILE_ANCHOR">MOBILE_ANCHOR (320×50)</option>
                  </select>
                  <div className="space-y-1.5">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newAd.imageUrl}
                        onChange={(e) => setNewAd({ ...newAd, imageUrl: e.target.value })}
                        placeholder="Banner Image URL (Cloudflare R2)"
                        className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-xs"
                      />
                      <label className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer shrink-0">
                        Upload
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const fd = new FormData();
                            fd.append("file", file);
                            fd.append("role", "ad");
                            try {
                              const r = await fetch("/api/upload", { method: "POST", body: fd });
                              const d = await r.json();
                              if (r.ok && d.url) {
                                setNewAd((prev) => ({ ...prev, imageUrl: d.url }));
                                pushToast("Banner uploaded to R2", "success");
                              } else {
                                pushToast(d.error || "Upload failed", "error");
                              }
                            } catch {
                              pushToast("Upload failed", "error");
                            } finally {
                              e.target.value = "";
                            }
                          }}
                        />
                      </label>
                    </div>
                    {newAd.imageUrl && (
                      <img
                        src={newAd.imageUrl}
                        alt="Ad preview"
                        className="w-full max-h-24 object-contain rounded-lg border border-slate-200 bg-slate-50"
                      />
                    )}
                  </div>
                  <input
                    type="text"
                    value={newAd.linkUrl}
                    onChange={(e) => setNewAd({ ...newAd, linkUrl: e.target.value })}
                    placeholder="Target Click URL"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                  <textarea
                    rows={2}
                    value={newAd.htmlContent}
                    onChange={(e) => setNewAd({ ...newAd, htmlContent: e.target.value })}
                    placeholder="Optional Custom HTML / Responsive Ad Snippet"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">CPM (₹)</label>
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        value={newAd.cpmRate}
                        onChange={(e) => setNewAd({ ...newAd, cpmRate: Number(e.target.value) })}
                        className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">CPC (₹)</label>
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        value={newAd.cpcRate}
                        onChange={(e) => setNewAd({ ...newAd, cpcRate: Number(e.target.value) })}
                        className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Tenant %</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={newAd.revenueSharePct}
                        onChange={(e) => setNewAd({ ...newAd, revenueSharePct: Number(e.target.value) })}
                        className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newAd.marketplaceEnabled}
                      onChange={(e) => setNewAd({ ...newAd, marketplaceEnabled: e.target.checked })}
                      className="rounded border-slate-300"
                    />
                    Publish to Tenant Central Ads Marketplace
                  </label>
                  <button
                    type="submit"
                    disabled={adSaving}
                    className="w-full py-2 bg-slate-900 text-white rounded-lg text-xs font-bold"
                  >
                    {adSaving ? "Saving..." : "Add Network Ad"}
                  </button>
                </form>

                <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="py-3 px-4">Campaign</th>
                        <th className="py-3 px-4">Slot</th>
                        <th className="py-3 px-4">Impr / Clicks</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(adsConfig?.ads || []).map((ad) => (
                        <tr key={ad.id}>
                          <td className="py-3 px-4 font-semibold text-slate-900">{ad.name}</td>
                          <td className="py-3 px-4 font-mono text-slate-600">{ad.position}</td>
                          <td className="py-3 px-4 font-mono">{ad.impressions} / {ad.clicks}</td>
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await fetch("/api/saas/ads", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ action: "toggle_active", adId: ad.id, active: !ad.active }),
                                });
                                const d = await res.json().catch(() => null);
                                if (d?.success && d.config) {
                                  setAdsConfig(d.config);
                                  pushToast(ad.active ? "Campaign paused" : "Campaign activated", "success");
                                } else {
                                  pushToast(d?.error || "Failed to update campaign status", "error");
                                }
                              }}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition-colors ${ad.active ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100" : "bg-slate-100 text-slate-500 hover:bg-slate-200"}`}
                              title={ad.active ? "Click to pause" : "Click to activate"}
                            >
                              {ad.active ? "Active" : "Paused"}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={async () => {
                                if (!confirm(`Delete "${ad.name}" from Central Marketplace?`)) return;
                                const res = await fetch("/api/saas/ads", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ action: "delete_ad", adId: ad.id }),
                                });
                                const d = await res.json().catch(() => null);
                                if (d?.success && d.config) {
                                  setAdsConfig(d.config);
                                  pushToast(`Deleted "${ad.name}" from Central Marketplace`, "success");
                                } else {
                                  pushToast(d?.error || "Failed to delete campaign", "error");
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-semibold"
                              title="Delete from Central Marketplace"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                      {(adsConfig?.ads || []).length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-slate-400">
                            No Central Marketplace campaigns created yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {section === "domains" && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-bold text-slate-900">Custom Domains &amp; Cloudflare SSL</h1>
                <p className="text-xs text-slate-500">Provision custom hostnames and verify DNS/SSL status per tenant.</p>
              </div>
              <div className="grid lg:grid-cols-12 gap-5">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setCfBusy(true);
                    setCfMsg(null);
                    try {
                      const res = await fetch("/api/superadmin/cloudflare", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ domain: cfDomain, tenantId: cfTenantId }),
                      });
                      const d = await res.json();
                      setCfMsg(d.message || d.error || "Updated");
                    } finally {
                      setCfBusy(false);
                    }
                  }}
                  className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                >
                  <h2 className="text-sm font-bold text-slate-900">Provision Custom Hostname</h2>
                  {cfMsg && <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">{cfMsg}</div>}
                  <select
                    value={cfTenantId}
                    onChange={(e) => setCfTenantId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    {tenants.map((t) => (
                      <option key={t.id} value={t.id}>{t.name} (/{t.slug})</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={cfDomain}
                    onChange={(e) => setCfDomain(e.target.value)}
                    placeholder="news.publisher.in"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono"
                  />
                  <button
                    type="submit"
                    disabled={cfBusy}
                    className="w-full py-2 bg-slate-900 text-white rounded-lg text-xs font-bold"
                  >
                    {cfBusy ? "Provisioning..." : "Register Hostname"}
                  </button>
                </form>

                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <h2 className="text-sm font-bold text-slate-900">Mapped Publisher Domains</h2>
                  <div className="divide-y divide-slate-100">
                    {tenants.filter((t) => t.customDomain).map((t) => (
                      <div key={t.id} className="py-3 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-bold text-slate-900 font-mono">{t.customDomain}</div>
                          <div className="text-slate-500">{t.name} (/{t.slug})</div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            t.customDomainVerified
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {t.customDomainVerified ? "Verified SSL" : "Pending DNS"}
                        </span>
                      </div>
                    ))}
                    {tenants.filter((t) => t.customDomain).length === 0 && (
                      <div className="py-8 text-center text-xs text-slate-400">No custom domains registered.</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {(section === "storage" || section === "integrations") && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  {section === "storage" ? "Cloudflare R2 & Media Storage" : "Integrations & BYOK Vault"}
                </h1>
                <p className="text-xs text-slate-500">
                  All BYOK secrets are encrypted at rest (AES-256-GCM) and masked in API responses.
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                    <tr>
                      <th className="py-3 px-4">Publisher</th>
                      <th className="py-3 px-4">Cloudflare R2 Bucket</th>
                      <th className="py-3 px-4">OneSignal App</th>
                      <th className="py-3 px-4">AI Provider</th>
                      <th className="py-3 px-4">Razorpay BYOK</th>
                      <th className="py-3 px-4 text-right">Configure</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tenants.map((t) => (
                      <tr key={t.id}>
                        <td className="py-3 px-4 font-semibold text-slate-900">{t.name}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">{t.r2BucketName || "Platform Shared"}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">{t.onesignalAppId ? "Dedicated" : "Default"}</td>
                        <td className="py-3 px-4">{t.aiApiKey ? `${t.aiProvider || "gemini"} (BYOK)` : "Platform Default"}</td>
                        <td className="py-3 px-4">{t.razorpayKeyId ? "Connected" : "Platform Default"}</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setVaultTarget(t);
                              setVaultForm({
                                r2AccountId: t.r2AccountId || "",
                                r2AccessKeyId: t.r2AccessKeyId || "",
                                r2SecretAccessKey: t.r2SecretAccessKey || "",
                                r2BucketName: t.r2BucketName || "",
                                r2PublicUrl: t.r2PublicUrl || "",
                                onesignalAppId: t.onesignalAppId || "",
                                onesignalApiKey: t.onesignalApiKey || "",
                                aiProvider: t.aiProvider || "gemini",
                                aiApiKey: t.aiApiKey || "",
                                googleAdsenseId: t.googleAdsenseId || "",
                                googleAnalyticsId: t.googleAnalyticsId || "",
                                razorpayKeyId: t.razorpayKeyId || "",
                                razorpayKeySecret: t.razorpayKeySecret || "",
                              });
                              setVaultModalOpen(true);
                            }}
                            className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 font-medium"
                          >
                            Manage Keys
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === "onesignal" && (
            <div className="max-w-2xl space-y-4">
              <div>
                <h1 className="text-xl font-bold text-slate-900">OneSignal Push Notifications</h1>
                <p className="text-xs text-slate-500">Send targeted tenant push alerts or confirmed platform-wide broadcasts.</p>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (pushTargetMode === "GLOBAL" && !pushConfirmGlobal) {
                    setPushStatus("Error: Please confirm platform-wide broadcast before sending.");
                    return;
                  }
                  setPushBusy(true);
                  setPushStatus(null);
                  try {
                    const targetTenant = tenants.find((t) => t.id === pushTenantId);
                    const res = await fetch("/api/superadmin/onesignal", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        appId: pushTargetMode === "TENANT" ? targetTenant?.onesignalAppId : undefined,
                        title: pushTitle,
                        message: pushMessage,
                        url: pushUrl,
                      }),
                    });
                    const d = await res.json();
                    setPushStatus(d.success ? "Push notification dispatched." : `Error: ${d.error}`);
                  } finally {
                    setPushBusy(false);
                  }
                }}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-xs"
              >
                {pushStatus && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">{pushStatus}</div>
                )}
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Audience Scope</label>
                    <select
                      value={pushTargetMode}
                      onChange={(e) => setPushTargetMode(e.target.value as any)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                    >
                      <option value="TENANT">Specific Tenant App</option>
                      <option value="GLOBAL">Platform-Wide Global Broadcast</option>
                    </select>
                  </div>
                  {pushTargetMode === "TENANT" && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Target Publisher</label>
                      <select
                        value={pushTenantId}
                        onChange={(e) => setPushTenantId(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                      >
                        {tenants.map((t) => (
                          <option key={t.id} value={t.id}>{t.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
                <input
                  type="text"
                  required
                  value={pushTitle}
                  onChange={(e) => setPushTitle(e.target.value)}
                  placeholder="Notification Title"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                />
                <textarea
                  rows={3}
                  required
                  value={pushMessage}
                  onChange={(e) => setPushMessage(e.target.value)}
                  placeholder="Notification message body..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                />
                <input
                  type="text"
                  value={pushUrl}
                  onChange={(e) => setPushUrl(e.target.value)}
                  placeholder="Destination URL"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono"
                />
                {pushTargetMode === "GLOBAL" && (
                  <label className="flex items-center gap-2 text-xs text-rose-700 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pushConfirmGlobal}
                      onChange={(e) => setPushConfirmGlobal(e.target.checked)}
                    />
                    I confirm sending this notification to the global platform audience.
                  </label>
                )}
                <button
                  type="submit"
                  disabled={pushBusy}
                  className="px-5 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold"
                >
                  {pushBusy ? "Sending..." : "Send Push Notification"}
                </button>
              </form>
            </div>
          )}

          {(section === "health" || section === "security" || section === "audit") && (
            <HealthAndSecurityView
              mode={section}
              health={health}
              auditLogs={auditLogs}
              platformAdmins={platformAdmins}
              onRefresh={loadHealthAndAudit}
            />
          )}

          {(section === "settings" || section === "profile") && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  {section === "profile" ? "Admin Profile & Password" : "Platform Settings & Environment"}
                </h1>
                <p className="text-xs text-slate-500">
                  Manage Super Admin credentials and inspect non-secret runtime defaults.
                </p>
              </div>
              <div className="grid md:grid-cols-2 gap-5">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSaProfileMsg(null);
                    const res = await fetch("/api/superadmin/profile", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(saProfile),
                    });
                    const d = await res.json();
                    setSaProfileMsg(d.success ? "Profile saved." : `Error: ${d.error}`);
                  }}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-xs"
                >
                  <h2 className="text-sm font-bold text-slate-900">Administrator Profile</h2>
                  {saProfileMsg && <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">{saProfileMsg}</div>}
                  <input
                    type="text"
                    required
                    value={saProfile.name}
                    onChange={(e) => setSaProfile({ ...saProfile, name: e.target.value })}
                    placeholder="Full Name"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                  <input
                    type="email"
                    required
                    value={saProfile.email}
                    onChange={(e) => setSaProfile({ ...saProfile, email: e.target.value })}
                    placeholder="Admin Email"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                  <input
                    type="text"
                    value={saProfile.phone}
                    onChange={(e) => setSaProfile({ ...saProfile, phone: e.target.value })}
                    placeholder="Phone"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                  <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold">
                    Save Profile
                  </button>
                </form>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSaPassMsg(null);
                    if (saPassForm.newPassword !== saPassForm.confirmPassword) {
                      setSaPassMsg("Error: Passwords do not match.");
                      return;
                    }
                    const res = await fetch("/api/superadmin/profile", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        currentPassword: saPassForm.currentPassword,
                        newPassword: saPassForm.newPassword,
                      }),
                    });
                    const d = await res.json();
                    if (d.success) {
                      setSaPassForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
                    }
                    setSaPassMsg(d.success ? "Password updated." : `Error: ${d.error}`);
                  }}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-xs"
                >
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-slate-500" /> Rotate Master Password
                  </h2>
                  {saPassMsg && <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">{saPassMsg}</div>}
                  <input
                    type="password"
                    required
                    value={saPassForm.currentPassword}
                    onChange={(e) => setSaPassForm({ ...saPassForm, currentPassword: e.target.value })}
                    placeholder="Current Password"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={saPassForm.newPassword}
                    onChange={(e) => setSaPassForm({ ...saPassForm, newPassword: e.target.value })}
                    placeholder="New Password (min 8 chars)"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={saPassForm.confirmPassword}
                    onChange={(e) => setSaPassForm({ ...saPassForm, confirmPassword: e.target.value })}
                    placeholder="Confirm New Password"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                  <button type="submit" className="px-4 py-2 bg-rose-600 text-white rounded-lg text-xs font-bold">
                    Update Password
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* PUBLISHER DETAIL DRAWER */}
      <PublisherDetailDrawer tenantId={detailTenantId} onClose={() => setDetailTenantId(null)} />

      {/* ADD PUBLISHER MODAL */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Add New Publisher</h3>
              <button type="button" onClick={() => setAddModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            {addResult ? (
              <div className="space-y-4">
                <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-mono space-y-1">
                  <div className="font-sans font-bold text-emerald-800 text-sm mb-1">Publisher Created!</div>
                  <div>Portal: /{addResult.slug}</div>
                  <div>Email: {addResult.email}</div>
                  <div>Temp Password: {addResult.tempPassword}</div>
                  <div>Login Code: {addResult.loginCode}</div>
                </div>
                <button type="button" onClick={() => setAddModalOpen(false)} className="w-full py-2 bg-slate-900 text-white rounded-lg text-xs font-bold">
                  Done
                </button>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setAddSaving(true);
                  setAddErr(null);
                  try {
                    const res = await fetch("/api/superadmin/tenants", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(addForm),
                    });
                    const d = await res.json();
                    if (!res.ok || !d.success) throw new Error(d.error || "Failed to create publisher");
                    if (d.tenant) {
                      setTenants((prev) => [
                        {
                          ...d.tenant,
                          planName: addForm.planId === "bundle" ? "Mobile Bundle" : addForm.planId === "basic" ? "Basic Portal" : "Pro Publisher",
                          amount: addForm.planId === "bundle" ? 2999 : addForm.planId === "basic" ? 499 : 1499,
                          articleCount: 4,
                        },
                        ...prev,
                      ]);
                    }
                    setAddResult({ ...(d.credentials || {}), slug: d.tenant?.slug || addForm.slug });
                    loadHealthAndAudit();
                  } catch (err: any) {
                    setAddErr(err?.message || "Failed");
                  } finally {
                    setAddSaving(false);
                  }
                }}
                className="space-y-3"
              >
                {addErr && <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{addErr}</div>}
                <div className="grid grid-cols-2 gap-3">
                  <input type="text" required placeholder="Publication Name" value={addForm.name} onChange={(e) => setAddForm({ ...addForm, name: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg text-xs" />
                  <input type="text" required placeholder="URL Slug (e.g. mynews)" value={addForm.slug} onChange={(e) => setAddForm({ ...addForm, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} className="px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono" />
                  <input type="text" placeholder="Owner Name" value={addForm.ownerName} onChange={(e) => setAddForm({ ...addForm, ownerName: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg text-xs" />
                  <input type="email" required placeholder="Owner Email" value={addForm.ownerEmail} onChange={(e) => setAddForm({ ...addForm, ownerEmail: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg text-xs" />
                  <input type="text" placeholder="Phone" value={addForm.ownerPhone} onChange={(e) => setAddForm({ ...addForm, ownerPhone: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg text-xs" />
                  <select value={addForm.planId} onChange={(e) => setAddForm({ ...addForm, planId: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white">
                    <option value="basic">Basic Portal (₹499/mo)</option>
                    <option value="pro">Pro Publisher (₹1,499/mo)</option>
                    <option value="bundle">Mobile Bundle (₹2,999/mo)</option>
                  </select>
                </div>
                <input type="text" placeholder="Custom Domain (optional)" value={addForm.customDomain} onChange={(e) => setAddForm({ ...addForm, customDomain: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono" />
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setAddModalOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-semibold">Cancel</button>
                  <button type="submit" disabled={addSaving} className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold">{addSaving ? "Creating..." : "Create Publisher"}</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* EDIT PUBLISHER MODAL */}
      {editModalOpen && editTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 mb-3">Edit Publisher — {editTarget.name}</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setEditSaving(true);
                try {
                  const res = await fetch("/api/superadmin/tenants", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "update-tenant", id: editTarget.id, ...editForm }),
                  });
                  const d = await res.json();
                  if (d.success) {
                    setTenants((prev) =>
                      prev.map((item) =>
                        item.id === editTarget.id
                          ? { ...item, ...editForm, validUntil: editForm.validUntil ? new Date(editForm.validUntil).toISOString() : null }
                          : item,
                      ),
                    );
                    setEditModalOpen(false);
                  }
                } finally {
                  setEditSaving(false);
                }
              }}
              className="space-y-3"
            >
              <input type="text" required value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} placeholder="Name" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs" />
              <input type="text" value={editForm.ownerName} onChange={(e) => setEditForm({ ...editForm, ownerName: e.target.value })} placeholder="Owner Name" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs" />
              <input type="email" value={editForm.ownerEmail} onChange={(e) => setEditForm({ ...editForm, ownerEmail: e.target.value })} placeholder="Owner Email" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs" />
              <input type="text" value={editForm.ownerPhone} onChange={(e) => setEditForm({ ...editForm, ownerPhone: e.target.value })} placeholder="Phone" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs" />
              <input type="text" value={editForm.customDomain} onChange={(e) => setEditForm({ ...editForm, customDomain: e.target.value })} placeholder="Custom Domain" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono" />
              <input type="date" value={editForm.validUntil} onChange={(e) => setEditForm({ ...editForm, validUntil: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditModalOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg text-xs">Cancel</button>
                <button type="submit" disabled={editSaving} className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold">{editSaving ? "Saving..." : "Save"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESET CLIENT PASSWORD MODAL */}
      {passModalOpen && passTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 mb-1">Change Client Password — {passTarget.name}</h3>
            <p className="text-xs text-slate-500 mb-4">Portal: /{passTarget.slug}/admin/login</p>
            {passResult ? (
              <div className="space-y-4">
                <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-mono space-y-1">
                  <div>Email: {passResult.email}</div>
                  <div>New Password: {passResult.password}</div>
                  {passResult.loginCode && <div>Code: {passResult.loginCode}</div>}
                </div>
                <button type="button" onClick={() => setPassModalOpen(false)} className="w-full py-2 bg-slate-900 text-white rounded-lg text-xs font-bold">Done</button>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setPassSaving(true);
                  try {
                    const res = await fetch("/api/superadmin/tenants", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        action: "reset-client-password",
                        id: passTarget.id,
                        newPassword: passInput.trim() || undefined,
                        forceChange: passForceChange,
                      }),
                    });
                    const d = await res.json();
                    if (d.success) {
                      setPassResult(d.credentials);
                      loadHealthAndAudit();
                    }
                  } finally {
                    setPassSaving(false);
                  }
                }}
                className="space-y-3"
              >
                <input
                  type="text"
                  value={passInput}
                  onChange={(e) => setPassInput(e.target.value)}
                  placeholder="New password (min 8 chars) or leave blank to auto-generate"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono"
                />
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input type="checkbox" checked={passForceChange} onChange={(e) => setPassForceChange(e.target.checked)} />
                  Require password change on next login
                </label>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setPassModalOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg text-xs">Cancel</button>
                  <button type="submit" disabled={passSaving} className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold">
                    {passSaving ? "Updating..." : "Set Password"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* PLAN & MODULES MODAL */}
      {planModalOpen && planTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 mb-3">Plan &amp; Module Overrides — {planTarget.name}</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPlanSaving(true);
                try {
                  const res = await fetch("/api/superadmin/tenants", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action: "update-plan",
                      id: planTarget.id,
                      planId: planDraftId,
                      features: planDraftFeatures,
                    }),
                  });
                  const d = await res.json();
                  if (d.success) {
                    setTenants((prev) =>
                      prev.map((item) =>
                        item.id === planTarget.id
                          ? {
                              ...item,
                              planId: planDraftId,
                              planName: planDraftId === "bundle" ? "Mobile Bundle" : planDraftId === "basic" ? "Basic Portal" : "Pro Publisher",
                              amount: planDraftId === "bundle" ? 2999 : planDraftId === "basic" ? 499 : 1499,
                              features: planDraftFeatures,
                            }
                          : item,
                      ),
                    );
                    setPlanModalOpen(false);
                  }
                } finally {
                  setPlanSaving(false);
                }
              }}
              className="space-y-4"
            >
              <select
                value={planDraftId}
                onChange={(e) => {
                  const next = e.target.value;
                  setPlanDraftId(next);
                  const isPro = next === "pro" || next === "bundle";
                  setPlanDraftFeatures({
                    enableWebPortal: true,
                    enableBreakingNews: true,
                    enableLiveTv: true,
                    enablePolls: true,
                    enableByokStorage: true,
                    enableEpaper: isPro,
                    enableYouTubeSync: isPro,
                    enableMandiRates: isPro,
                    enablePreciousMetals: isPro,
                    enableStringers: isPro,
                    enableCustomDomain: isPro,
                    enableMobileApi: next === "bundle",
                  });
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
              >
                <option value="basic">Basic Portal (₹499/mo)</option>
                <option value="pro">Pro Publisher + ePaper (₹1,499/mo)</option>
                <option value="bundle">Mobile Bundle Suite (₹2,999/mo)</option>
              </select>

              <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto">
                {Object.entries(planDraftFeatures).map(([k, v]) => (
                  <label key={k} className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(v)}
                      onChange={(e) => setPlanDraftFeatures((prev) => ({ ...prev, [k]: e.target.checked }))}
                    />
                    <span>{k.replace(/^enable/, "")}</span>
                  </label>
                ))}
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setPlanModalOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg text-xs">Cancel</button>
                <button type="submit" disabled={planSaving} className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold">{planSaving ? "Saving..." : "Save Plan"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BYOK VAULT MODAL */}
      {vaultModalOpen && vaultTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900 mb-3">BYOK Vault — {vaultTarget.name}</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setVaultSaving(true);
                try {
                  const res = await fetch("/api/superadmin/tenants", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "update-vault", id: vaultTarget.id, ...vaultForm }),
                  });
                  const d = await res.json();
                  if (d.success) setVaultModalOpen(false);
                } finally {
                  setVaultSaving(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div className="font-bold text-slate-700">Cloudflare R2</div>
              <div className="grid grid-cols-2 gap-2">
                <input type="text" placeholder="R2 Account ID" value={vaultForm.r2AccountId} onChange={(e) => setVaultForm({ ...vaultForm, r2AccountId: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg font-mono" />
                <input type="text" placeholder="R2 Bucket" value={vaultForm.r2BucketName} onChange={(e) => setVaultForm({ ...vaultForm, r2BucketName: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg font-mono" />
                <input type="text" placeholder="R2 Access Key" value={vaultForm.r2AccessKeyId} onChange={(e) => setVaultForm({ ...vaultForm, r2AccessKeyId: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg font-mono" />
                <input type="password" placeholder="R2 Secret Key" value={vaultForm.r2SecretAccessKey} onChange={(e) => setVaultForm({ ...vaultForm, r2SecretAccessKey: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg font-mono" />
              </div>
              <input type="text" placeholder="R2 Public URL" value={vaultForm.r2PublicUrl} onChange={(e) => setVaultForm({ ...vaultForm, r2PublicUrl: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono" />
              <div className="font-bold text-slate-700 pt-2">OneSignal, AI &amp; Razorpay</div>
              <div className="grid grid-cols-2 gap-2">
                <input type="text" placeholder="OneSignal App ID" value={vaultForm.onesignalAppId} onChange={(e) => setVaultForm({ ...vaultForm, onesignalAppId: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg font-mono" />
                <input type="password" placeholder="OneSignal REST Key" value={vaultForm.onesignalApiKey} onChange={(e) => setVaultForm({ ...vaultForm, onesignalApiKey: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg font-mono" />
                <input type="password" placeholder="Gemini API Key" value={vaultForm.aiApiKey} onChange={(e) => setVaultForm({ ...vaultForm, aiApiKey: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg font-mono" />
                <input type="text" placeholder="Razorpay Key ID" value={vaultForm.razorpayKeyId} onChange={(e) => setVaultForm({ ...vaultForm, razorpayKeyId: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg font-mono" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setVaultModalOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">Cancel</button>
                <button type="submit" disabled={vaultSaving} className="px-4 py-2 bg-slate-900 text-white rounded-lg font-bold">{vaultSaving ? "Saving..." : "Save Encrypted Keys"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RAZORPAY PAYMENT LINK MODAL */}
      {payModalOpen && payTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 mb-1">Generate Payment Link — {payTarget.name}</h3>
            <p className="text-xs text-slate-500 mb-4">{payTarget.ownerEmail}</p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPayLoading(true);
                setPayErr(null);
                try {
                  const res = await fetch("/api/superadmin/billing/create-payment-link", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      tenantSlug: payTarget.slug,
                      customerName: payTarget.ownerName || payTarget.name,
                      customerEmail: payTarget.ownerEmail || `admin@${payTarget.slug}.newslinks.in`,
                      customerPhone: payTarget.ownerPhone || "+919440012345",
                      amount: payAmount,
                      planName: payTarget.planName,
                    }),
                  });
                  const d = await res.json();
                  if (!res.ok || !d.success) throw new Error(d.error || "Failed");
                  setPayUrl(d.shortUrl);
                } catch (err: any) {
                  setPayErr(err?.message || "Failed");
                } finally {
                  setPayLoading(false);
                }
              }}
              className="space-y-3"
            >
              {payErr && <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{payErr}</div>}
              {payUrl && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs">
                  <div className="font-bold text-emerald-800 mb-1">Payment Link Ready:</div>
                  <a href={payUrl} target="_blank" rel="noreferrer" className="font-mono text-indigo-600 underline break-all">{payUrl}</a>
                </div>
              )}
              <input
                type="number"
                required
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setPayModalOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg text-xs">Close</button>
                <button type="submit" disabled={payLoading} className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold">
                  {payLoading ? "Generating..." : "Create Link"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
