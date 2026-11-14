"use client";

import { useState, useEffect, useCallback } from "react";
import type { CricketMatch } from "@/lib/cricket-service";
import { Trophy, RefreshCw, Radio, MapPin, Calendar, Clock, AlertCircle } from "lucide-react";

interface CricketScoreClientProps {
  initialMatches?: CricketMatch[];
  initialEnabled?: boolean;
  refreshSeconds?: number;
}

export function CricketScoreClient({
  initialMatches = [],
  initialEnabled = true,
  refreshSeconds = 45,
}: CricketScoreClientProps) {
  const [matches, setMatches] = useState<CricketMatch[]>(initialMatches);
  const [enabled, setEnabled] = useState<boolean>(initialEnabled);
  const [loading, setLoading] = useState<boolean>(false);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());
  const [filter, setFilter] = useState<"all" | "live" | "upcoming">("all");

  const refreshScores = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/cricket", { cache: "no-store" });
      const data = await res.json();
      if (typeof data.enabled === "boolean") {
        setEnabled(data.enabled);
      }
      if (Array.isArray(data.matches)) {
        setMatches(data.matches);
        setLastRefreshed(new Date());
      }
    } catch (err) {
      console.warn("Failed to refresh cricket scores:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto-refresh interval
  useEffect(() => {
    if (!enabled) return;
    const intervalMs = Math.max(20, refreshSeconds) * 1000;
    const timer = setInterval(() => {
      refreshScores();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [enabled, refreshSeconds, refreshScores]);

  const filteredMatches = matches.filter((m) => {
    if (filter === "live") return m.isLive;
    if (filter === "upcoming") return !m.isLive;
    return true;
  });

  const liveCount = matches.filter((m) => m.isLive).length;

  if (!enabled) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-8 text-center my-6">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700 mb-3">
          <Trophy className="h-6 w-6" />
        </div>
        <h3 className="text-lg font-bold text-amber-900 mb-1">Live Cricket Scores Inactive</h3>
        <p className="text-sm text-amber-800 max-w-md mx-auto mb-4">
          Live cricket score updates can be enabled by the administrator with an API key (CricAPI or RapidAPI) in the Admin Settings.
        </p>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-amber-200/80 text-amber-900">
          <AlertCircle className="h-3.5 w-3.5" />
          Settings &rarr; Cricket Live Scores & Sports API
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Controls Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setFilter("all")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              filter === "all"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            All Matches ({matches.length})
          </button>
          <button
            onClick={() => setFilter("live")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              filter === "live"
                ? "bg-red-600 text-white"
                : "bg-red-50 text-red-700 hover:bg-red-100 border border-red-200"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-red-500 animate-ping inline-block" />
            Live Now ({liveCount})
          </button>
          <button
            onClick={() => setFilter("upcoming")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              filter === "upcoming"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Upcoming / Results ({matches.length - liveCount})
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[11px] text-slate-500 hidden sm:inline">
            Updated: {lastRefreshed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
          </span>
          <button
            onClick={refreshScores}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold border border-slate-200 transition-all disabled:opacity-50"
            title="Refresh latest cricket scores"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-blue-600" : ""}`} />
            <span>{loading ? "Updating..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* Match Cards Grid */}
      {filteredMatches.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-slate-500">
          <Trophy className="h-8 w-8 mx-auto text-slate-400 mb-2 opacity-40" />
          <p className="text-sm font-semibold">No {filter !== "all" ? filter : ""} cricket matches at this moment.</p>
          <p className="text-xs text-slate-400 mt-1">Check back shortly or tap refresh for upcoming fixtures.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredMatches.map((m) => {
            const t1 = m.teams[0] || "Team 1";
            const t2 = m.teams[1] || "Team 2";
            const s1 = m.score?.find((s) => s.team.toLowerCase().includes(t1.toLowerCase())) || m.score?.[0];
            const s2 = m.score?.find((s) => s.team.toLowerCase().includes(t2.toLowerCase())) || (m.score && m.score.length > 1 ? m.score[1] : undefined);

            return (
              <div
                key={m.id}
                className={`rounded-2xl bg-white border p-5 shadow-sm transition-all hover:shadow-md flex flex-col justify-between ${
                  m.isLive ? "border-red-300 ring-1 ring-red-100" : "border-slate-200"
                }`}
              >
                <div>
                  {/* Header Row */}
                  <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-slate-100">
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 uppercase tracking-wide">
                      {m.matchType || "MATCH"}
                    </span>
                    {m.isLive ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 text-xs font-bold animate-pulse">
                        <span className="h-2 w-2 rounded-full bg-red-600 inline-block" />
                        LIVE
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-slate-500 flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {m.time ? new Date(m.time).toLocaleDateString([], { month: "short", day: "numeric" }) : "Scheduled"}
                      </span>
                    )}
                  </div>

                  {/* Match Name */}
                  <h4 className="text-sm font-bold text-slate-900 mb-4 line-clamp-1" title={m.name}>
                    {m.name}
                  </h4>

                  {/* Scores Block */}
                  <div className="bg-slate-50/80 rounded-xl p-3.5 mb-3 border border-slate-100 space-y-2.5">
                    {/* Team 1 */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="h-6 w-6 rounded-full bg-slate-200 flex items-center justify-center text-[10px] font-black text-slate-700">
                          {t1.slice(0, 3).toUpperCase()}
                        </div>
                        <span className="text-sm font-extrabold text-slate-800">{t1}</span>
                      </div>
                      <div className="text-right">
                        {s1 ? (
                          <span className="text-sm font-black text-slate-900">
                            {s1.runs}/{s1.wickets}
                            <span className="text-xs font-normal text-slate-500 ml-1">
                              ({s1.overs} ov)
                            </span>
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400 font-medium">Yet to bat</span>
                        )}
                      </div>
                    </div>

                    {/* Team 2 */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="h-6 w-6 rounded-full bg-slate-200 flex items-center justify-center text-[10px] font-black text-slate-700">
                          {t2.slice(0, 3).toUpperCase()}
                        </div>
                        <span className="text-sm font-extrabold text-slate-800">{t2}</span>
                      </div>
                      <div className="text-right">
                        {s2 ? (
                          <span className="text-sm font-black text-slate-900">
                            {s2.runs}/{s2.wickets}
                            <span className="text-xs font-normal text-slate-500 ml-1">
                              ({s2.overs} ov)
                            </span>
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400 font-medium">Yet to bat</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Match Status / Note */}
                  <p className={`text-xs font-semibold mb-3 ${m.isLive ? "text-red-600 font-bold" : "text-slate-600"}`}>
                    {m.status}
                  </p>
                </div>

                {/* Footer Info: Venue */}
                {m.venue && (
                  <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5 text-[11px] text-slate-500">
                    <MapPin className="h-3 w-3 text-slate-400 flex-shrink-0" />
                    <span className="truncate">{m.venue}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
