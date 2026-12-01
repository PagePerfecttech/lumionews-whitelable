"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin, Plus, RefreshCw, Search } from "lucide-react";

interface ConstituencyItem {
  id: string;
  name: string;
  nameEn: string;
  slug: string;
  active?: boolean;
  mandals?: { id: string; name: string; nameEn: string }[];
}

interface DistrictItem {
  id: string;
  name: string;
  nameEn: string;
  slug: string;
  state: "AP" | "TG" | string;
  active?: boolean;
  constituencies: ConstituencyItem[];
}

export function LocationsClient() {
  const [districts, setDistricts] = useState<DistrictItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [stateFilter, setStateFilter] = useState<"ALL" | "AP" | "TG">("ALL");
  const [search, setSearch] = useState("");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [addingFor, setAddingFor] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newNameEn, setNewNameEn] = useState("");
  const [savingConst, setSavingConst] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/locations?limit=200&includeInactive=1", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to load locations");
      setDistricts(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setMsg({ type: "err", text: e?.message || "Failed to load locations" });
      setDistricts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    setMsg(null);
    try {
      const res = await fetch("/api/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync" }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) throw new Error(d?.error || "Sync failed");
      setMsg({
        type: "ok",
        text: `Synced 59 AP & Telangana districts (${d.districtsCreated} new districts, ${d.constituenciesCreated} default constituencies).`,
      });
      await load();
    } catch (e: any) {
      setMsg({ type: "err", text: e?.message || "Sync failed" });
    } finally {
      setSyncing(false);
    }
  };

  const handleToggle = async (d: DistrictItem) => {
    try {
      const res = await fetch("/api/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_district", id: d.id, active: d.active === false }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || "Update failed");
      setDistricts((prev) =>
        prev.map((x) => (x.id === d.id ? { ...x, active: json.district.active } : x)),
      );
    } catch (e: any) {
      setMsg({ type: "err", text: e?.message || "Failed to toggle district" });
    }
  };

  const handleAddConstituency = async (districtId: string) => {
    if (!newName.trim()) return;
    setSavingConst(true);
    setMsg(null);
    try {
      const res = await fetch("/api/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_constituency",
          districtId,
          name: newName.trim(),
          nameEn: newNameEn.trim() || newName.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || "Failed to add constituency");
      setNewName("");
      setNewNameEn("");
      setAddingFor(null);
      setMsg({ type: "ok", text: "Added constituency." });
      await load();
    } catch (e: any) {
      setMsg({ type: "err", text: e?.message || "Failed to add constituency" });
    } finally {
      setSavingConst(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return districts.filter((d) => {
      if (stateFilter !== "ALL" && d.state !== stateFilter) return false;
      if (!q) return true;
      const hitDist =
        d.name.toLowerCase().includes(q) ||
        d.nameEn.toLowerCase().includes(q) ||
        d.slug.toLowerCase().includes(q);
      const hitConst = d.constituencies.some(
        (c) => c.name.toLowerCase().includes(q) || c.nameEn.toLowerCase().includes(q),
      );
      return hitDist || hitConst;
    });
  }, [districts, stateFilter, search]);

  const apCount = districts.filter((d) => d.state === "AP").length;
  const tgCount = districts.filter((d) => d.state === "TG").length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <MapPin className="w-6 h-6 text-rose-600" />
            Districts &amp; Locations
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {districts.length} districts active across Andhra Pradesh ({apCount}) and Telangana ({tgCount})
          </p>
        </div>
        <button
          type="button"
          onClick={handleSync}
          disabled={syncing}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
          {syncing ? "Syncing..." : "Sync 59 AP & TS Districts"}
        </button>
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

      <div className="flex flex-wrap items-center gap-3 bg-white p-3 rounded-xl border border-slate-200">
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
          {(["ALL", "AP", "TG"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStateFilter(tab)}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                stateFilter === tab ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab === "ALL" ? `All (${districts.length})` : tab === "AP" ? `Andhra Pradesh (${apCount})` : `Telangana (${tgCount})`}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search district or constituency (Telugu or English)..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-300"
          />
        </div>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Loading districts and constituencies...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          No matching districts found. Try clearing the search filter or clicking Sync 59 AP &amp; TS Districts.
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((d) => (
            <div key={d.id} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                      {d.state}
                    </span>
                    <h2 className="text-sm font-bold text-slate-900">{d.nameEn}</h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {d.name} · <span className="font-mono text-[11px]">/{d.slug}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggle(d)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    d.active !== false ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {d.active !== false ? "Active" : "Hidden"}
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {d.constituencies.map((c) => (
                  <span
                    key={c.id}
                    className="inline-flex items-center px-2 py-0.5 rounded bg-slate-50 border border-slate-200 text-[11px] text-slate-700"
                    title={c.name}
                  >
                    {c.nameEn}
                  </span>
                ))}
              </div>

              {addingFor === d.id ? (
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Telugu name (e.g. కర్నూలు)"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                  />
                  <input
                    type="text"
                    value={newNameEn}
                    onChange={(e) => setNewNameEn(e.target.value)}
                    placeholder="English name (e.g. Kurnool Urban)"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={savingConst || !newName.trim()}
                      onClick={() => handleAddConstituency(d.id)}
                      className="px-2.5 py-1 rounded bg-slate-900 text-white text-[11px] font-semibold disabled:opacity-50"
                    >
                      {savingConst ? "Saving..." : "Save"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingFor(null);
                        setNewName("");
                        setNewNameEn("");
                      }}
                      className="px-2.5 py-1 rounded border border-slate-200 text-slate-600 text-[11px]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setAddingFor(d.id)}
                  className="mt-auto inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 pt-1"
                >
                  <Plus className="w-3 h-3" /> Add Constituency
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
