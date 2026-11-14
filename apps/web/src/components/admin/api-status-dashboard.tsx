"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Activity,
  Server,
  Database,
  Cpu,
  Bot,
  Cloud,
  Radio,
  TrendingUp,
  Video,
  Bell,
  Globe,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Search,
  ShieldCheck,
  Terminal,
  ExternalLink,
  Layers,
  Zap,
  Info,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
} from "lucide-react";
import type { ApiStatusReport, ServiceDiagnostic, ServiceStatus } from "@/app/api/admin/api-status/route";

interface ApiStatusDashboardProps {
  initialReport?: ApiStatusReport | null;
}

const CATEGORY_LABELS: Record<string, { label: string; icon: any }> = {
  all: { label: "All Services", icon: Layers },
  core: { label: "Core & Database", icon: Database },
  ai: { label: "AI & Automation", icon: Bot },
  feeds: { label: "News Feeds & Wires", icon: Radio },
  market: { label: "Market & Tickers", icon: TrendingUp },
  media: { label: "Media & YouTube", icon: Video },
  notifications: { label: "Push & Indexing", icon: Bell },
  saas: { label: "SaaS Fleet Hub", icon: ShieldCheck },
  endpoints: { label: "Internal REST APIs", icon: Globe },
};

export function ApiStatusDashboard({ initialReport }: ApiStatusDashboardProps) {
  const [report, setReport] = useState<ApiStatusReport | null>(initialReport || null);
  const [loading, setLoading] = useState<boolean>(!initialReport);
  const [testingServiceId, setTestingServiceId] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [autoRefreshInterval, setAutoRefreshInterval] = useState<number>(0);
  const [expandedDetails, setExpandedDetails] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Fetch full report
  const fetchReport = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/api-status", {
        headers: { "Cache-Control": "no-cache" },
      });
      if (!res.ok) {
        throw new Error(`Failed to fetch API status (HTTP ${res.status})`);
      }
      const data: ApiStatusReport = await res.json();
      setReport(data);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load diagnostic status");
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial load if not provided
  useEffect(() => {
    if (!initialReport) {
      fetchReport();
    }
  }, [initialReport, fetchReport]);

  // Auto-refresh timer
  useEffect(() => {
    if (autoRefreshInterval <= 0) return;
    const timer = setInterval(() => {
      fetchReport();
    }, autoRefreshInterval * 1000);
    return () => clearInterval(timer);
  }, [autoRefreshInterval, fetchReport]);

  // Single service targeted re-probe
  const testSingleService = async (serviceId: string) => {
    setTestingServiceId(serviceId);
    try {
      const res = await fetch("/api/admin/api-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceId }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.success && data?.service) {
          setReport((prev) => {
            if (!prev) return null;
            const updated = prev.services.map((s) => (s.id === serviceId ? data.service : s));
            return {
              ...prev,
              timestamp: new Date().toISOString(),
              services: updated,
            };
          });
        }
      }
    } catch (err) {
      console.error("[ApiStatus] Failed single test:", err);
    } finally {
      setTestingServiceId(null);
    }
  };

  const toggleDetails = (id: string) => {
    setExpandedDetails((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Filtered services
  const filteredServices = useMemo(() => {
    if (!report?.services) return [];
    return report.services.filter((s) => {
      // Category filter
      if (activeCategory !== "all" && s.category !== activeCategory) return false;
      // Status filter
      if (statusFilter === "operational" && s.status !== "operational") return false;
      if (statusFilter === "issues" && s.status !== "degraded" && s.status !== "down") return false;
      if (statusFilter === "unconfigured" && s.status !== "unconfigured") return false;
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = s.name.toLowerCase().includes(q);
        const matchesSummary = s.summary.toLowerCase().includes(q);
        const matchesReq = s.requiredFor.toLowerCase().includes(q);
        const matchesEnv = s.envKeys.some((k) => k.toLowerCase().includes(q));
        if (!matchesName && !matchesSummary && !matchesReq && !matchesEnv) return false;
      }
      return true;
    });
  }, [report?.services, activeCategory, statusFilter, searchQuery]);

  // Overall status styling
  const overallMeta = useMemo(() => {
    const st = report?.overallStatus || "operational";
    if (st === "operational") {
      return {
        label: "All Systems Operational",
        sub: "All core APIs, database, AI, and syndication feeds are operating normally.",
        color: "#16a34a",
        bg: "#f0fdf4",
        border: "#bbf7d0",
        badge: "Operational",
        icon: CheckCircle2,
      };
    }
    if (st === "degraded") {
      return {
        label: "Partial Service Degradation",
        sub: "Some optional feeds or external APIs have high latency or fallback mode active.",
        color: "#d97706",
        bg: "#fffbeb",
        border: "#fde68a",
        badge: "Degraded",
        icon: AlertTriangle,
      };
    }
    return {
      label: "Service Outage Detected",
      sub: "One or more critical dependencies failed diagnostic checks. Check details below.",
      color: "#dc2626",
      bg: "#fef2f2",
      border: "#fecaca",
      badge: "Critical",
      icon: XCircle,
    };
  }, [report?.overallStatus]);

  const OverallIcon = overallMeta.icon;

  return (
    <div className="space-y-6">
      {/* Top Header & Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              API & Service Health
            </h1>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold"
              style={{
                backgroundColor: overallMeta.bg,
                color: overallMeta.color,
                border: `1px solid ${overallMeta.border}`,
              }}
            >
              <span
                className="h-2 w-2 rounded-full animate-pulse"
                style={{ backgroundColor: overallMeta.color }}
              />
              {overallMeta.badge}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Real-time diagnostics for external APIs, databases, AI models, media adapters, and internal REST endpoints.
          </p>
        </div>

        {/* Global Controls */}
        <div className="flex items-center gap-2.5">
          {/* Auto Refresh Selector */}
          <div className="flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs shadow-sm">
            <Clock className="mr-1.5 h-3.5 w-3.5 text-slate-400" />
            <select
              value={autoRefreshInterval}
              onChange={(e) => setAutoRefreshInterval(Number(e.target.value))}
              className="bg-transparent font-medium text-slate-700 outline-none cursor-pointer"
            >
              <option value={0}>Auto: Off</option>
              <option value={15}>Auto: 15s</option>
              <option value={30}>Auto: 30s</option>
              <option value={60}>Auto: 60s</option>
            </select>
          </div>

          {/* Refresh Diagnostic Button */}
          <button
            onClick={fetchReport}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-all hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Diagnosing..." : "Run Diagnostic"}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <XCircle className="h-4 w-4 text-red-600 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            onClick={fetchReport}
            className="text-xs font-bold underline hover:text-red-900 ml-4"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {/* Overall Status Card */}
        <div
          className="rounded-xl p-4 sm:col-span-2 shadow-sm border transition-all"
          style={{
            backgroundColor: overallMeta.bg,
            borderColor: overallMeta.border,
          }}
        >
          <div className="flex items-start justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                System Condition
              </span>
              <h3 className="mt-1 text-lg font-black" style={{ color: overallMeta.color }}>
                {overallMeta.label}
              </h3>
              <p className="mt-1 text-xs text-slate-600">{overallMeta.sub}</p>
            </div>
            <OverallIcon className="h-7 w-7 flex-shrink-0" style={{ color: overallMeta.color }} />
          </div>
          <div className="mt-3 pt-3 border-t border-slate-200/60 flex items-center justify-between text-xs text-slate-500">
            <span>Last checked: {report ? new Date(report.timestamp).toLocaleTimeString() : "--"}</span>
            <span className="font-semibold">{report?.system.environment}</span>
          </div>
        </div>

        {/* Operational APIs */}
        <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Operational</span>
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900">
            {report?.metrics.operational ?? "--"}
            <span className="text-xs font-normal text-slate-400 ml-1">
              / {report?.metrics.total ?? "--"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">Services responding healthy</p>
        </div>

        {/* Issues / Degraded */}
        <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Issues / Warnings</span>
            <span className="h-2 w-2 rounded-full bg-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900">
            {(report?.metrics.degraded ?? 0) + (report?.metrics.down ?? 0)}
          </div>
          <p className="mt-1 text-xs text-slate-500">Degraded or unavailable</p>
        </div>

        {/* Avg Latency */}
        <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Average Latency</span>
            <Zap className="h-4 w-4 text-blue-500" />
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900">
            {report?.metrics.avgLatencyMs ?? 0}
            <span className="text-xs font-medium text-slate-400 ml-1">ms</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">Round-trip probe time</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Search */}
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search API by name, key, or service..."
            className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:border-slate-400 focus:outline-none"
          />
        </div>

        {/* Status Filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
          <button
            onClick={() => setStatusFilter("all")}
            className={`rounded-md px-2.5 py-1 font-medium transition-all ${
              statusFilter === "all"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            All Statuses
          </button>
          <button
            onClick={() => setStatusFilter("operational")}
            className={`rounded-md px-2.5 py-1 font-medium transition-all ${
              statusFilter === "operational"
                ? "bg-emerald-600 text-white"
                : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
            }`}
          >
            Operational ({report?.metrics.operational ?? 0})
          </button>
          <button
            onClick={() => setStatusFilter("issues")}
            className={`rounded-md px-2.5 py-1 font-medium transition-all ${
              statusFilter === "issues"
                ? "bg-amber-600 text-white"
                : "bg-amber-50 text-amber-700 hover:bg-amber-100"
            }`}
          >
            Issues ({(report?.metrics.degraded ?? 0) + (report?.metrics.down ?? 0)})
          </button>
          <button
            onClick={() => setStatusFilter("unconfigured")}
            className={`rounded-md px-2.5 py-1 font-medium transition-all ${
              statusFilter === "unconfigured"
                ? "bg-slate-700 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Optional / Unset ({report?.metrics.unconfigured ?? 0})
          </button>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-200 pb-2">
        {Object.entries(CATEGORY_LABELS).map(([catKey, meta]) => {
          const Icon = meta.icon;
          const isActive = activeCategory === catKey;
          const count =
            catKey === "all"
              ? report?.services.length ?? 0
              : report?.services.filter((s) => s.category === catKey).length ?? 0;

          return (
            <button
              key={catKey}
              onClick={() => setActiveCategory(catKey)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                isActive
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{meta.label}</span>
              <span
                className={`ml-1 rounded-full px-1.5 py-0.2 text-[10px] ${
                  isActive ? "bg-slate-700 text-slate-200" : "bg-slate-100 text-slate-500"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Services Grid */}
      {filteredServices.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Info className="mx-auto h-8 w-8 text-slate-400" />
          <h4 className="mt-2 text-sm font-bold text-slate-800">No Services Found</h4>
          <p className="mt-1 text-xs text-slate-500">
            No API or service matched your filter criteria. Try resetting the category or search query.
          </p>
          <button
            onClick={() => {
              setActiveCategory("all");
              setStatusFilter("all");
              setSearchQuery("");
            }}
            className="mt-3 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredServices.map((service) => {
            const isTesting = testingServiceId === service.id;
            const isExpanded = !!expandedDetails[service.id];

            // Badge styling
            let badgeBg = "bg-emerald-50 text-emerald-700 border-emerald-200";
            let dotBg = "bg-emerald-500";
            let badgeLabel = "Operational";

            if (service.status === "degraded") {
              badgeBg = "bg-amber-50 text-amber-700 border-amber-200";
              dotBg = "bg-amber-500";
              badgeLabel = "Degraded / Warning";
            } else if (service.status === "down") {
              badgeBg = "bg-red-50 text-red-700 border-red-200";
              dotBg = "bg-red-500";
              badgeLabel = "Unreachable";
            } else if (service.status === "unconfigured") {
              badgeBg = "bg-slate-100 text-slate-600 border-slate-200";
              dotBg = "bg-slate-400";
              badgeLabel = "Not Configured";
            }

            const CatIcon = CATEGORY_LABELS[service.category]?.icon || Server;

            return (
              <div
                key={service.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-4 shadow-sm hover:border-slate-300 transition-all"
              >
                <div>
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="rounded-lg bg-slate-100 p-2 text-slate-700">
                        <CatIcon className="h-4 w-4" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 leading-tight">
                          {service.name}
                        </h4>
                        <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                          {CATEGORY_LABELS[service.category]?.label || service.category}
                        </span>
                      </div>
                    </div>

                    {/* Status Badge */}
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeBg}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${dotBg}`} />
                      {badgeLabel}
                    </span>
                  </div>

                  {/* Summary & Latency */}
                  <p className="mt-3 text-xs leading-relaxed text-slate-600 min-h-[36px]">
                    {service.summary}
                  </p>

                  {/* Latency & Last Checked Pill */}
                  <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400 border-t border-slate-100 pt-2.5">
                    <div className="flex items-center gap-1.5">
                      {typeof service.latencyMs === "number" && (
                        <span
                          className={`font-semibold ${
                            service.latencyMs < 350
                              ? "text-emerald-600"
                              : service.latencyMs < 1200
                              ? "text-amber-600"
                              : "text-red-600"
                          }`}
                        >
                          ⚡ {service.latencyMs} ms
                        </span>
                      )}
                      <span>•</span>
                      <span>Checked {new Date(service.lastChecked).toLocaleTimeString()}</span>
                    </div>

                    <button
                      onClick={() => toggleDetails(service.id)}
                      className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 font-medium"
                    >
                      <span>{isExpanded ? "Hide" : "Details"}</span>
                      {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    </button>
                  </div>

                  {/* Expandable Technical Details */}
                  {isExpanded && (
                    <div className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3 text-xs border border-slate-200/70">
                      <div>
                        <span className="font-semibold text-slate-700">Required For:</span>
                        <p className="text-slate-600 text-[11px] mt-0.5">{service.requiredFor}</p>
                      </div>

                      {service.envKeys.length > 0 && (
                        <div>
                          <span className="font-semibold text-slate-700">Environment Keys:</span>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {service.envKeys.map((k) => (
                              <code
                                key={k}
                                className="rounded bg-white px-1.5 py-0.5 text-[10px] font-mono text-slate-700 border border-slate-200"
                              >
                                {k}
                              </code>
                            ))}
                          </div>
                        </div>
                      )}

                      {service.details && Object.keys(service.details).length > 0 && (
                        <div className="pt-1.5 border-t border-slate-200">
                          <span className="font-semibold text-slate-700">Diagnostics:</span>
                          <div className="mt-1 space-y-1 font-mono text-[10px] text-slate-600">
                            {Object.entries(service.details).map(([key, val]) => (
                              <div key={key} className="flex justify-between gap-2 overflow-hidden">
                                <span className="text-slate-400 truncate">{key}:</span>
                                <span className="font-medium text-slate-800 truncate">
                                  {typeof val === "object" ? JSON.stringify(val) : String(val)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Card Footer Action */}
                <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[10px] text-slate-400 font-mono">
                    ID: {service.id}
                  </span>
                  <button
                    onClick={() => testSingleService(service.id)}
                    disabled={isTesting || loading}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 disabled:opacity-50 transition-all"
                  >
                    <RefreshCw className={`h-3 w-3 ${isTesting ? "animate-spin text-blue-600" : ""}`} />
                    <span>{isTesting ? "Testing..." : "Test Now"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* System Runtime Overview Card */}
      {report?.system && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Server className="h-5 w-5 text-slate-700" />
              <h3 className="text-sm font-bold text-slate-900">Host Environment & Runtime</h3>
            </div>
            <span className="text-xs font-mono text-slate-500">
              Uptime: {Math.floor((report.system.uptimeSeconds || 0) / 3600)}h{" "}
              {Math.floor(((report.system.uptimeSeconds || 0) % 3600) / 60)}m
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6 text-xs">
            <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
              <span className="text-slate-400 block text-[11px]">Node.js</span>
              <span className="font-bold text-slate-800">{report.system.nodeVersion}</span>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
              <span className="text-slate-400 block text-[11px]">Framework</span>
              <span className="font-bold text-slate-800">{report.system.nextVersion}</span>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
              <span className="text-slate-400 block text-[11px]">Environment</span>
              <span className="font-bold text-slate-800">{report.system.environment}</span>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
              <span className="text-slate-400 block text-[11px]">OS Platform</span>
              <span className="font-bold text-slate-800">{report.system.platform}</span>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
              <span className="text-slate-400 block text-[11px]">Memory Used</span>
              <span className="font-bold text-slate-800">{report.system.memoryUsageMb} MB</span>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
              <span className="text-slate-400 block text-[11px]">Database Host</span>
              <span className="font-bold text-slate-800 font-mono text-[11px]">
                {report.system.databaseHost || "Configured"}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
