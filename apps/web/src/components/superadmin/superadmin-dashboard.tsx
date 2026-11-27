"use client";

import React, { useState } from "react";

export interface TenantRecord {
  id: string;
  name: string;
  slug: string;
  customDomain?: string | null;
  customDomainStatus?: "ACTIVE" | "PENDING_DNS" | "ERROR" | "NONE";
  siteUrl: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  status: "ACTIVE" | "TRIAL" | "GRACE_PERIOD" | "SUSPENDED";
  planId: string;
  planName: string;
  amount: number;
  validUntil: string;
  onesignalAppId?: string;
  onesignalApiKey?: string;
  googleAdsenseId?: string;
  articleCount?: number;
}

export function SuperAdminDashboard({ initialTenants }: { initialTenants: TenantRecord[] }) {
  const [tenants, setTenants] = useState<TenantRecord[]>(initialTenants);
  const [activeTab, setActiveTab] = useState<"TENANTS" | "CLOUDFLARE" | "ONESIGNAL" | "SETTINGS">("TENANTS");
  const [selectedTenant, setSelectedTenant] = useState<TenantRecord | null>(null);

  // Cloudflare Manager State
  const [cfApiToken, setCfApiToken] = useState("");
  const [cfZoneId, setCfZoneId] = useState("");
  const [cfDomainInput, setCfDomainInput] = useState("");
  const [cfLoading, setCfLoading] = useState(false);
  const [cfMessage, setCfMessage] = useState<string | null>(null);

  // OneSignal Manager State
  const [osAppId, setOsAppId] = useState("");
  const [osApiKey, setOsApiKey] = useState("");
  const [osTestTitle, setOsTestTitle] = useState("🔴 Breaking News Alert");
  const [osTestMessage, setOsTestMessage] = useState("Sample breaking news alert from NewsLinks Super Admin.");
  const [osSending, setOsSending] = useState(false);
  const [osResult, setOsResult] = useState<string | null>(null);

  // Modal State for New Tenant
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newTenant, setNewTenant] = useState({
    name: "",
    slug: "",
    customDomain: "",
    ownerName: "",
    ownerEmail: "",
    ownerPhone: "",
    planId: "pro",
    amount: 1499,
  });

  // Calculate Metrics
  const totalTenants = tenants.length;
  const activeCount = tenants.filter((t) => t.status === "ACTIVE").length;
  const totalRevenue = tenants.reduce((acc, t) => acc + (t.status === "ACTIVE" ? t.amount : 0), 0);

  // Handle Toggle Status (Freeze / Unfreeze)
  const handleToggleStatus = (id: string) => {
    setTenants((prev) =>
      prev.map((t) =>
        t.id === id
          ? { ...t, status: t.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE" }
          : t
      )
    );
  };

  // Add Custom Domain via Cloudflare
  const handleAddCloudflareDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfDomainInput) return;
    setCfLoading(true);
    setCfMessage(null);

    try {
      const res = await fetch("/api/superadmin/cloudflare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          domain: cfDomainInput,
          apiToken: cfApiToken,
          zoneId: cfZoneId,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setCfMessage(`✅ Success! Custom domain ${cfDomainInput} registered with Cloudflare for SaaS. Point CNAME to cname.newslinks.in.`);
        setCfDomainInput("");
      } else {
        setCfMessage(`⚠️ ${data.error || "Failed to register custom domain in Cloudflare."}`);
      }
    } catch (err: any) {
      setCfMessage(`⚠️ Error: ${err.message}`);
    } finally {
      setCfLoading(false);
    }
  };

  // Send Test Push via OneSignal
  const handleSendOneSignalPush = async (e: React.FormEvent) => {
    e.preventDefault();
    setOsSending(true);
    setOsResult(null);

    try {
      const res = await fetch("/api/superadmin/onesignal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appId: osAppId,
          apiKey: osApiKey,
          title: osTestTitle,
          message: osTestMessage,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setOsResult(`✅ Push notification sent successfully! OneSignal Recipient count: ${data.recipients || 1}`);
      } else {
        setOsResult(`⚠️ ${data.error || "Failed to send OneSignal push."}`);
      }
    } catch (err: any) {
      setOsResult(`⚠️ Error: ${err.message}`);
    } finally {
      setOsSending(false);
    }
  };

  // Create New Tenant
  const handleCreateTenant = (e: React.FormEvent) => {
    e.preventDefault();
    const created: TenantRecord = {
      id: `tenant_${Date.now()}`,
      name: newTenant.name,
      slug: newTenant.slug.toLowerCase().trim(),
      customDomain: newTenant.customDomain || null,
      customDomainStatus: newTenant.customDomain ? "PENDING_DNS" : "NONE",
      siteUrl: `https://newslinks.in/${newTenant.slug.toLowerCase().trim()}`,
      ownerName: newTenant.ownerName,
      ownerEmail: newTenant.ownerEmail,
      ownerPhone: newTenant.ownerPhone,
      status: "ACTIVE",
      planId: newTenant.planId,
      planName: newTenant.planId === "bundle" ? "Mobile Bundle" : newTenant.planId === "pro" ? "Pro Publisher" : "Basic Portal",
      amount: newTenant.planId === "bundle" ? 2999 : newTenant.planId === "pro" ? 1499 : 499,
      validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      articleCount: 0,
    };

    setTenants([created, ...tenants]);
    setIsCreateOpen(false);
    setNewTenant({
      name: "",
      slug: "",
      customDomain: "",
      ownerName: "",
      ownerEmail: "",
      ownerPhone: "",
      planId: "pro",
      amount: 1499,
    });
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans">
      {/* Top Header */}
      <header className="bg-slate-900 border-b border-slate-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-amber-500 to-rose-600 flex items-center justify-center font-black text-xl text-white shadow-lg shadow-amber-500/20">
            👑
          </div>
          <div>
            <h1 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
              NewsLinks <span className="text-amber-400">Super Admin</span>
            </h1>
            <span className="text-xs text-slate-400">Multi-Tenant Fleet Management & Service Setup</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <a
            href="/"
            className="px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-all"
          >
            ← View Frontend Landing
          </a>
          <button
            onClick={() => setIsCreateOpen(true)}
            className="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 rounded-lg shadow-md transition-all flex items-center gap-1.5"
          >
            <span>+</span> Onboard New Publication
          </button>
        </div>
      </header>

      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Metric Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Publications</span>
            <div className="text-3xl font-black text-white mt-2">{totalTenants}</div>
            <span className="text-xs text-emerald-400 mt-1 block font-medium">● {activeCount} Active</span>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Monthly SaaS Revenue</span>
            <div className="text-3xl font-black text-amber-400 mt-2">₹{totalRevenue.toLocaleString("en-IN")}</div>
            <span className="text-xs text-slate-400 mt-1 block">Recurring subscriptions</span>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Custom Domains</span>
            <div className="text-3xl font-black text-cyan-400 mt-2">
              {tenants.filter((t) => t.customDomain).length}
            </div>
            <span className="text-xs text-cyan-300 mt-1 block font-medium">Cloudflare for SaaS SSL</span>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Cloud Platform Health</span>
            <div className="text-3xl font-black text-emerald-400 mt-2">100%</div>
            <span className="text-xs text-emerald-300 mt-1 block font-medium">Single-Container SaaS Engine</span>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 mb-6 gap-2">
          <button
            onClick={() => setActiveTab("TENANTS")}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition-all ${
              activeTab === "TENANTS"
                ? "border-amber-400 text-amber-400 bg-amber-400/5"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            📰 Publications Fleet ({tenants.length})
          </button>

          <button
            onClick={() => setActiveTab("CLOUDFLARE")}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition-all ${
              activeTab === "CLOUDFLARE"
                ? "border-cyan-400 text-cyan-400 bg-cyan-400/5"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            🌐 Cloudflare for SaaS (Custom Domains)
          </button>

          <button
            onClick={() => setActiveTab("ONESIGNAL")}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition-all ${
              activeTab === "ONESIGNAL"
                ? "border-emerald-400 text-emerald-400 bg-emerald-400/5"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            🔔 OneSignal Push Alerts Setup
          </button>

          <button
            onClick={() => setActiveTab("SETTINGS")}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition-all ${
              activeTab === "SETTINGS"
                ? "border-rose-400 text-rose-400 bg-rose-400/5"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            ⚙️ Platform Engine Config
          </button>
        </div>

        {/* TAB 1: TENANTS LIST */}
        {activeTab === "TENANTS" && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Active News Portals & Subscriptions</h2>
              <span className="text-xs text-slate-400">All tenants hosted on single unified deployment</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950/50 text-xs uppercase text-slate-400 font-bold">
                    <th className="py-3 px-4">Publication</th>
                    <th className="py-3 px-4">URL & Custom Domain</th>
                    <th className="py-3 px-4">Owner & Contact</th>
                    <th className="py-3 px-4">Plan & Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {tenants.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-4 px-4">
                        <div className="font-bold text-white">{t.name}</div>
                        <div className="text-xs text-slate-400">ID: {t.id}</div>
                      </td>
                      <td className="py-4 px-4">
                        <a
                          href={`/${t.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-mono text-rose-400 hover:underline block"
                        >
                          newslinks.in/{t.slug} ↗
                        </a>
                        {t.customDomain ? (
                          <span className="inline-flex items-center gap-1 mt-1 text-[11px] font-mono text-cyan-300 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20">
                            🌐 {t.customDomain}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-500 block mt-0.5">No custom domain</span>
                        )}
                      </td>
                      <td className="py-4 px-4">
                        <div className="text-slate-200 text-xs font-medium">{t.ownerName}</div>
                        <div className="text-slate-400 text-[11px]">{t.ownerEmail}</div>
                        <div className="text-slate-400 text-[11px]">{t.ownerPhone}</div>
                      </td>
                      <td className="py-4 px-4">
                        <span className="font-bold text-white text-xs">{t.planName}</span>
                        <div className="text-xs text-amber-400 font-bold">₹{t.amount}/mo</div>
                      </td>
                      <td className="py-4 px-4">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                            t.status === "ACTIVE"
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                              : "bg-rose-500/10 text-rose-400 border border-rose-500/30"
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td className="py-4 px-4 text-right space-x-2">
                        <a
                          href={`/${t.slug}/admin`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-lg text-xs font-semibold transition-all inline-block"
                        >
                          Admin CMS ↗
                        </a>
                        <button
                          onClick={() => handleToggleStatus(t.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                            t.status === "ACTIVE"
                              ? "bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30"
                              : "bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                          }`}
                        >
                          {t.status === "ACTIVE" ? "Freeze" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: CLOUDFLARE FOR SAAS */}
        {activeTab === "CLOUDFLARE" && (
          <div className="grid md:grid-cols-2 gap-8">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-4">
                <span className="text-2xl">🌐</span>
                <div>
                  <h2 className="text-lg font-bold text-white">Cloudflare for SaaS Custom Hostnames</h2>
                  <span className="text-xs text-slate-400">Automate SSL for client custom domains (xyznews.in)</span>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed mb-6">
                When a client wants to use their own domain <strong className="text-white">xyznews.in</strong>, register it below. Cloudflare for SaaS will automatically issue a free SSL certificate as soon as the client adds the CNAME record:
              </p>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono space-y-1 mb-6 text-slate-300">
                <div className="text-slate-400 font-sans font-bold text-[11px] uppercase mb-1">Client DNS Record to Provide:</div>
                <div><span className="text-amber-400">Type:</span> CNAME</div>
                <div><span className="text-amber-400">Name:</span> @ (or www)</div>
                <div><span className="text-amber-400">Target:</span> cname.newslinks.in</div>
                <div><span className="text-amber-400">Proxy:</span> DNS Only (or Proxied)</div>
              </div>

              <form onSubmit={handleAddCloudflareDomain} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">Custom Domain to Add *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. xyznews.in"
                    value={cfDomainInput}
                    onChange={(e) => setCfDomainInput(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:border-cyan-400 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">Cloudflare Zone ID</label>
                    <input
                      type="text"
                      placeholder="Zone ID (optional if in .env)"
                      value={cfZoneId}
                      onChange={(e) => setCfZoneId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white text-xs focus:border-cyan-400 focus:outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">API Token</label>
                    <input
                      type="password"
                      placeholder="API Token (optional if in .env)"
                      value={cfApiToken}
                      onChange={(e) => setCfApiToken(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white text-xs focus:border-cyan-400 focus:outline-none font-mono"
                    />
                  </div>
                </div>

                {cfMessage && (
                  <div className="p-3 rounded-lg bg-slate-950 border border-cyan-500/30 text-xs text-cyan-300">
                    {cfMessage}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={cfLoading}
                  className="w-full py-3 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-sm rounded-xl transition-all shadow-md"
                >
                  {cfLoading ? "Registering with Cloudflare..." : "Register Custom Hostname with Cloudflare"}
                </button>
              </form>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
              <h3 className="text-base font-bold text-white mb-2">Registered Custom Domains Status</h3>
              <p className="text-xs text-slate-400 mb-4">Domains currently mapped to the NewsLinks single-project platform.</p>

              <div className="space-y-3">
                {tenants.filter((t) => t.customDomain).map((t) => (
                  <div key={t.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-white text-sm">{t.customDomain}</div>
                      <div className="text-xs text-slate-400">Tenant: {t.name} (newslinks.in/{t.slug})</div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                      SSL Active
                    </span>
                  </div>
                ))}

                {tenants.filter((t) => t.customDomain).length === 0 && (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No custom domains registered yet. Enter a domain on the left to add one.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: ONESIGNAL PUSH NOTIFICATIONS */}
        {activeTab === "ONESIGNAL" && (
          <div className="grid md:grid-cols-2 gap-8">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-4">
                <span className="text-2xl">🔔</span>
                <div>
                  <h2 className="text-lg font-bold text-white">OneSignal Push Broadcast & Setup</h2>
                  <span className="text-xs text-slate-400">Send breaking alerts to mobile & web readers</span>
                </div>
              </div>

              <form onSubmit={handleSendOneSignalPush} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 uppercase mb-1">OneSignal App ID *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. b2f7f966-..."
                      value={osAppId}
                      onChange={(e) => setOsAppId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white text-xs font-mono focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-300 uppercase mb-1">REST API Key</label>
                    <input
                      type="password"
                      placeholder="os_v2_app_..."
                      value={osApiKey}
                      onChange={(e) => setOsApiKey(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white text-xs font-mono focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Push Title *</label>
                  <input
                    type="text"
                    required
                    value={osTestTitle}
                    onChange={(e) => setOsTestTitle(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Push Message / Body *</label>
                  <textarea
                    rows={3}
                    required
                    value={osTestMessage}
                    onChange={(e) => setOsTestMessage(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                {osResult && (
                  <div className="p-3 rounded-lg bg-slate-950 border border-emerald-500/30 text-xs text-emerald-300">
                    {osResult}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={osSending}
                  className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-sm rounded-xl transition-all shadow-md"
                >
                  {osSending ? "Broadcasting Push..." : "🚀 Send Live Push Notification"}
                </button>
              </form>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
              <h3 className="text-base font-bold text-white mb-2">Tenant Push Notification Credentials</h3>
              <p className="text-xs text-slate-400 mb-4">Each news publisher can either use their own OneSignal App ID or the global platform fallback.</p>

              <div className="space-y-3">
                {tenants.map((t) => (
                  <div key={t.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-white text-sm">{t.name}</div>
                      <div className="text-xs text-slate-400">newslinks.in/{t.slug}</div>
                    </div>
                    <span className="text-xs font-mono text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded border border-emerald-500/20">
                      {t.onesignalAppId ? "Custom App ID" : "Global Push App ID"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: SETTINGS */}
        {activeTab === "SETTINGS" && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-2xl">
            <h3 className="text-lg font-bold text-white mb-2">Platform Engine Configuration</h3>
            <p className="text-xs text-slate-400 mb-6">Manage global defaults for the single-project multi-tenant engine.</p>

            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-slate-400 block font-bold mb-1">MAIN PLATFORM DOMAIN</span>
                <span className="text-white font-mono text-sm">newslinks.in</span>
              </div>
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-slate-400 block font-bold mb-1">CLOUDFLARE FALLBACK CNAME</span>
                <span className="text-white font-mono text-sm">cname.newslinks.in</span>
              </div>
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-slate-400 block font-bold mb-1">SUPER ADMIN URL</span>
                <span className="text-amber-400 font-mono text-sm">https://newslinks.in/superadmin</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* CREATE TENANT MODAL */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl relative">
            <button
              onClick={() => setIsCreateOpen(false)}
              className="absolute top-6 right-6 text-slate-400 hover:text-white text-lg font-bold"
            >
              ✕
            </button>

            <h3 className="text-xl font-bold text-white mb-1">Onboard New Publication</h3>
            <p className="text-xs text-slate-400 mb-6">Instantly create and launch a new news portal.</p>

            <form onSubmit={handleCreateTenant} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-300 uppercase mb-1">Publication Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Kadapa News, Sunrise Daily"
                  value={newTenant.name}
                  onChange={(e) => setNewTenant({ ...newTenant, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white text-sm focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-300 uppercase mb-1">URL Slug (newslinks.in/slug) *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. kadapanews"
                  value={newTenant.slug}
                  onChange={(e) => setNewTenant({ ...newTenant, slug: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white text-sm font-mono focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-300 uppercase mb-1">Custom Domain (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. kadapanews.in"
                  value={newTenant.customDomain}
                  onChange={(e) => setNewTenant({ ...newTenant, customDomain: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white text-sm focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 uppercase mb-1">Owner Name *</label>
                  <input
                    type="text"
                    required
                    value={newTenant.ownerName}
                    onChange={(e) => setNewTenant({ ...newTenant, ownerName: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white text-sm focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 uppercase mb-1">Owner Phone *</label>
                  <input
                    type="tel"
                    required
                    value={newTenant.ownerPhone}
                    onChange={(e) => setNewTenant({ ...newTenant, ownerPhone: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white text-sm focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-300 uppercase mb-1">Owner Email *</label>
                <input
                  type="email"
                  required
                  value={newTenant.ownerEmail}
                  onChange={(e) => setNewTenant({ ...newTenant, ownerEmail: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white text-sm focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-3 bg-gradient-to-r from-amber-500 to-rose-600 hover:from-amber-400 hover:to-rose-500 text-white font-bold text-sm rounded-xl shadow-lg transition-all"
                >
                  🚀 Launch Publication
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
