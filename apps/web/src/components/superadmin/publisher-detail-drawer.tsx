"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  CreditCard,
  Database,
  ExternalLink,
  FileText,
  Globe,
  KeyRound,
  Package,
  Shield,
  Users,
  X,
} from "lucide-react";

type DetailTab = "overview" | "users" | "content" | "billing" | "integrations" | "activity";

export function PublisherDetailDrawer({
  tenantId,
  onClose,
}: {
  tenantId: string | null;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [tab, setTab] = useState<DetailTab>("overview");

  useEffect(() => {
    if (!tenantId) return;
    setLoading(true);
    setError(null);
    setTab("overview");
    fetch(`/api/superadmin/tenants/${encodeURIComponent(tenantId)}`)
      .then((r) => r.json())
      .then((d) => {
        if (!d.success) throw new Error(d.error || "Failed to load publisher details");
        setDetail(d.detail);
      })
      .catch((e) => setError(e?.message || "Failed to load"))
      .finally(() => setLoading(false));
  }, [tenantId]);

  if (!tenantId) return null;

  const t = detail?.tenant;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px] flex justify-end">
      <div className="w-full max-w-3xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-bold text-slate-900">{t?.name || "Publisher Workspace"}</h2>
              {t?.status && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                    t.status === "ACTIVE"
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-rose-50 text-rose-700 border border-rose-200"
                  }`}
                >
                  {t.status}
                </span>
              )}
            </div>
            {t && (
              <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-3">
                <span className="font-mono">/{t.slug}</span>
                {t.customDomain && <span className="text-indigo-600 font-medium">{t.customDomain}</span>}
                <a
                  href={`/${t.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
                >
                  Open Site <ExternalLink className="w-3 h-3" />
                </a>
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
                      alert(d.error || "1-Click Login failed");
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600 text-white font-semibold hover:bg-indigo-700"
                >
                  <KeyRound className="w-3 h-3" /> 1-Click Admin Login
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="px-6 border-b border-slate-200 flex gap-1 overflow-x-auto bg-white">
          {(
            [
              ["overview", "Overview", Package],
              ["users", "Users & Reporters", Users],
              ["content", "Content", FileText],
              ["billing", "Billing", CreditCard],
              ["integrations", "BYOK & Storage", KeyRound],
              ["activity", "Activity", Activity],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
                tab === id
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/40">
          {loading && (
            <div className="space-y-3">
              <div className="h-20 rounded-xl bg-slate-200/70 animate-pulse" />
              <div className="h-40 rounded-xl bg-slate-200/70 animate-pulse" />
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              {error}
            </div>
          )}

          {!loading && !error && detail && (
            <>
              {tab === "overview" && (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-4 rounded-xl bg-white border border-slate-200">
                      <div className="text-[11px] font-medium text-slate-500">Package</div>
                      <div className="text-sm font-bold text-slate-900 mt-1">{t.planName}</div>
                      <div className="text-xs text-slate-500">₹{t.amount}/mo</div>
                    </div>
                    <div className="p-4 rounded-xl bg-white border border-slate-200">
                      <div className="text-[11px] font-medium text-slate-500">Users / Reporters</div>
                      <div className="text-sm font-bold text-slate-900 mt-1">
                        {detail.users.length} / {detail.reporterCount}
                      </div>
                    </div>
                    <div className="p-4 rounded-xl bg-white border border-slate-200">
                      <div className="text-[11px] font-medium text-slate-500">Media Storage</div>
                      <div className="text-sm font-bold text-slate-900 mt-1">
                        {((detail.mediaStats?.bytes || 0) / (1024 * 1024)).toFixed(2)} MB
                      </div>
                      <div className="text-xs text-slate-500">{detail.mediaStats?.count || 0} files</div>
                    </div>
                    <div className="p-4 rounded-xl bg-white border border-slate-200">
                      <div className="text-[11px] font-medium text-slate-500">Valid Until</div>
                      <div className="text-sm font-bold text-slate-900 mt-1">
                        {t.validUntil ? new Date(t.validUntil).toLocaleDateString("en-IN") : "—"}
                      </div>
                    </div>
                  </div>

                  <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Owner &amp; Domain</h3>
                    <div className="grid sm:grid-cols-2 gap-3 text-sm">
                      <div><span className="text-slate-500 text-xs block">Owner Name</span><span className="font-medium text-slate-900">{t.ownerName || "—"}</span></div>
                      <div><span className="text-slate-500 text-xs block">Owner Email</span><span className="font-medium text-slate-900">{t.ownerEmail || "—"}</span></div>
                      <div><span className="text-slate-500 text-xs block">Phone</span><span className="font-medium text-slate-900">{t.ownerPhone || "—"}</span></div>
                      <div>
                        <span className="text-slate-500 text-xs block">Custom Domain</span>
                        <span className="font-medium text-slate-900 inline-flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5 text-slate-400" />
                          {t.customDomain || "None"}
                          {t.customDomain && (
                            <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${t.customDomainVerified ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                              {t.customDomainVerified ? "Verified" : "Pending"}
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 rounded-xl bg-white border border-slate-200">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Active Entitlements</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {Object.entries(t.features || {}).map(([k, v]) => (
                        <div key={k} className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                          <span className="text-slate-700 font-medium">{k.replace(/^enable/, "")}</span>
                          <span className={v ? "text-emerald-600 font-bold" : "text-slate-400"}>
                            {v ? "ON" : "OFF"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === "users" && (
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="py-2.5 px-4">User</th>
                        <th className="py-2.5 px-4">Role</th>
                        <th className="py-2.5 px-4">Code</th>
                        <th className="py-2.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detail.users.map((u: any) => (
                        <tr key={u.id}>
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-slate-900">{u.name}</div>
                            <div className="text-slate-500">{u.email}</div>
                          </td>
                          <td className="py-2.5 px-4 font-medium text-slate-700">{u.role}</td>
                          <td className="py-2.5 px-4 font-mono text-slate-600">{u.userCode || "—"}</td>
                          <td className="py-2.5 px-4">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${u.active ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                              {u.active ? "Active" : "Disabled"}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {detail.users.length === 0 && (
                        <tr><td colSpan={4} className="py-8 text-center text-slate-400">No users found.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {tab === "content" && (
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="py-2.5 px-4">Headline</th>
                        <th className="py-2.5 px-4">Type</th>
                        <th className="py-2.5 px-4">Status</th>
                        <th className="py-2.5 px-4 text-right">Views</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detail.recentContent.map((c: any) => (
                        <tr key={c.id}>
                          <td className="py-2.5 px-4 font-medium text-slate-900 max-w-xs truncate">{c.title}</td>
                          <td className="py-2.5 px-4 text-slate-500">{c.type}</td>
                          <td className="py-2.5 px-4">{c.status}</td>
                          <td className="py-2.5 px-4 text-right font-mono">{c.viewCount}</td>
                        </tr>
                      ))}
                      {detail.recentContent.length === 0 && (
                        <tr><td colSpan={4} className="py-8 text-center text-slate-400">No content published yet.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {tab === "billing" && (
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="py-2.5 px-4">Invoice</th>
                        <th className="py-2.5 px-4">Plan</th>
                        <th className="py-2.5 px-4">Amount</th>
                        <th className="py-2.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detail.invoices.map((inv: any) => (
                        <tr key={inv.id}>
                          <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">{inv.invoiceNumber}</td>
                          <td className="py-2.5 px-4 text-slate-600">{inv.planName}</td>
                          <td className="py-2.5 px-4 font-semibold">₹{inv.amount}</td>
                          <td className="py-2.5 px-4">{inv.status}</td>
                        </tr>
                      ))}
                      {detail.invoices.length === 0 && (
                        <tr><td colSpan={4} className="py-8 text-center text-slate-400">No invoices recorded.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {tab === "integrations" && (
                <div className="grid sm:grid-cols-2 gap-3">
                  {[
                    ["Cloudflare R2", t.r2BucketName ? `Bucket: ${t.r2BucketName}` : "Platform Shared", Boolean(t.r2SecretAccessKey), Database],
                    ["OneSignal Push", t.onesignalAppId || "Not Configured", Boolean(t.onesignalApiKey), Shield],
                    ["AI Engine", t.aiProvider || "gemini", Boolean(t.aiApiKey), KeyRound],
                    ["Razorpay BYOK", t.razorpayKeyId || "Platform Default", Boolean(t.razorpayKeySecret), CreditCard],
                  ].map(([title, sub, ok, Icon]: any) => (
                    <div key={title} className="p-4 rounded-xl bg-white border border-slate-200 flex items-start justify-between">
                      <div>
                        <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                          <Icon className="w-4 h-4 text-slate-500" /> {title}
                        </div>
                        <div className="text-xs text-slate-500 mt-1 font-mono">{sub}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${ok ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                        {ok ? "BYOK Active" : "Default"}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {tab === "activity" && (
                <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
                  {detail.auditLogs.map((log: any) => (
                    <div key={log.id} className="p-3.5 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-semibold text-slate-900">{log.action}</div>
                        <div className="text-slate-500">
                          {log.entityType} · {log.user?.email || "System"}
                        </div>
                      </div>
                      <div className="text-slate-400 font-mono">
                        {new Date(log.createdAt).toLocaleString("en-IN")}
                      </div>
                    </div>
                  ))}
                  {detail.auditLogs.length === 0 && (
                    <div className="p-8 text-center text-xs text-slate-400">No audit events recorded for this publisher yet.</div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
