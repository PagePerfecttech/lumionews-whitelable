"use client";

import { useState, useEffect } from "react";
import {
  DollarSign,
  TrendingUp,
  Eye,
  MousePointerClick,
  Plus,
  RefreshCw,
  Power,
  Trash2,
  Edit2,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { type SaaSNetworkAd, type SaaSAdsConfig, type SaaSRevenueMetrics } from "@/lib/saas-ads";

const POSITIONS = [
  { value: "LEADERBOARD", label: "Masthead Leaderboard (728x90)" },
  { value: "MOBILE_ANCHOR", label: "Mobile Sticky Bottom (320x100)" },
  { value: "HEADER_LEADERBOARD", label: "Header Leaderboard Strip (728x90)" },
  { value: "BANNER_MID", label: "Mid-page Banner (970x250)" },
  { value: "SIDEBAR_SQUARE", label: "Sidebar Top Square (300x250)" },
  { value: "SIDEBAR_TALL", label: "Sidebar Lower Square (300x250)" },
  { value: "IN_FEED", label: "In-Feed Bottom Banner (728x90)" },
];

export function SaasAdsManager() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [config, setConfig] = useState<SaaSAdsConfig | null>(null);
  const [metrics, setMetrics] = useState<SaaSRevenueMetrics | null>(null);
  const [hubUrl, setHubUrl] = useState("");
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Form modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAd, setEditingAd] = useState<SaaSNetworkAd | null>(null);
  const [formData, setFormData] = useState<{
    name: string;
    position: string;
    imageUrl: string;
    linkUrl: string;
    htmlContent: string;
    cpmRate: number;
    cpcRate: number;
    networkProvider: string;
    active: boolean;
  }>({
    name: "",
    position: "LEADERBOARD",
    imageUrl: "",
    linkUrl: "",
    htmlContent: "",
    cpmRate: 25.0,
    cpcRate: 2.0,
    networkProvider: "SaaS Direct",
    active: true,
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/saas/ads?force=true");
      const data = await res.json();
      if (data.success) {
        setConfig(data.config);
        setMetrics(data.metrics);
        setHubUrl(data.hubUrl || "");
      }
    } catch (e: any) {
      setMessage({ type: "error", text: "డేటా లోడ్ చేయడం విఫలమైంది: " + e.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleToggleFallback = async () => {
    if (!config) return;
    setSaving(true);
    try {
      const res = await fetch("/api/saas/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_config",
          fallbackEnabled: !config.fallbackEnabled,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setConfig(data.config);
        setMetrics(data.metrics);
        setMessage({ type: "success", text: `స్మార్ట్ ఫాల్‌బ్యాక్ ${data.config.fallbackEnabled ? "ఆన్ చేయబడింది" : "ఆఫ్ చేయబడింది"}` });
      }
    } catch {
      setMessage({ type: "error", text: "అప్‌డేట్ చేయడం విఫలమైంది" });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (adId: string, currentStatus: boolean) => {
    setSaving(true);
    try {
      const res = await fetch("/api/saas/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_active",
          adId,
          active: !currentStatus,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setConfig(data.config);
        setMetrics(data.metrics);
      }
    } catch {
      setMessage({ type: "error", text: "ప్రకటన స్థితి మార్చడం విఫలమైంది" });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAd = async (adId: string) => {
    if (!confirm("ఈ SaaS నెట్‌వర్క్ ప్రకటనను తొలగించాలనుకుంటున్నారా?")) return;
    setSaving(true);
    try {
      const res = await fetch("/api/saas/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_ad", adId }),
      });
      const data = await res.json();
      if (data.success) {
        setConfig(data.config);
        setMetrics(data.metrics);
        setMessage({ type: "success", text: "నెట్‌వర్క్ ప్రకటన తొలగించబడింది" });
      }
    } catch {
      setMessage({ type: "error", text: "తొలగించడం విఫలమైంది" });
    } finally {
      setSaving(false);
    }
  };

  const handleSyncHub = async () => {
    setSyncing(true);
    setMessage(null);
    try {
      const res = await fetch("/api/saas/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_hub" }),
      });
      const data = await res.json();
      if (data.success) {
        setConfig(data.config);
        setMetrics(data.metrics);
        setMessage({ type: "success", text: data.message || "సెంట్రల్ హబ్ నుండి ప్రకటనలు సింక్ చేయబడ్డాయి" });
      }
    } catch {
      setMessage({ type: "error", text: "హబ్ సింక్ విఫలమైంది" });
    } finally {
      setSyncing(false);
    }
  };

  const openCreateModal = () => {
    setEditingAd(null);
    setFormData({
      name: "",
      position: "LEADERBOARD",
      imageUrl: "",
      linkUrl: "",
      htmlContent: "",
      cpmRate: config?.defaultCpm || 25.0,
      cpcRate: config?.defaultCpc || 2.0,
      networkProvider: "SaaS Direct",
      active: true,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (ad: SaaSNetworkAd) => {
    setEditingAd(ad);
    setFormData({
      name: ad.name,
      position: ad.position,
      imageUrl: ad.imageUrl || "",
      linkUrl: ad.linkUrl || "",
      htmlContent: ad.htmlContent || "",
      cpmRate: ad.cpmRate || 25.0,
      cpcRate: ad.cpcRate || 2.0,
      networkProvider: ad.networkProvider || "SaaS Direct",
      active: ad.active,
    });
    setIsModalOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.position) {
      setMessage({ type: "error", text: "క్యాంపెయిన్ పేరు మరియు స్లాట్ పొజిషన్ అవసరం" });
      return;
    }
    setSaving(true);
    try {
      const action = editingAd ? "edit_ad" : "add_ad";
      const payload: any = {
        action,
        ad: {
          name: formData.name,
          position: formData.position,
          imageUrl: formData.imageUrl || null,
          linkUrl: formData.linkUrl || null,
          htmlContent: formData.htmlContent || null,
          cpmRate: Number(formData.cpmRate),
          cpcRate: Number(formData.cpcRate),
          networkProvider: formData.networkProvider,
          active: formData.active,
        },
      };
      if (editingAd) {
        payload.adId = editingAd.id;
      }

      const res = await fetch("/api/saas/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        setConfig(data.config);
        setMetrics(data.metrics);
        setIsModalOpen(false);
        setMessage({ type: "success", text: editingAd ? "ప్రకటన సవరించబడింది" : "కొత్త ప్రకటన జోడించబడింది" });
      } else {
        setMessage({ type: "error", text: data.error || "సేవ్ చేయడం విఫలమైంది" });
      }
    } catch (err: any) {
      setMessage({ type: "error", text: "లోపం సంభవించింది: " + err?.message });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: "48px 0", textAlign: "center", color: "#64748b" }}>
        <RefreshCw className="animate-spin inline-block mr-2" size={20} />
        SaaS నెట్‌వర్క్ ప్రకటనల సమాచారం లోడ్ అవుతోంది...
      </div>
    );
  }

  const curSymbol = config?.revenueCurrency === "USD" ? "$" : "₹";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {/* Header bar */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: "#0f172a", margin: 0 }}>
              SaaS నెట్‌వర్క్ ప్రకటనలు & రాబడి ఇంజిన్
            </h1>
            <Badge style={{ background: "#4f46e5", color: "#fff", fontWeight: 700 }}>SaaS Revenue</Badge>
          </div>
          <p style={{ fontSize: 14, color: "#64748b", margin: "4px 0 0" }}>
            వైట్‌లేబుల్ వెబ్‌సైట్లలో ఖాళీగా ఉన్న స్లాట్లను మానిటైజ్ చేసి సెంట్రల్ SaaS ప్లాట్‌ఫారమ్‌కు నిరంతర రాబడిని పొందండి.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Button
            variant="outline"
            size="sm"
            onClick={handleSyncHub}
            disabled={syncing}
            style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}
          >
            <RefreshCw size={14} className={syncing ? "animate-spin" : ""} />
            సెంట్రల్ హబ్ సింక్
          </Button>

          <Button
            onClick={openCreateModal}
            size="sm"
            style={{ background: "#4f46e5", color: "#fff", fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}
          >
            <Plus size={16} />
            కొత్త నెట్‌వర్క్ యాడ్
          </Button>
        </div>
      </div>

      {message && (
        <div
          style={{
            padding: "12px 16px",
            borderRadius: 8,
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontSize: 14,
            background: message.type === "success" ? "#ecfdf5" : "#fef2f2",
            color: message.type === "success" ? "#065f46" : "#991b1b",
            border: `1px solid ${message.type === "success" ? "#a7f3d0" : "#fecaca"}`,
          }}
        >
          {message.type === "success" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{message.text}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
        <div style={{ background: "#fff", padding: 20, borderRadius: 12, border: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", color: "#64748b", marginBottom: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>అంచనా రాబడి (Est. Revenue)</span>
            <div style={{ width: 34, height: 34, borderRadius: "50%", background: "#ecfdf5", color: "#059669", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <DollarSign size={18} />
            </div>
          </div>
          <div style={{ fontSize: 28, fontWeight: 900, color: "#059669" }}>
            {curSymbol} {metrics?.estimatedRevenue?.toLocaleString("en-IN", { minimumFractionDigits: 2 }) ?? "0.00"}
          </div>
          <span style={{ fontSize: 12, color: "#94a3b8" }}>CPM + CPC ఆధారంగా లెక్కించబడింది</span>
        </div>

        <div style={{ background: "#fff", padding: 20, borderRadius: 12, border: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", color: "#64748b", marginBottom: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>మొత్తం ఇంప్రెషన్స్ (Views)</span>
            <div style={{ width: 34, height: 34, borderRadius: "50%", background: "#eff6ff", color: "#2563eb", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Eye size={18} />
            </div>
          </div>
          <div style={{ fontSize: 28, fontWeight: 900, color: "#0f172a" }}>
            {metrics?.totalImpressions?.toLocaleString("en-IN") ?? "0"}
          </div>
          <span style={{ fontSize: 12, color: "#94a3b8" }}>లైవ్ నెట్‌వర్క్ స్లాట్లలో ప్రదర్శనలు</span>
        </div>

        <div style={{ background: "#fff", padding: 20, borderRadius: 12, border: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", color: "#64748b", marginBottom: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>క్లిక్‌లు & CTR</span>
            <div style={{ width: 34, height: 34, borderRadius: "50%", background: "#faf5ff", color: "#7c3aed", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <MousePointerClick size={18} />
            </div>
          </div>
          <div style={{ fontSize: 28, fontWeight: 900, color: "#7c3aed" }}>
            {metrics?.totalClicks?.toLocaleString("en-IN") ?? "0"}{" "}
            <span style={{ fontSize: 16, fontWeight: 700, color: "#64748b" }}>({metrics?.ctr ?? 0}%)</span>
          </div>
          <span style={{ fontSize: 12, color: "#94a3b8" }}>యాడ్ లింక్స్ క్లిక్ చేసిన పాఠకులు</span>
        </div>

        <div style={{ background: "#fff", padding: 20, borderRadius: 12, border: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", color: "#64748b", marginBottom: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>యాక్టివ్ నెట్‌వర్క్ యాడ్స్</span>
            <div style={{ width: 34, height: 34, borderRadius: "50%", background: "#fef3c7", color: "#d97706", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <TrendingUp size={18} />
            </div>
          </div>
          <div style={{ fontSize: 28, fontWeight: 900, color: "#0f172a" }}>
            {metrics?.activeAdsCount ?? 0}{" "}
            <span style={{ fontSize: 16, fontWeight: 500, color: "#94a3b8" }}>/ {config?.ads?.length ?? 0}</span>
          </div>
          <span style={{ fontSize: 12, color: "#94a3b8" }}>ప్రస్తుతం లైవ్‌లో ఉన్న క్యాంపెయిన్స్</span>
        </div>
      </div>

      {/* Smart Fallback & Revenue Policy Control Box */}
      <div style={{ background: "#fff", padding: 24, borderRadius: 12, border: "1px solid #e2e8f0", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
        <div style={{ maxWidth: 640 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
            <ShieldCheck size={22} style={{ color: config?.fallbackEnabled ? "#059669" : "#64748b" }} />
            <h3 style={{ fontSize: 17, fontWeight: 800, color: "#0f172a", margin: 0 }}>
              స్మార్ట్ ఫాల్‌బ్యాక్ ఆటోమేషన్ (Smart Fallback Mode)
            </h3>
            <Badge style={{ background: config?.fallbackEnabled ? "#ecfdf5" : "#f1f5f9", color: config?.fallbackEnabled ? "#065f46" : "#64748b" }}>
              {config?.fallbackEnabled ? "యాక్టివ్ (ACTIVE)" : "ఆఫ్ (DISABLED)"}
            </Badge>
          </div>
          <p style={{ fontSize: 14, color: "#475569", lineHeight: 1.6, margin: 0 }}>
            స్థానిక న్యూస్ పబ్లిషర్ నిర్దిష్ట ప్రకటన స్లాట్‌లో సొంత స్పాన్సర్ యాడ్ వేయనప్పుడు (లేదా గడువు ముగిసినప్పుడు), ఈ SaaS నెట్‌వర్క్ ప్రకటనలు లేదా గూగుల్ యాడ్‌సెన్స్ ఆటోమేటిక్‌గా ఆ స్థానంలో కనిపిస్తాయి. దీని ద్వారా వెబ్‌సైట్ లేఅవుట్ ఖాళీగా ఉండదు మరియు సెంట్రల్ SaaS అడ్మిన్‌కు గరిష్ట రాబడి లభిస్తుంది.
          </p>
        </div>

        <Button
          onClick={handleToggleFallback}
          disabled={saving}
          style={{
            background: config?.fallbackEnabled ? "#059669" : "#64748b",
            color: "#fff",
            fontWeight: 700,
            padding: "10px 20px",
          }}
        >
          {config?.fallbackEnabled ? "స్మార్ట్ ఫాల్‌బ్యాక్ ఆఫ్ చేయి" : "స్మార్ట్ ఫాల్‌బ్యాక్ ఆన్ చేయి"}
        </Button>
      </div>

      {/* Network Ads Campaign Table */}
      <div style={{ background: "#fff", borderRadius: 12, border: "1px solid #e2e8f0", overflow: "hidden" }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid #e2e8f0", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
          <h2 style={{ fontSize: 16, fontWeight: 800, color: "#0f172a", margin: 0 }}>
            SaaS నెట్‌వర్క్ క్యాంపెయిన్స్ జాబితా ({config?.ads?.length ?? 0})
          </h2>
          <span style={{ fontSize: 13, color: "#64748b" }}>
            చివరి సింక్: {config?.lastSyncedAt ? new Date(config.lastSyncedAt).toLocaleString("te-IN") : "సింక్ కాలేదు"}
          </span>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: 13 }}>
            <thead>
              <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", color: "#475569", fontWeight: 700 }}>
                <th style={{ padding: "12px 16px" }}>క్యాంపెయిన్ పేరు</th>
                <th style={{ padding: "12px 16px" }}>స్లాట్ పొజిషన్</th>
                <th style={{ padding: "12px 16px" }}>నెట్‌వర్క్ ప్రొవైడర్</th>
                <th style={{ padding: "12px 16px" }}>రేట్లు (CPM / CPC)</th>
                <th style={{ padding: "12px 16px" }}>ఇంప్రెషన్స్</th>
                <th style={{ padding: "12px 16px" }}>క్లిక్‌లు</th>
                <th style={{ padding: "12px 16px" }}>అంచనా రాబడి</th>
                <th style={{ padding: "12px 16px" }}>స్థితి</th>
                <th style={{ padding: "12px 16px", textAlign: "right" }}>చర్యలు</th>
              </tr>
            </thead>
            <tbody>
              {config?.ads?.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ padding: "32px 16px", textAlign: "center", color: "#94a3b8" }}>
                    ప్రస్తుతం ఎలాంటి నెట్‌వర్క్ ప్రకటనలు లేవు. పైన ఉన్న "కొత్త నెట్‌వర్క్ యాడ్" బటన్ ద్వారా జోడించండి.
                  </td>
                </tr>
              ) : (
                config?.ads.map((ad) => {
                  const cpm = ad.cpmRate ?? config.defaultCpm;
                  const cpc = ad.cpcRate ?? config.defaultCpc;
                  const rev = ((ad.impressions || 0) / 1000) * cpm + (ad.clicks || 0) * cpc;

                  return (
                    <tr key={ad.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "14px 16px", fontWeight: 700, color: "#0f172a" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          {ad.imageUrl && (
                            <img
                              src={ad.imageUrl}
                              alt=""
                              style={{ width: 44, height: 28, objectFit: "cover", borderRadius: 4, border: "1px solid #e2e8f0" }}
                            />
                          )}
                          <div>
                            <div>{ad.name}</div>
                            {ad.linkUrl && (
                              <a
                                href={ad.linkUrl}
                                target="_blank"
                                rel="noreferrer"
                                style={{ fontSize: 11, color: "#4f46e5", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 3 }}
                              >
                                లింక్ చూడండి <ExternalLink size={10} />
                              </a>
                            )}
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: "14px 16px" }}>
                        <Badge variant="outline" style={{ fontWeight: 600, fontSize: 11 }}>
                          {ad.position}
                        </Badge>
                      </td>
                      <td style={{ padding: "14px 16px", color: "#475569" }}>
                        {ad.networkProvider || "SaaS Direct"}
                      </td>
                      <td style={{ padding: "14px 16px", color: "#0f172a" }}>
                        <div>CPM: {curSymbol}{cpm}</div>
                        <div style={{ fontSize: 11, color: "#64748b" }}>CPC: {curSymbol}{cpc}</div>
                      </td>
                      <td style={{ padding: "14px 16px", fontWeight: 700, color: "#0f172a" }}>
                        {(ad.impressions || 0).toLocaleString()}
                      </td>
                      <td style={{ padding: "14px 16px", fontWeight: 700, color: "#4f46e5" }}>
                        {(ad.clicks || 0).toLocaleString()}
                      </td>
                      <td style={{ padding: "14px 16px", fontWeight: 800, color: "#059669" }}>
                        {curSymbol}{rev.toFixed(2)}
                      </td>
                      <td style={{ padding: "14px 16px" }}>
                        <button
                          onClick={() => handleToggleActive(ad.id, ad.active)}
                          style={{
                            background: ad.active ? "#ecfdf5" : "#f1f5f9",
                            color: ad.active ? "#065f46" : "#64748b",
                            border: "none",
                            borderRadius: 12,
                            padding: "4px 10px",
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          {ad.active ? "యాక్టివ్" : "పాజ్"}
                        </button>
                      </td>
                      <td style={{ padding: "14px 16px", textAlign: "right" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <Button variant="ghost" size="sm" onClick={() => openEditModal(ad)}>
                            <Edit2 size={14} />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handleDeleteAd(ad.id)} style={{ color: "#dc2626" }}>
                            <Trash2 size={14} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal for Add / Edit SaaS Network Ad */}
      {isModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: 20,
          }}
        >
          <div
            style={{
              background: "#fff",
              borderRadius: 14,
              maxWidth: 580,
              width: "100%",
              maxHeight: "90vh",
              overflowY: "auto",
              padding: 24,
              boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800, color: "#0f172a", margin: 0 }}>
                {editingAd ? "SaaS నెట్‌వర్క్ యాడ్ సవరించండి" : "కొత్త SaaS నెట్‌వర్క్ యాడ్ జోడించండి"}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                style={{ background: "none", border: "none", fontSize: 18, cursor: "pointer", color: "#64748b" }}
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSaveForm} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <Label style={{ fontSize: 13, fontWeight: 700, marginBottom: 6, display: "block" }}>క్యాంపెయిన్ పేరు *</Label>
                <Input
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="ఉదా: Lumio Cloud Promo Banner"
                  required
                />
              </div>

              <div>
                <Label style={{ fontSize: 13, fontWeight: 700, marginBottom: 6, display: "block" }}>స్లాట్ పొజిషన్ *</Label>
                <Select
                  value={formData.position}
                  onValueChange={(val) => setFormData({ ...formData, position: val })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="స్లాట్ ఎంచుకోండి" />
                  </SelectTrigger>
                  <SelectContent>
                    {POSITIONS.map((p) => (
                      <SelectItem key={p.value} value={p.value}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label style={{ fontSize: 13, fontWeight: 700, marginBottom: 6, display: "block" }}>ప్రకటన ఇమేజ్ URL (Creative Image)</Label>
                <Input
                  value={formData.imageUrl}
                  onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                  placeholder="https://example.com/banner.png"
                />
              </div>

              <div>
                <Label style={{ fontSize: 13, fontWeight: 700, marginBottom: 6, display: "block" }}>టార్గెట్ లింక్ URL (Click-through)</Label>
                <Input
                  value={formData.linkUrl}
                  onChange={(e) => setFormData({ ...formData, linkUrl: e.target.value })}
                  placeholder="https://advertiser.com/landing-page"
                />
              </div>

              <div>
                <Label style={{ fontSize: 13, fontWeight: 700, marginBottom: 6, display: "block" }}>కస్టమ్ HTML లేదా స్క్రిప్ట్ కోడ్ (ఆప్షనల్)</Label>
                <textarea
                  value={formData.htmlContent}
                  onChange={(e) => setFormData({ ...formData, htmlContent: e.target.value })}
                  placeholder="<ins class='adsbygoogle' ...></ins>"
                  rows={3}
                  style={{
                    width: "100%",
                    borderRadius: 6,
                    border: "1px solid #cbd5e1",
                    padding: 8,
                    fontSize: 12,
                    fontFamily: "monospace",
                  }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <Label style={{ fontSize: 13, fontWeight: 700, marginBottom: 6, display: "block" }}>CPM రేటు ({curSymbol} / 1000 views)</Label>
                  <Input
                    type="number"
                    step="0.5"
                    value={formData.cpmRate}
                    onChange={(e) => setFormData({ ...formData, cpmRate: parseFloat(e.target.value) || 0 })}
                  />
                </div>
                <div>
                  <Label style={{ fontSize: 13, fontWeight: 700, marginBottom: 6, display: "block" }}>CPC రేటు ({curSymbol} / click)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={formData.cpcRate}
                    onChange={(e) => setFormData({ ...formData, cpcRate: parseFloat(e.target.value) || 0 })}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 10 }}>
                <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
                  రద్దు చేయి
                </Button>
                <Button type="submit" disabled={saving} style={{ background: "#4f46e5", color: "#fff", fontWeight: 700 }}>
                  {saving ? "సేవ్ అవుతోంది..." : editingAd ? "సవరణలు భద్రపరుచు" : "ప్రకటనను ప్రచురించు"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
