"use client";

import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CalendarClock,
  CreditCard,
  Database,
  FileText,
  Globe,
  IndianRupee,
  Target,
  Users,
} from "lucide-react";
import type {
  AuditLogItem,
  InvoiceRecord,
  LeadRecord,
  PlatformMetrics,
  SuperAdminSection,
  TenantRecord,
} from "./types";

type DateRange = "7d" | "30d" | "90d" | "12m" | "all";

const PLAN_COLORS: Record<string, string> = {
  basic: "#64748b",
  pro: "#4f46e5",
  bundle: "#059669",
};

export function SuperAdminOverview({
  tenants,
  invoices,
  leads,
  metrics,
  auditLogs,
  onNavigate,
  onOpenPublisher,
}: {
  tenants: TenantRecord[];
  invoices: InvoiceRecord[];
  leads: LeadRecord[];
  metrics: PlatformMetrics;
  auditLogs: AuditLogItem[];
  onNavigate: (section: SuperAdminSection) => void;
  onOpenPublisher: (tenantId: string) => void;
}) {
  const [range, setRange] = useState<DateRange>("30d");

  const cutoffDate = useMemo(() => {
    const now = Date.now();
    if (range === "7d") return new Date(now - 7 * 86400_000);
    if (range === "30d") return new Date(now - 30 * 86400_000);
    if (range === "90d") return new Date(now - 90 * 86400_000);
    if (range === "12m") return new Date(now - 365 * 86400_000);
    return null;
  }, [range]);

  const filteredInvoices = useMemo(
    () =>
      cutoffDate
        ? invoices.filter((i) => new Date(i.createdAt) >= cutoffDate)
        : invoices,
    [invoices, cutoffDate],
  );

  const activeTenants = tenants.filter((t) => t.status === "ACTIVE");
  const suspendedTenants = tenants.filter((t) => t.status === "SUSPENDED");
  const trialTenants = tenants.filter((t) => t.status === "TRIAL");
  const verifiedDomains = tenants.filter((t) => t.customDomain && t.customDomainVerified);
  const mrr = activeTenants.reduce((acc, t) => acc + t.amount, 0);
  const arr = mrr * 12;
  const collectedRevenue = filteredInvoices
    .filter((i) => i.status === "PAID")
    .reduce((acc, i) => acc + i.amount, 0);
  const pendingOrFailed = filteredInvoices.filter((i) => i.status !== "PAID").length;

  const sevenDays = Date.now() + 7 * 86400_000;
  const expiringList = tenants.filter(
    (t) => t.status === "ACTIVE" && t.validUntil && new Date(t.validUntil).getTime() <= sevenDays,
  );

  // Real package distribution from DB tenants
  const planChartData = useMemo(() => {
    const counts = { basic: 0, pro: 0, bundle: 0 };
    const rev = { basic: 0, pro: 0, bundle: 0 };
    for (const t of tenants) {
      const k = (t.planId === "basic" || t.planId === "bundle" ? t.planId : "pro") as keyof typeof counts;
      counts[k] += 1;
      if (t.status === "ACTIVE") rev[k] += t.amount;
    }
    return [
      { key: "basic", name: "Basic (₹499)", count: counts.basic, revenue: rev.basic },
      { key: "pro", name: "Pro (₹1,499)", count: counts.pro, revenue: rev.pro },
      { key: "bundle", name: "Bundle (₹2,999)", count: counts.bundle, revenue: rev.bundle },
    ];
  }, [tenants]);

  // Real monthly invoice revenue from DB
  const monthlyRevenueData = useMemo(() => {
    const map = new Map<string, { month: string; paid: number; failed: number }>();
    for (const inv of filteredInvoices) {
      const d = new Date(inv.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
      const cur = map.get(key) || { month: label, paid: 0, failed: 0 };
      if (inv.status === "PAID") cur.paid += inv.amount;
      else cur.failed += inv.amount;
      map.set(key, cur);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);
  }, [filteredInvoices]);

  return (
    <div className="space-y-6">
      {/* Header & Date Range Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Platform Overview</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time multi-tenant operations, recurring revenue, and infrastructure metrics.
          </p>
        </div>
        <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-1 shadow-xs">
          {(
            [
              ["7d", "7D"],
              ["30d", "30D"],
              ["90d", "90D"],
              ["12m", "12M"],
              ["all", "All"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setRange(id)}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                range === id
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Total Publishers</span>
            <Building2 className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{tenants.length}</div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-2">
            <span className="text-emerald-600 font-semibold">{activeTenants.length} Active</span>
            <span>·</span>
            <span className="text-amber-600">{trialTenants.length} Trial</span>
            <span>·</span>
            <span className="text-rose-600">{suspendedTenants.length} Suspended</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Monthly Recurring (MRR)</span>
            <IndianRupee className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">₹{mrr.toLocaleString("en-IN")}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            ARR: <span className="font-semibold text-slate-800">₹{arr.toLocaleString("en-IN")}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Revenue Collected ({range.toUpperCase()})</span>
            <CreditCard className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">₹{collectedRevenue.toLocaleString("en-IN")}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            {pendingOrFailed > 0 ? (
              <span className="text-rose-600 font-semibold">{pendingOrFailed} Pending/Failed</span>
            ) : (
              <span className="text-emerald-600 font-medium">0 Failed Payments</span>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Open Sales Leads</span>
            <Target className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{leads.length}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            <span className="font-semibold text-slate-800">
              {leads.filter((l) => l.status === "NEW").length} New
            </span>{" "}
            · {leads.filter((l) => l.status === "CONVERTED").length} Converted
          </div>
        </div>
      </div>

      {/* Secondary Infrastructure KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center gap-3">
          <FileText className="w-4 h-4 text-slate-400 shrink-0" />
          <div>
            <div className="text-xs text-slate-500">Total Articles</div>
            <div className="text-sm font-bold text-slate-900">{metrics.totalArticles.toLocaleString("en-IN")}</div>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center gap-3">
          <Users className="w-4 h-4 text-slate-400 shrink-0" />
          <div>
            <div className="text-xs text-slate-500">Users / Reporters</div>
            <div className="text-sm font-bold text-slate-900">
              {metrics.totalUsers} / {metrics.totalReporters ?? 0}
            </div>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center gap-3">
          <Database className="w-4 h-4 text-slate-400 shrink-0" />
          <div>
            <div className="text-xs text-slate-500">Media Storage</div>
            <div className="text-sm font-bold text-slate-900">
              {(metrics.mediaBytes / (1024 * 1024)).toFixed(1)} MB
            </div>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center gap-3">
          <Globe className="w-4 h-4 text-slate-400 shrink-0" />
          <div>
            <div className="text-xs text-slate-500">Verified Domains</div>
            <div className="text-sm font-bold text-slate-900">
              {verifiedDomains.length} / {tenants.filter((t) => t.customDomain).length}
            </div>
          </div>
        </div>
      </div>

      {/* Real DB Charts */}
      <div className="grid lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Invoice Revenue Trend</h2>
              <p className="text-xs text-slate-500">Paid vs Failed/Pending invoices from PostgreSQL</p>
            </div>
          </div>
          {monthlyRevenueData.length > 0 ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyRevenueData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                  <Tooltip />
                  <Bar dataKey="paid" name="Paid (₹)" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="failed" name="Failed/Pending (₹)" fill="#e11d48" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
              No invoice records in selected date range.
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">Subscription Distribution</h2>
          <p className="text-xs text-slate-500 mb-3">Active MRR &amp; publisher count by package</p>
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={planChartData} dataKey="count" nameKey="name" innerRadius={42} outerRadius={68} paddingAngle={3}>
                  {planChartData.map((entry) => (
                    <Cell key={entry.key} fill={PLAN_COLORS[entry.key] || "#4f46e5"} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 mt-2 border-t border-slate-100 pt-2.5">
            {planChartData.map((p) => (
              <div key={p.key} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-700 font-medium">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: PLAN_COLORS[p.key] }} />
                  {p.name}
                </span>
                <span className="font-mono text-slate-600">
                  {p.count} tenants · ₹{p.revenue.toLocaleString("en-IN")}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Operational Widgets */}
      <div className="grid lg:grid-cols-3 gap-4">
        {/* Recent Publishers */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Recent Publishers</h3>
            <button
              type="button"
              onClick={() => onNavigate("publishers")}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-0.5"
            >
              View all <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {tenants.slice(0, 5).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onOpenPublisher(t.id)}
                className="w-full py-2.5 flex items-center justify-between text-left hover:bg-slate-50 px-1 rounded-lg transition-colors"
              >
                <div>
                  <div className="text-xs font-semibold text-slate-900">{t.name}</div>
                  <div className="text-[11px] text-slate-500 font-mono">/{t.slug}</div>
                </div>
                <span className="text-[11px] font-semibold text-slate-600">{t.planName}</span>
              </button>
            ))}
            {tenants.length === 0 && (
              <div className="py-6 text-center text-xs text-slate-400">No publishers yet.</div>
            )}
          </div>
        </div>

        {/* Expiring Subscriptions */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-amber-500" /> Expiring Within 7 Days
            </h3>
            <button
              type="button"
              onClick={() => onNavigate("subscriptions")}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Manage
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {expiringList.slice(0, 5).map((t) => (
              <div key={t.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{t.name}</div>
                  <div className="text-[11px] text-amber-600">
                    Expires {t.validUntil ? new Date(t.validUntil).toLocaleDateString("en-IN") : "Soon"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPublisher(t.id)}
                  className="text-[11px] font-semibold text-indigo-600 hover:underline"
                >
                  Inspect
                </button>
              </div>
            ))}
            {expiringList.length === 0 && (
              <div className="py-6 text-center text-xs text-slate-400">No subscriptions expiring in the next 7 days.</div>
            )}
          </div>
        </div>

        {/* Recent Admin Activity */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-slate-500" /> Recent Admin Activity
            </h3>
            <button
              type="button"
              onClick={() => onNavigate("audit")}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Audit log
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {auditLogs.slice(0, 5).map((log) => (
              <div key={log.id} className="py-2.5 text-xs">
                <div className="font-semibold text-slate-900">{log.action}</div>
                <div className="text-[11px] text-slate-500">
                  {log.entityType} · {new Date(log.createdAt).toLocaleString("en-IN")}
                </div>
              </div>
            ))}
            {auditLogs.length === 0 && (
              <div className="py-6 text-center text-xs text-slate-400 flex flex-col items-center gap-1">
                <AlertTriangle className="w-4 h-4 text-slate-300" />
                No audit events logged yet.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
