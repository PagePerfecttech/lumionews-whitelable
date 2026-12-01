"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Download, ExternalLink, Loader2, Sparkles, Trash2, TrendingUp } from "lucide-react";

interface MarketplaceCampaign {
  id: string;
  name: string;
  position: string;
  imageUrl?: string | null;
  linkUrl?: string | null;
  htmlContent?: string | null;
  cpmRate?: number;
  cpcRate?: number;
  revenueSharePct: number;
  networkProvider?: string;
  imported: boolean;
  localAdId: string | null;
  localActive: boolean;
  localImpressions: number;
  localClicks: number;
}

export function MarketplaceAdsClient({ onImported }: { onImported?: () => void }) {
  const [campaigns, setCampaigns] = useState<MarketplaceCampaign[]>([]);
  const [currency, setCurrency] = useState("INR");
  const [loading, setLoading] = useState(true);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/ads/marketplace");
      const d = await res.json();
      if (d.success) {
        setCampaigns(d.campaigns || []);
        setCurrency(d.currency || "INR");
      }
    } catch {
      setMsg({ type: "err", text: "Failed to load Central Ads Marketplace" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleImport = async (campaignId: string) => {
    setImportingId(campaignId);
    setMsg(null);
    try {
      const res = await fetch("/api/ads/marketplace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        throw new Error(d.error || "Import failed");
      }
      setMsg({
        type: "ok",
        text: d.alreadyImported
          ? "Campaign is already imported into your portal."
          : "Campaign imported and activated on your portal!",
      });
      await load();
      onImported?.();
    } catch (err: any) {
      setMsg({ type: "err", text: err?.message || "Failed to import campaign" });
    } finally {
      setImportingId(null);
    }
  };

  const handleRemove = async (campaign: MarketplaceCampaign) => {
    setRemovingId(campaign.id);
    setMsg(null);
    try {
      const res = await fetch("/api/ads/marketplace", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId: campaign.id,
          localAdId: campaign.localAdId || undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        throw new Error(d.error || "Remove failed");
      }
      setMsg({ type: "ok", text: `Removed "${campaign.name}" from your portal.` });
      await load();
      onImported?.();
    } catch (err: any) {
      setMsg({ type: "err", text: err?.message || "Failed to remove campaign" });
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-r from-indigo-50 to-slate-50 border border-indigo-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600" />
            NewsLinks Central Ads Marketplace
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Import pre-approved national &amp; regional sponsor campaigns with 1 click. Earn revenue share on every impression and click.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-indigo-200 text-xs font-bold text-indigo-700">
          <TrendingUp className="w-3.5 h-3.5" />
          {campaigns.length} Active Campaign{campaigns.length === 1 ? "" : "s"}
        </span>
      </div>

      {msg && (
        <div
          className={`rounded-lg px-4 py-2.5 text-xs font-semibold border ${
            msg.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {msg.text}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Loading marketplace campaigns...
        </div>
      ) : campaigns.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          No active Central Marketplace campaigns available right now. Check back soon!
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {campaigns.map((c) => (
            <div key={c.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col shadow-xs">
              <div className="h-36 bg-slate-100 flex items-center justify-center overflow-hidden border-b border-slate-100">
                {c.imageUrl ? (
                  <img src={c.imageUrl} alt={c.name} className="w-full h-full object-cover" />
                ) : (
                  <span className="text-xs font-mono text-slate-400 px-4 text-center">
                    {c.htmlContent ? "Custom HTML / Responsive Creative" : "Sponsored Placement"}
                  </span>
                )}
              </div>
              <div className="p-4 flex-1 flex flex-col gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                      {c.position}
                    </span>
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                      {c.revenueSharePct}% Rev Share
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mt-2">{c.name}</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Provider: {c.networkProvider || "NewsLinks Direct"} · {currency} {c.cpmRate ?? 25}/1K imp · {currency}{" "}
                    {c.cpcRate ?? 2}/click
                  </p>
                </div>

                {c.imported && (
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] text-emerald-800 flex items-center justify-between">
                    <span className="font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Imported
                    </span>
                    <span className="font-mono">
                      {c.localImpressions} imp · {c.localClicks} clicks
                    </span>
                  </div>
                )}

                <div className="mt-auto pt-2 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={c.imported || importingId === c.id}
                    onClick={() => handleImport(c.id)}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-colors ${
                      c.imported
                        ? "bg-slate-100 text-slate-500 cursor-default"
                        : "bg-indigo-600 text-white hover:bg-indigo-700"
                    }`}
                  >
                    {importingId === c.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : c.imported ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    {c.imported ? "Imported to Site" : "Import to My Site"}
                  </button>
                  {c.imported && (
                    <button
                      type="button"
                      disabled={removingId === c.id}
                      onClick={() => handleRemove(c)}
                      className="p-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                      title="Remove from My Site"
                    >
                      {removingId === c.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                  {c.linkUrl && (
                    <a
                      href={c.linkUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                      title="Preview Landing Page"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
