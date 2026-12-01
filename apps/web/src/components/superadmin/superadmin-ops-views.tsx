"use client";

import React, { useState, useEffect } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Database,
  ExternalLink,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import type {
  AuditLogItem,
  HealthSnapshot,
  InvoiceRecord,
  LeadRecord,
  TenantRecord,
} from "./types";

export function PackagesView({ tenants }: { tenants: TenantRecord[] }) {
  const [packages, setPackages] = useState<
    Array<{ id: string; name: string; price: string; amountInr?: number; desc: string; modules: [string, boolean][] }>
  >([
    {
      id: "basic",
      name: "Basic Portal",
      price: "₹499/mo",
      amountInr: 499,
      desc: "White-label news portal with breaking ticker, Live TV, reader polls, and BYOK storage & push.",
      modules: [
        ["Web Portal & CMS", true],
        ["Breaking News Ticker", true],
        ["24x7 Live TV Player", true],
        ["Interactive Polls", true],
        ["Cloudflare R2 & OneSignal BYOK", true],
        ["Digital PDF ePaper Studio", false],
        ["YouTube Auto-Sync & Video IQ", false],
        ["Mandi & Gold/Silver Rates", false],
        ["Stringers & Field Reporters", false],
        ["Consumer Mobile App API", false],
      ],
    },
    {
      id: "pro",
      name: "Pro Publisher + ePaper",
      price: "₹1,499/mo",
      amountInr: 1499,
      desc: "Complete regional newsroom with ePaper clipper, YouTube Video IQ, Mandi, Gold/Silver & Custom Domain SSL.",
      modules: [
        ["Web Portal & CMS", true],
        ["Breaking News Ticker", true],
        ["24x7 Live TV Player", true],
        ["Interactive Polls", true],
        ["Cloudflare R2 & OneSignal BYOK", true],
        ["Digital PDF ePaper Studio", true],
        ["YouTube Auto-Sync & Video IQ", true],
        ["Mandi & Gold/Silver Rates", true],
        ["Stringers & Field Reporters", true],
        ["Consumer Mobile App API", false],
      ],
    },
    {
      id: "bundle",
      name: "Mobile Bundle Suite",
      price: "₹2,999/mo",
      amountInr: 2999,
      desc: "Enterprise suite with Flutter Android & iOS mobile apps, app comments, and priority support.",
      modules: [
        ["Web Portal & CMS", true],
        ["Breaking News Ticker", true],
        ["24x7 Live TV Player", true],
        ["Interactive Polls", true],
        ["Cloudflare R2 & OneSignal BYOK", true],
        ["Digital PDF ePaper Studio", true],
        ["YouTube Auto-Sync & Video IQ", true],
        ["Mandi & Gold/Silver Rates", true],
        ["Stringers & Field Reporters", true],
        ["Consumer Mobile App API", true],
      ],
    },
  ]);
  const [editing, setEditing] = useState<{
    id: string;
    name: string;
    price: string;
    amountInr: number;
    desc: string;
    modules: [string, boolean][];
    isNew?: boolean;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/superadmin/packages")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.packages) && d.packages.length > 0) setPackages(d.packages);
      })
      .catch(() => {});
  }, []);

  async function savePackage(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const res = await fetch("/api/superadmin/packages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing),
      });
      const d = await res.json();
      if (res.ok && Array.isArray(d.packages)) {
        setPackages(d.packages);
        setEditing(null);
      }
    } finally {
      setSaving(false);
    }
  }

  async function deletePackage(id: string) {
    const res = await fetch(`/api/superadmin/packages?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    const d = await res.json();
    if (res.ok && Array.isArray(d.packages)) setPackages(d.packages);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Packages &amp; Module Entitlements</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Server-enforced subscription tiers. Individual tenant overrides can be applied from the Publishers table.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              id: "",
              name: "",
              price: "₹999/mo",
              amountInr: 999,
              desc: "",
              modules: packages[0]?.modules.map(([k]) => [k, true]) || [],
              isNew: true,
            })
          }
          className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
        >
          + Add Package
        </button>
      </div>

      {editing && (
        <form onSubmit={savePackage} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              {editing.isNew ? "Add New Package" : `Edit Package: ${editing.name}`}
            </h2>
            <button type="button" onClick={() => setEditing(null)} className="text-xs text-slate-500 hover:text-slate-800">
              Cancel
            </button>
          </div>
          <div className="grid md:grid-cols-4 gap-3">
            <input
              type="text"
              required
              disabled={!editing.isNew}
              value={editing.id}
              onChange={(e) => setEditing({ ...editing, id: e.target.value })}
              placeholder="Package ID (e.g. enterprise)"
              className="px-3 py-2 border border-slate-200 rounded-lg text-xs disabled:bg-slate-50"
            />
            <input
              type="text"
              required
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              placeholder="Display Name"
              className="px-3 py-2 border border-slate-200 rounded-lg text-xs"
            />
            <input
              type="number"
              min={0}
              value={editing.amountInr}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  amountInr: Number(e.target.value),
                  price: `₹${Number(e.target.value).toLocaleString("en-IN")}/mo`,
                })
              }
              placeholder="Monthly INR"
              className="px-3 py-2 border border-slate-200 rounded-lg text-xs"
            />
            <input
              type="text"
              value={editing.price}
              onChange={(e) => setEditing({ ...editing, price: e.target.value })}
              placeholder="Price label (e.g. ₹999/mo)"
              className="px-3 py-2 border border-slate-200 rounded-lg text-xs"
            />
          </div>
          <input
            type="text"
            value={editing.desc}
            onChange={(e) => setEditing({ ...editing, desc: e.target.value })}
            placeholder="Short description"
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
          />
          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2 pt-1">
            {editing.modules.map(([label, enabled], idx) => (
              <label key={label} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => {
                    const next = [...editing.modules] as [string, boolean][];
                    next[idx] = [label, e.target.checked];
                    setEditing({ ...editing, modules: next });
                  }}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
          >
            {saving ? "Saving..." : "Save Package"}
          </button>
        </form>
      )}

      <div className="grid md:grid-cols-3 gap-5">
        {packages.map((pkg) => (
          <div key={pkg.id} className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">{pkg.name}</h3>
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold border border-indigo-200">
                {pkg.price}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-2">{pkg.desc}</p>
            <div className="mt-3 flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>Active Publishers: {tenants.filter((t) => t.planId === pkg.id).length}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      id: pkg.id,
                      name: pkg.name,
                      price: pkg.price,
                      amountInr: pkg.amountInr ?? 0,
                      desc: pkg.desc,
                      modules: pkg.modules,
                    })
                  }
                  className="text-indigo-600 hover:underline"
                >
                  Edit
                </button>
                {!["basic", "pro", "bundle"].includes(pkg.id) && (
                  <button
                    type="button"
                    onClick={() => deletePackage(pkg.id)}
                    className="text-red-600 hover:underline"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
            <ul className="mt-4 pt-3 border-t border-slate-100 space-y-2">
              {pkg.modules.map(([label, ok]) => (
                <li key={String(label)} className="flex items-center justify-between text-xs">
                  <span className={ok ? "text-slate-700" : "text-slate-400 line-through"}>{String(label)}</span>
                  <span className={ok ? "text-emerald-600 font-semibold" : "text-slate-400"}>
                    {ok ? "Included" : "Locked"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SubscriptionsAndBillingView({
  mode,
  tenants,
  invoices,
  onOpenPayLink,
  onOpenPlan,
}: {
  mode: "subscriptions" | "billing";
  tenants: TenantRecord[];
  invoices: InvoiceRecord[];
  onOpenPayLink: (t: TenantRecord) => void;
  onOpenPlan: (t: TenantRecord) => void;
}) {
  const [subFilter, setSubFilter] = useState<"ALL" | "ACTIVE" | "TRIAL" | "SUSPENDED" | "EXPIRING">("ALL");

  const sevenDays = Date.now() + 7 * 86400_000;
  const filteredTenants = tenants.filter((t) => {
    if (subFilter === "EXPIRING") {
      return t.status === "ACTIVE" && t.validUntil && new Date(t.validUntil).getTime() <= sevenDays;
    }
    if (subFilter === "ALL") return true;
    return t.status === subFilter;
  });

  if (mode === "subscriptions") {
    return (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Subscriptions</h1>
            <p className="text-xs text-slate-500">Track trials, active renewals, expiring accounts, and suspensions.</p>
          </div>
          <div className="inline-flex bg-white border border-slate-200 rounded-lg p-1">
            {(["ALL", "ACTIVE", "TRIAL", "EXPIRING", "SUSPENDED"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setSubFilter(f)}
                className={`px-3 py-1 rounded-md text-xs font-semibold ${
                  subFilter === f ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-3 px-4">Publisher</th>
                  <th className="py-3 px-4">Package</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Expiry Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTenants.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{t.name}</div>
                      <div className="text-slate-500 font-mono">/{t.slug}</div>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-700">{t.planName}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900">₹{t.amount}/mo</td>
                    <td className="py-3 px-4 text-slate-600">
                      {t.validUntil ? new Date(t.validUntil).toLocaleDateString("en-IN") : "—"}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          t.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {t.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => onOpenPlan(t)}
                        className="px-2.5 py-1 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium"
                      >
                        Change Plan
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenPayLink(t)}
                        className="px-2.5 py-1 rounded-md bg-slate-900 text-white hover:bg-slate-800 font-medium"
                      >
                        Send Pay Link
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredTenants.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      No subscriptions match this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Billing, Invoices &amp; Razorpay</h1>
        <p className="text-xs text-slate-500">18% inclusive GST tax invoices and verified Razorpay webhook payments.</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Publisher</th>
                <th className="py-3 px-4">Plan</th>
                <th className="py-3 px-4">Base</th>
                <th className="py-3 px-4">GST (18%)</th>
                <th className="py-3 px-4">Total</th>
                <th className="py-3 px-4">Payment ID</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((inv) => {
                const base = inv.amount - (inv.gstAmount || 0);
                return (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">{inv.invoiceNumber}</td>
                    <td className="py-3 px-4 font-medium text-slate-800">{inv.tenantName}</td>
                    <td className="py-3 px-4 text-slate-600">{inv.planName}</td>
                    <td className="py-3 px-4 text-slate-600">₹{base}</td>
                    <td className="py-3 px-4 text-slate-600">₹{inv.gstAmount}</td>
                    <td className="py-3 px-4 font-bold text-slate-900">₹{inv.amount}</td>
                    <td className="py-3 px-4 font-mono text-slate-500">{inv.razorpayPaymentId || inv.paymentMethod}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          inv.status === "PAID"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <a
                        href={`/invoice/${inv.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-indigo-600 hover:underline font-medium"
                      >
                        View <ExternalLink className="w-3 h-3" />
                      </a>
                    </td>
                  </tr>
                );
              })}
              {invoices.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    No invoices recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function LeadsCrmView({
  leads,
  onLeadsChange,
  onLeadConverted,
}: {
  leads: LeadRecord[];
  onLeadsChange: React.Dispatch<React.SetStateAction<LeadRecord[]>>;
  onLeadConverted: (tenant: TenantRecord) => void;
}) {
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [convertTarget, setConvertTarget] = useState<LeadRecord | null>(null);
  const [convertSlug, setConvertSlug] = useState("");
  const [convertPlan, setConvertPlan] = useState("pro");
  const [converting, setConverting] = useState(false);
  const [convertErr, setConvertErr] = useState<string | null>(null);
  const [convertedCreds, setConvertedCreds] = useState<{ email: string; tempPassword: string; loginCode: string } | null>(null);

  const filtered = leads.filter((l) => statusFilter === "ALL" || l.status === statusFilter);

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertTarget) return;
    setConverting(true);
    setConvertErr(null);
    try {
      const res = await fetch("/api/superadmin/leads/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: convertTarget.id,
          slug: convertSlug,
          planId: convertPlan,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Conversion failed");

      onLeadsChange((prev) =>
        prev.map((x) => (x.id === convertTarget.id ? { ...x, status: "CONVERTED" } : x)),
      );
      if (data.tenant) {
        onLeadConverted({
          ...data.tenant,
          planName: convertPlan === "bundle" ? "Mobile Bundle" : convertPlan === "basic" ? "Basic Portal" : "Pro Publisher",
          amount: convertPlan === "bundle" ? 2999 : convertPlan === "basic" ? 499 : 1499,
          articleCount: 4,
          invoiceCount: 0,
        });
      }
      setConvertedCreds(data.credentials);
    } catch (err: any) {
      setConvertErr(err?.message || "Conversion failed");
    } finally {
      setConverting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Leads &amp; Sales Enquiries</h1>
          <p className="text-xs text-slate-500">Manage demo requests from newslinks.in/contact and convert qualified leads.</p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700"
        >
          <option value="ALL">All Lead Stages ({leads.length})</option>
          {["NEW", "CONTACTED", "QUALIFIED", "DEMO_SCHEDULED", "PROPOSAL_SENT", "NEGOTIATION", "CONVERTED", "REJECTED"].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Organization &amp; City</th>
                <th className="py-3 px-4">Requirement</th>
                <th className="py-3 px-4">Message</th>
                <th className="py-3 px-4">Stage</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((lead) => (
                <tr key={lead.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{lead.name}</div>
                    <div className="text-slate-500">{lead.email}</div>
                    <div className="text-slate-400">{lead.phone}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-800">{lead.organization}</div>
                    <div className="text-slate-500">{lead.city || "—"}</div>
                  </td>
                  <td className="py-3 px-4 text-indigo-600 font-medium">{lead.requirements || "General"}</td>
                  <td className="py-3 px-4 text-slate-600 max-w-xs truncate">{lead.message}</td>
                  <td className="py-3 px-4">
                    <select
                      value={lead.status}
                      onChange={async (e) => {
                        const nextStatus = e.target.value;
                        onLeadsChange((prev) =>
                          prev.map((x) => (x.id === lead.id ? { ...x, status: nextStatus } : x)),
                        );
                        await fetch("/api/superadmin/leads", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ id: lead.id, status: nextStatus }),
                        }).catch(() => {});
                      }}
                      className="px-2 py-1 rounded-md border border-slate-200 bg-white text-slate-800 font-medium"
                    >
                      {["NEW", "CONTACTED", "QUALIFIED", "DEMO_SCHEDULED", "PROPOSAL_SENT", "NEGOTIATION", "CONVERTED", "REJECTED"].map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {lead.status !== "CONVERTED" ? (
                      <button
                        type="button"
                        onClick={() => {
                          setConvertTarget(lead);
                          setConvertSlug(
                            lead.organization.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 18) || "news",
                          );
                          setConvertErr(null);
                          setConvertedCreds(null);
                        }}
                        className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-semibold inline-flex items-center gap-1"
                      >
                        <UserPlus className="w-3 h-3" /> Convert
                      </button>
                    ) : (
                      <span className="text-emerald-600 font-semibold">Converted</span>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No leads in this stage.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Convert Lead Modal */}
      {convertTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">Convert Lead to Publisher</h3>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">
              Creates isolated tenant + admin user for <strong>{convertTarget.organization}</strong>.
            </p>
            {convertedCreds ? (
              <div className="space-y-4">
                <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-mono space-y-1">
                  <div className="font-sans font-bold text-emerald-800 text-sm mb-1">Publisher Provisioned!</div>
                  <div>Email: {convertedCreds.email}</div>
                  <div>Temp Password: {convertedCreds.tempPassword}</div>
                  <div>Login Code: {convertedCreds.loginCode}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setConvertTarget(null)}
                  className="w-full py-2 bg-slate-900 text-white rounded-lg text-xs font-bold"
                >
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={handleConvert} className="space-y-3">
                {convertErr && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                    {convertErr}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Portal URL Slug</label>
                  <input
                    type="text"
                    required
                    value={convertSlug}
                    onChange={(e) => setConvertSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Package</label>
                  <select
                    value={convertPlan}
                    onChange={(e) => setConvertPlan(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="basic">Basic Portal (₹499/mo)</option>
                    <option value="pro">Pro Publisher + ePaper (₹1,499/mo)</option>
                    <option value="bundle">Mobile Bundle (₹2,999/mo)</option>
                  </select>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setConvertTarget(null)}
                    className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={converting}
                    className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold"
                  >
                    {converting ? "Provisioning..." : "Create Publisher"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function HealthAndSecurityView({
  mode,
  health,
  auditLogs,
  platformAdmins,
  onRefresh,
}: {
  mode: "health" | "security" | "audit";
  health: HealthSnapshot | null;
  auditLogs: AuditLogItem[];
  platformAdmins: { id: string; name: string; email: string; active: boolean }[];
  onRefresh: () => void;
}) {
  if (mode === "audit") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Platform Audit Logs</h1>
            <p className="text-xs text-slate-500">Immutable administrative action history (secrets are never logged).</p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Entity</th>
                <th className="py-3 px-4">Administrator</th>
                <th className="py-3 px-4">Details</th>
                <th className="py-3 px-4 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-3 px-4 font-semibold text-slate-900">{log.action}</td>
                  <td className="py-3 px-4 text-slate-600">{log.entityType} ({log.entityId.slice(0, 10)})</td>
                  <td className="py-3 px-4 text-slate-600">{log.actorEmail || log.actorName}</td>
                  <td className="py-3 px-4 font-mono text-slate-500 max-w-xs truncate">{log.details || "—"}</td>
                  <td className="py-3 px-4 text-right text-slate-500 font-mono">
                    {new Date(log.createdAt).toLocaleString("en-IN")}
                  </td>
                </tr>
              ))}
              {auditLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400">
                    No audit log entries recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (mode === "security") {
    const checks = [
      ["NextAuth Session Secret (AUTH_SECRET / NEXTAUTH_SECRET)", health?.security.nextAuthSecretConfigured],
      ["Encryption Key (KYC_ENCRYPTION_KEY)", health?.security.encryptionKeyConfigured],
      ["Super Admin Password Configured", health?.security.superAdminPasswordConfigured],
      ["Cron Bearer Secret (CRON_SECRET)", health?.security.cronSecretConfigured],
      ["Razorpay Webhook Signature Secret", health?.integrations.razorpayWebhookConfigured],
    ] as const;

    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Security Center</h1>
          <p className="text-xs text-slate-500">Server-side credential posture and platform administrator accounts.</p>
        </div>

        <div className="grid md:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-slate-500" /> Environment Security Posture
            </h2>
            <div className="divide-y divide-slate-100">
              {checks.map(([label, ok]) => (
                <div key={label} className="py-2.5 flex items-center justify-between text-xs">
                  <span className="text-slate-700">{label}</span>
                  {ok ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Configured
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                      <AlertCircle className="w-3.5 h-3.5" /> Missing
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600" /> Platform Super Admin Accounts
            </h2>
            <div className="divide-y divide-slate-100">
              {platformAdmins.map((a) => (
                <div key={a.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">{a.name}</div>
                    <div className="text-slate-500">{a.email}</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${a.active ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                    {a.active ? "Active" : "Disabled"}
                  </span>
                </div>
              ))}
              {platformAdmins.length === 0 && (
                <div className="py-6 text-xs text-slate-500">
                  Using bootstrap `.env` Super Admin credentials. Update your profile in Settings to persist a DB admin account.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Platform Health
  const integList = [
    ["PostgreSQL Database", health?.dbConnected, health?.dbConnected ? `${health.dbLatencyMs}ms latency` : "Unreachable"],
    ["Razorpay Billing", health?.integrations.razorpayConfigured, "Payment Links API"],
    ["Razorpay Webhook Secret", health?.integrations.razorpayWebhookConfigured, "HMAC Verification"],
    ["Cloudflare R2 Storage", health?.integrations.r2Configured, "Shared Fallback Bucket"],
    ["OneSignal Push", health?.integrations.onesignalConfigured, "REST API"],
    ["Cloudflare Custom Domains", health?.integrations.cloudflareConfigured, "Custom Hostnames API"],
    ["Gemini AI Engine", health?.integrations.geminiConfigured, "Short News & Headlines"],
    ["Resend Onboarding Email", health?.integrations.resendConfigured, "Welcome Emails"],
  ] as const;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Platform Health &amp; Database</h1>
          <p className="text-xs text-slate-500">Live PostgreSQL connectivity, size, and integration readiness checks.</p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 hover:bg-slate-50"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Run Live Check
        </button>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 flex items-center gap-1.5"><Database className="w-4 h-4" /> PostgreSQL</div>
          <div className={`text-lg font-bold mt-1 ${health?.dbConnected ? "text-emerald-600" : "text-rose-600"}`}>
            {health ? (health.dbConnected ? "Connected" : "Offline") : "Checking..."}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {health?.dbConnected ? `Query latency: ${health.dbLatencyMs} ms` : "Awaiting check"}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 flex items-center gap-1.5"><Activity className="w-4 h-4" /> Database Size</div>
          <div className="text-lg font-bold text-slate-900 mt-1">
            {health?.dbSizeBytes ? `${(health.dbSizeBytes / (1024 * 1024)).toFixed(2)} MB` : "Unavailable"}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">PostgreSQL `pg_database_size`</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 flex items-center gap-1.5"><KeyRound className="w-4 h-4" /> Secrets Encryption</div>
          <div className="text-lg font-bold text-slate-900 mt-1">AES-256-GCM</div>
          <div className="text-xs text-slate-500 mt-0.5">BYOK &amp; KYC encryption active</div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900 mb-3">Service &amp; Integration Status</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          {integList.map(([name, ok, note]) => (
            <div key={name} className="p-3.5 rounded-lg border border-slate-200 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-900">{name}</div>
                <div className="text-[11px] text-slate-500">{note}</div>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  ok ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                }`}
              >
                {ok ? "Configured" : "Not Set"}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
