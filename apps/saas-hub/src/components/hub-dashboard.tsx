"use client";

import { useState } from "react";

export interface TenantItem {
  id: string;
  name: string;
  slug: string;
  domain: string;
  siteUrl: string;
  licenseKey: string;
  clientSecret: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  status: "ACTIVE" | "TRIAL" | "GRACE_PERIOD" | "PAST_DUE" | "SUSPENDED" | "TERMINATED";
  lockScope: "ADMIN_ONLY" | "FULL_SITE";
  suspensionReason?: string | null;
  planId: string;
  planName: string;
  amount: number;
  currency: string;
  validUntil: string;
  gracePeriodEnd?: string | null;
  razorpayPaymentLink?: string | null;
  lastHeartbeatAt?: string | null;
  articleCount: number;
  userCount: number;
  installedVersion?: string | null;
  _count?: { invoices: number };
}

export function HubDashboard({ initialTenants }: { initialTenants: TenantItem[] }) {
  const [tenants, setTenants] = useState<TenantItem[]>(initialTenants);
  const [filter, setFilter] = useState<"ALL" | "ACTIVE" | "GRACE_PERIOD" | "SUSPENDED">("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [envModalTenant, setEnvModalTenant] = useState<TenantItem | null>(null);
  const [copied, setCopied] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // New Client Form State
  const [formData, setFormData] = useState({
    name: "",
    domain: "",
    siteUrl: "",
    ownerName: "",
    ownerEmail: "",
    ownerPhone: "",
    planId: "website_basic",
    amount: "49900",
  });
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Computed Metrics
  const totalTenants = tenants.length;
  const activeTenants = tenants.filter((t) => t.status === "ACTIVE").length;
  const suspendedTenants = tenants.filter((t) => t.status === "SUSPENDED" || t.status === "PAST_DUE").length;
  const mrrTotal = tenants
    .filter((t) => t.status === "ACTIVE")
    .reduce((acc, t) => acc + (t.amount || 49900), 0);

  const filteredTenants = tenants.filter((t) => {
    if (filter === "ALL") return true;
    if (filter === "ACTIVE") return t.status === "ACTIVE";
    if (filter === "GRACE_PERIOD") return t.status === "GRACE_PERIOD" || t.status === "PAST_DUE";
    if (filter === "SUSPENDED") return t.status === "SUSPENDED";
    return true;
  });

  // Toggle Remote Suspension (Freeze / Unfreeze)
  const handleToggleStatus = async (tenant: TenantItem) => {
    const nextStatus = tenant.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    setActionLoading(`toggle-${tenant.id}`);
    try {
      const res = await fetch(`/api/tenants/${tenant.id}/toggle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (data?.success) {
        setTenants((prev) =>
          prev.map((t) => (t.id === tenant.id ? { ...t, status: nextStatus } : t))
        );
      } else {
        alert(`Failed to update status: ${data?.error}`);
      }
    } catch {
      alert("Failed to communicate with Central Hub API.");
    } finally {
      setActionLoading(null);
    }
  };

  // Launch Master SSO 1-Click Login
  const handleLaunchSso = async (tenant: TenantItem) => {
    setActionLoading(`sso-${tenant.id}`);
    try {
      const res = await fetch(`/api/tenants/${tenant.id}/sso`);
      const data = await res.json();
      if (data?.success && data?.ssoUrl) {
        window.open(data.ssoUrl, "_blank", "noopener,noreferrer");
      } else {
        alert(`Master SSO failed: ${data?.error}`);
      }
    } catch {
      alert("Error generating Master SSO session.");
    } finally {
      setActionLoading(null);
    }
  };

  // Create New Tenant
  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateLoading(true);
    setCreateError(null);

    const planNameMap: Record<string, string> = {
      website_basic: "Website Basic (₹499/mo)",
      website_pro: "Website Pro + ePaper (₹599/mo)",
      web_app_bundle: "Web + Mobile App Bundle (₹999/mo)",
    };

    try {
      const res = await fetch("/api/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          planName: planNameMap[formData.planId] || "Website Plan",
          features: {
            enableEpaper: formData.planId !== "website_basic",
            enableMobileApi: formData.planId === "web_app_bundle",
            enableYouTubeSync: true,
            enableLiveTv: true,
          },
        }),
      });
      const data = await res.json();
      if (data?.success && data?.tenant) {
        setTenants((prev) => [data.tenant, ...prev]);
        setModalOpen(false);
        setEnvModalTenant(data.tenant);
        setFormData({
          name: "",
          domain: "",
          siteUrl: "",
          ownerName: "",
          ownerEmail: "",
          ownerPhone: "",
          planId: "website_basic",
          amount: "49900",
        });
      } else {
        setCreateError(data?.error || "Failed to provision tenant.");
      }
    } catch (err: any) {
      setCreateError(err?.message || "Internal server error.");
    } finally {
      setCreateLoading(false);
    }
  };

  const copyEnvSnippet = (t: TenantItem) => {
    const snippet = [
      `# --- Lumio SaaS Central Management ---`,
      `SAAS_HUB_URL="${window.location.origin}"`,
      `SAAS_LICENSE_KEY="${t.licenseKey}"`,
      `SAAS_CLIENT_SECRET="${t.clientSecret}"`,
    ].join("\n");

    navigator.clipboard.writeText(snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const calculateDaysRemaining = (validUntil: string) => {
    const diff = new Date(validUntil).getTime() - Date.now();
    const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
    if (days < 0) return `${Math.abs(days)}d overdue`;
    if (days === 0) return "Expires today";
    return `${days}d left`;
  };

  return (
    <div style={{ minHeight: "100vh", background: "#090d16", padding: "32px 40px", maxWidth: 1440, margin: "0 auto" }}>
      {/* Top Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 32, flexWrap: "wrap", gap: 16 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 6 }}>
            <div style={{ background: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)", color: "#fff", fontWeight: 900, fontSize: 15, padding: "5px 10px", borderRadius: 8, letterSpacing: "0.05em" }}>
              LUMIO HUB
            </div>
            <span style={{ fontSize: 13, background: "rgba(16, 185, 129, 0.15)", color: "#34d399", border: "1px solid rgba(16, 185, 129, 0.3)", padding: "3px 10px", borderRadius: 9999, fontWeight: 700 }}>
              Fleet Connected &bull; Active
            </span>
          </div>
          <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0, color: "#f8fafc", letterSpacing: "-0.02em" }}>
            Master Super Admin Control Plane
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: 14, color: "#94a3b8" }}>
            Centrally manage subscriptions, remote kill-switches, and 1-click CMS access for all client newspaper sites.
          </p>
        </div>

        <button
          onClick={() => setModalOpen(true)}
          style={{ display: "flex", alignItems: "center", gap: 8, background: "#4f46e5", color: "#fff", border: "none", padding: "12px 20px", borderRadius: 10, fontWeight: 700, fontSize: 14, cursor: "pointer", boxShadow: "0 4px 14px rgba(79, 70, 229, 0.35)", transition: "all 0.15s" }}
        >
          <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
          </svg>
          Register New Newspaper Client
        </button>
      </div>

      {/* Metrics Row */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 18, marginBottom: 32 }}>
        <div style={{ background: "#111827", border: "1px solid #1f2937", borderRadius: 14, padding: "20px 22px" }}>
          <span style={{ fontSize: 13, color: "#9ca3af", fontWeight: 600 }}>Total Newspaper Fleet</span>
          <div style={{ fontSize: 32, fontWeight: 800, color: "#f9fafb", marginTop: 8 }}>{totalTenants}</div>
          <span style={{ fontSize: 12, color: "#6b7280" }}>Registered client portals</span>
        </div>

        <div style={{ background: "#111827", border: "1px solid #1f2937", borderRadius: 14, padding: "20px 22px" }}>
          <span style={{ fontSize: 13, color: "#9ca3af", fontWeight: 600 }}>Active Subscriptions</span>
          <div style={{ fontSize: 32, fontWeight: 800, color: "#10b981", marginTop: 8 }}>{activeTenants}</div>
          <span style={{ fontSize: 12, color: "#6b7280" }}>Full CMS & website active</span>
        </div>

        <div style={{ background: "#111827", border: "1px solid #1f2937", borderRadius: 14, padding: "20px 22px" }}>
          <span style={{ fontSize: 13, color: "#9ca3af", fontWeight: 600 }}>Suspended / Overdue</span>
          <div style={{ fontSize: 32, fontWeight: 800, color: "#ef4444", marginTop: 8 }}>{suspendedTenants}</div>
          <span style={{ fontSize: 12, color: "#6b7280" }}>Locked from writing news</span>
        </div>

        <div style={{ background: "#111827", border: "1px solid #1f2937", borderRadius: 14, padding: "20px 22px" }}>
          <span style={{ fontSize: 13, color: "#9ca3af", fontWeight: 600 }}>Monthly Recurring Revenue</span>
          <div style={{ fontSize: 32, fontWeight: 800, color: "#38bdf8", marginTop: 8 }}>
            ₹{Math.round(mrrTotal / 100).toLocaleString("en-IN")}
          </div>
          <span style={{ fontSize: 12, color: "#6b7280" }}>Predictable subscription ARR: ₹{Math.round((mrrTotal * 12) / 100).toLocaleString("en-IN")}</span>
        </div>
      </div>

      {/* Filter Tabs */}
      <div style={{ display: "flex", gap: 10, marginBottom: 20, borderBottom: "1px solid #1f2937", paddingBottom: 14 }}>
        {[
          { key: "ALL", label: `All Tenants (${totalTenants})` },
          { key: "ACTIVE", label: `Active (${activeTenants})` },
          { key: "GRACE_PERIOD", label: `Past Due / Grace (${tenants.filter(t => t.status === "GRACE_PERIOD" || t.status === "PAST_DUE").length})` },
          { key: "SUSPENDED", label: `Suspended (${tenants.filter(t => t.status === "SUSPENDED").length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key as any)}
            style={{
              background: filter === tab.key ? "#1f2937" : "transparent",
              color: filter === tab.key ? "#fff" : "#94a3b8",
              border: "none",
              padding: "7px 14px",
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Fleet Table */}
      <div style={{ background: "#111827", border: "1px solid #1f2937", borderRadius: 14, overflow: "hidden" }}>
        {filteredTenants.length === 0 ? (
          <div style={{ padding: "60px 20px", textAlign: "center", color: "#6b7280" }}>
            <p style={{ fontSize: 16, fontWeight: 600, color: "#9ca3af", margin: 0 }}>No clients found in this view</p>
            <p style={{ fontSize: 13, margin: "6px 0 20px" }}>Click &quot;Register New Newspaper Client&quot; to provision your first newspaper client.</p>
            <button
              onClick={() => setModalOpen(true)}
              style={{ background: "#4f46e5", color: "#fff", border: "none", padding: "8px 16px", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer" }}
            >
              + Register First Client
            </button>
          </div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: 13 }}>
            <thead>
              <tr style={{ background: "#0b0f19", borderBottom: "1px solid #1f2937", color: "#9ca3af", textTransform: "uppercase", fontSize: 11, letterSpacing: "0.05em" }}>
                <th style={{ padding: "14px 20px" }}>Publication & Owner</th>
                <th style={{ padding: "14px 16px" }}>Domain & Deployment</th>
                <th style={{ padding: "14px 16px" }}>Plan & Price</th>
                <th style={{ padding: "14px 16px" }}>Status</th>
                <th style={{ padding: "14px 16px" }}>Cycle Expiry</th>
                <th style={{ padding: "14px 16px" }}>Telemetry</th>
                <th style={{ padding: "14px 20px", textAlign: "right" }}>Remote Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredTenants.map((t) => {
                const isSuspended = t.status === "SUSPENDED";
                const isGrace = t.status === "GRACE_PERIOD" || t.status === "PAST_DUE";
                const daysRemainingText = calculateDaysRemaining(t.validUntil);

                return (
                  <tr key={t.id} style={{ borderBottom: "1px solid #1f2937", background: isSuspended ? "rgba(239, 68, 68, 0.03)" : "transparent" }}>
                    {/* Publication & Owner */}
                    <td style={{ padding: "16px 20px" }}>
                      <div style={{ fontWeight: 700, color: "#fff", fontSize: 14 }}>{t.name}</div>
                      <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 2 }}>{t.ownerName} &bull; {t.ownerEmail}</div>
                      {t.ownerPhone && (
                        <div style={{ fontSize: 11, color: "#6b7280" }}>{t.ownerPhone}</div>
                      )}
                    </td>

                    {/* Domain & Deployment */}
                    <td style={{ padding: "16px 16px" }}>
                      <a
                        href={t.siteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: "#38bdf8", textDecoration: "none", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 4 }}
                      >
                        {t.domain}
                        <svg width="12" height="12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                        </svg>
                      </a>
                      <div style={{ fontSize: 11, color: "#6b7280", marginTop: 2 }}>
                        Lock Scope: <strong style={{ color: t.lockScope === "FULL_SITE" ? "#f87171" : "#94a3b8" }}>{t.lockScope}</strong>
                      </div>
                    </td>

                    {/* Plan & Price */}
                    <td style={{ padding: "16px 16px" }}>
                      <div style={{ fontWeight: 700, color: "#f1f5f9" }}>₹{Math.round(t.amount / 100)} / mo</div>
                      <div style={{ fontSize: 11, color: "#9ca3af" }}>{t.planName}</div>
                    </td>

                    {/* Status Badge */}
                    <td style={{ padding: "16px 16px" }}>
                      <span
                        style={{
                          display: "inline-block",
                          padding: "3px 10px",
                          borderRadius: 9999,
                          fontSize: 11,
                          fontWeight: 700,
                          textTransform: "uppercase",
                          background: isSuspended
                            ? "rgba(239, 68, 68, 0.15)"
                            : isGrace
                            ? "rgba(245, 158, 11, 0.15)"
                            : "rgba(16, 185, 129, 0.15)",
                          color: isSuspended ? "#f87171" : isGrace ? "#fbbf24" : "#34d399",
                          border: `1px solid ${isSuspended ? "rgba(239, 68, 68, 0.3)" : isGrace ? "rgba(245, 158, 11, 0.3)" : "rgba(16, 185, 129, 0.3)"}`,
                        }}
                      >
                        {t.status}
                      </span>
                    </td>

                    {/* Cycle Expiry */}
                    <td style={{ padding: "16px 16px" }}>
                      <div style={{ fontWeight: 600, color: "#f1f5f9" }}>{daysRemainingText}</div>
                      <div style={{ fontSize: 11, color: "#6b7280" }}>
                        {new Date(t.validUntil).toLocaleDateString()}
                      </div>
                    </td>

                    {/* Telemetry */}
                    <td style={{ padding: "16px 16px" }}>
                      <div style={{ fontSize: 12, color: "#cbd5e1" }}>
                        <strong>{t.articleCount}</strong> articles &bull; <strong>{t.userCount}</strong> staff
                      </div>
                      <div style={{ fontSize: 11, color: "#6b7280", marginTop: 2 }}>
                        {t.lastHeartbeatAt ? `Ping: ${new Date(t.lastHeartbeatAt).toLocaleTimeString()}` : "No heartbeat yet"}
                      </div>
                    </td>

                    {/* Remote Actions */}
                    <td style={{ padding: "16px 20px", textAlign: "right" }}>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                        {/* 1-Click Master SSO Entry */}
                        <button
                          onClick={() => handleLaunchSso(t)}
                          disabled={actionLoading === `sso-${t.id}`}
                          title="Log in to client CMS as Super Admin without password"
                          style={{ background: "#312e81", color: "#a5b4fc", border: "1px solid #4338ca", padding: "6px 10px", borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}
                        >
                          <svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
                          </svg>
                          CMS Login
                        </button>

                        {/* Remote Freeze / Unfreeze Switch */}
                        <button
                          onClick={() => handleToggleStatus(t)}
                          disabled={actionLoading === `toggle-${t.id}`}
                          title={isSuspended ? "Unfreeze client site and restore CMS access" : "Immediately freeze CMS administrative access"}
                          style={{
                            background: isSuspended ? "rgba(16, 185, 129, 0.15)" : "rgba(239, 68, 68, 0.15)",
                            color: isSuspended ? "#34d399" : "#f87171",
                            border: `1px solid ${isSuspended ? "rgba(16, 185, 129, 0.3)" : "rgba(239, 68, 68, 0.3)"}`,
                            padding: "6px 10px",
                            borderRadius: 6,
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          {actionLoading === `toggle-${t.id}` ? "..." : isSuspended ? "🟢 Unfreeze" : "🔒 Freeze"}
                        </button>

                        {/* View .env keys */}
                        <button
                          onClick={() => setEnvModalTenant(t)}
                          title="View deployment environment variables"
                          style={{ background: "#1f2937", color: "#9ca3af", border: "1px solid #374151", padding: "6px 8px", borderRadius: 6, fontSize: 12, cursor: "pointer" }}
                        >
                          Keys
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal: Register New Client */}
      {modalOpen && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0, 0, 0, 0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, padding: 20 }}>
          <div style={{ background: "#111827", border: "1px solid #1f2937", borderRadius: 16, maxWidth: 560, width: "100%", padding: "28px 24px", color: "#fff" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, borderBottom: "1px solid #1f2937", paddingBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Register New Newspaper Client</h2>
              <button onClick={() => setModalOpen(false)} style={{ background: "transparent", border: "none", color: "#9ca3af", fontSize: 20, cursor: "pointer" }}>&times;</button>
            </div>

            <form onSubmit={handleCreateTenant}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#9ca3af", marginBottom: 6 }}>Publication Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Andhra Chronicle"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    style={{ width: "100%", background: "#090d16", border: "1px solid #374151", color: "#fff", padding: "10px 12px", borderRadius: 8, fontSize: 13 }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#9ca3af", marginBottom: 6 }}>Domain / Hostname</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. acps.smsinfotek.in"
                    value={formData.domain}
                    onChange={(e) => setFormData({ ...formData, domain: e.target.value, siteUrl: `https://${e.target.value.trim()}` })}
                    style={{ width: "100%", background: "#090d16", border: "1px solid #374151", color: "#fff", padding: "10px 12px", borderRadius: 8, fontSize: 13 }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#9ca3af", marginBottom: 6 }}>Live Website Full URL</label>
                <input
                  type="url"
                  required
                  placeholder="https://acps.smsinfotek.in"
                  value={formData.siteUrl}
                  onChange={(e) => setFormData({ ...formData, siteUrl: e.target.value })}
                  style={{ width: "100%", background: "#090d16", border: "1px solid #374151", color: "#fff", padding: "10px 12px", borderRadius: 8, fontSize: 13 }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#9ca3af", marginBottom: 6 }}>Owner Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Ravi Kumar"
                    value={formData.ownerName}
                    onChange={(e) => setFormData({ ...formData, ownerName: e.target.value })}
                    style={{ width: "100%", background: "#090d16", border: "1px solid #374151", color: "#fff", padding: "10px 12px", borderRadius: 8, fontSize: 13 }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#9ca3af", marginBottom: 6 }}>Owner Email</label>
                  <input
                    type="email"
                    required
                    placeholder="editor@andhrachronicle.in"
                    value={formData.ownerEmail}
                    onChange={(e) => setFormData({ ...formData, ownerEmail: e.target.value })}
                    style={{ width: "100%", background: "#090d16", border: "1px solid #374151", color: "#fff", padding: "10px 12px", borderRadius: 8, fontSize: 13 }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 18 }}>
                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#9ca3af", marginBottom: 6 }}>Owner WhatsApp / Phone</label>
                  <input
                    type="text"
                    placeholder="+919876543210"
                    value={formData.ownerPhone}
                    onChange={(e) => setFormData({ ...formData, ownerPhone: e.target.value })}
                    style={{ width: "100%", background: "#090d16", border: "1px solid #374151", color: "#fff", padding: "10px 12px", borderRadius: 8, fontSize: 13 }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#9ca3af", marginBottom: 6 }}>Monthly Subscription Tier</label>
                  <select
                    value={formData.planId}
                    onChange={(e) => {
                      const id = e.target.value;
                      const amt = id === "website_basic" ? "49900" : id === "website_pro" ? "59900" : "99900";
                      setFormData({ ...formData, planId: id, amount: amt });
                    }}
                    style={{ width: "100%", background: "#090d16", border: "1px solid #374151", color: "#fff", padding: "10px 12px", borderRadius: 8, fontSize: 13 }}
                  >
                    <option value="website_basic">Website Basic (₹499 / mo)</option>
                    <option value="website_pro">Website Pro + ePaper (₹599 / mo)</option>
                    <option value="web_app_bundle">Web + Mobile App Bundle (₹999 / mo)</option>
                  </select>
                </div>
              </div>

              {createError && (
                <div style={{ background: "rgba(239, 68, 68, 0.1)", border: "1px solid rgba(239, 68, 68, 0.3)", color: "#fca5a5", padding: "8px 12px", borderRadius: 6, fontSize: 12, marginBottom: 16 }}>
                  {createError}
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  style={{ background: "#1f2937", color: "#9ca3af", border: "none", padding: "10px 18px", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer" }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createLoading}
                  style={{ background: "#4f46e5", color: "#fff", border: "none", padding: "10px 22px", borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: createLoading ? "not-allowed" : "pointer" }}
                >
                  {createLoading ? "Provisioning..." : "Provision Client"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Deployment Environment Variables */}
      {envModalTenant && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0, 0, 0, 0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, padding: 20 }}>
          <div style={{ background: "#111827", border: "1px solid #1f2937", borderRadius: 16, maxWidth: 620, width: "100%", padding: "28px 24px", color: "#fff" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, borderBottom: "1px solid #1f2937", paddingBottom: 14 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Client Deployment Variables</h2>
                <p style={{ margin: "2px 0 0", fontSize: 12, color: "#9ca3af" }}>Copy and paste these 3 variables into the client&apos;s Vercel Environment Variables.</p>
              </div>
              <button onClick={() => setEnvModalTenant(null)} style={{ background: "transparent", border: "none", color: "#9ca3af", fontSize: 20, cursor: "pointer" }}>&times;</button>
            </div>

            <pre style={{ background: "#090d16", border: "1px solid #374151", borderRadius: 8, padding: 16, fontSize: 12, color: "#34d399", overflowX: "auto", fontFamily: "monospace", lineHeight: 1.6 }}>
{`# --- Lumio SaaS Central Management ---
SAAS_HUB_URL="${typeof window !== "undefined" ? window.location.origin : "https://hub.yourdomain.com"}"
SAAS_LICENSE_KEY="${envModalTenant.licenseKey}"
SAAS_CLIENT_SECRET="${envModalTenant.clientSecret}"`}
            </pre>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 20 }}>
              <span style={{ fontSize: 12, color: "#6b7280" }}>License Key: {envModalTenant.licenseKey.slice(0, 16)}...</span>
              <button
                onClick={() => copyEnvSnippet(envModalTenant)}
                style={{ background: copied ? "#10b981" : "#4f46e5", color: "#fff", border: "none", padding: "10px 18px", borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: "pointer" }}
              >
                {copied ? "Copied to Clipboard!" : "Copy Variables"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

