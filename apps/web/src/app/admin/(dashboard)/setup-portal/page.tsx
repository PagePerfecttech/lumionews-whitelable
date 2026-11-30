"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Cloud,
  KeyRound,
  Palette,
  Radio,
  Rocket,
  SkipForward,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";

type StepId = 1 | 2 | 3 | 4;

const STEPS: { id: StepId; title: string; subtitle: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 1, title: "Branding & Logo", subtitle: "Name, colors & logo", icon: Palette },
  { id: 2, title: "Contact & Legal", subtitle: "Address & desk emails", icon: Building2 },
  { id: 3, title: "Cloudflare R2 (BYOK)", subtitle: "Bring your own storage", icon: Cloud },
  { id: 4, title: "OneSignal, Ads & AI", subtitle: "Push, Razorpay & AI keys", icon: Radio },
];

export default function TenantPortalSetupPage() {
  const router = useRouter();
  const [step, setStep] = useState<StepId>(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [r2Testing, setR2Testing] = useState(false);
  const [r2TestResult, setR2TestResult] = useState<{
    success: boolean;
    message: string;
    hint?: string;
    latencyMs?: number;
    endpoint?: string;
    publicUrlOk?: boolean | null;
    publicStatus?: number | null;
    cleanupOk?: boolean;
  } | null>(null);

  const [form, setForm] = useState<Record<string, string>>({
    site_title: "",
    site_title_local: "",
    site_tagline: "",
    brand_color: "#C41E3A",
    logo_url: "",
    favicon_url: "",
    homepage_layout: "broadsheet",
    contact_email: "",
    contact_phone: "",
    contact_address: "",
    editorial_email: "",
    grievance_email: "",
    publisher_legal_name: "",
    r2_account_id: "",
    r2_bucket_name: "",
    r2_access_key_id: "",
    r2_secret_access_key: "",
    r2_public_url: "",
    onesignal_app_id: "",
    onesignal_api_key: "",
    google_adsense_client: "",
    google_analytics_id: "",
    razorpay_key_id: "",
    razorpay_key_secret: "",
    gemini_api_key: "",
  });

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        if (data && typeof data === "object" && !data.error) {
          setForm((prev) => {
            const next = { ...prev };
            for (const k of Object.keys(next)) {
              if (typeof data[k] === "string") next[k] = data[k];
            }
            return next;
          });
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const updateField = (key: string, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("purpose", "branding");
      fd.append("assetType", "logo");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || "Upload failed");
      updateField("logo_url", data.url);
      toast.success("Logo uploaded!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload logo");
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleTestR2 = async () => {
    setR2Testing(true);
    setR2TestResult(null);
    try {
      const res = await fetch("/api/admin/r2-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: form.r2_account_id,
          bucketName: form.r2_bucket_name,
          accessKeyId: form.r2_access_key_id,
          secretAccessKey: form.r2_secret_access_key,
          publicUrl: form.r2_public_url,
        }),
      });
      const data = await res.json().catch(() => ({ success: false, message: "Invalid server response" }));
      setR2TestResult(data);
      if (data.success && data.publicUrlOk !== false) {
        toast.success("R2 connection verified!");
      } else {
        toast.error(data.message || "R2 connection check failed");
      }
    } catch (err: any) {
      const msg = err?.message || "R2 connection test failed";
      setR2TestResult({ success: false, message: msg });
      toast.error(msg);
    } finally {
      setR2Testing(false);
    }
  };

  const saveSettings = async (markComplete: boolean): Promise<boolean> => {
    setSaving(true);
    try {
      const payload = {
        ...form,
        ...(markComplete ? { portal_setup_completed: "true" } : {}),
      };
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed to save settings (HTTP ${res.status})`);

      if (markComplete) {
        toast.success("Portal setup saved! Launching your newsroom...");
        const idx = typeof window !== "undefined" ? window.location.pathname.indexOf("/admin") : -1;
        const prefix = idx > 0 ? window.location.pathname.slice(0, idx) : "";
        window.location.assign(`${prefix}/admin`);
      } else {
        toast.success("Progress saved");
      }
      return true;
    } catch (err: any) {
      toast.error(err?.message || "Failed to save setup");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    setSaving(true);
    const idx = typeof window !== "undefined" ? window.location.pathname.indexOf("/admin") : -1;
    const prefix = idx > 0 ? window.location.pathname.slice(0, idx) : "";
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ portal_setup_completed: "true" }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || `Could not skip setup (HTTP ${res.status})`);
      }
      window.location.assign(`${prefix}/admin`);
    } catch (err: any) {
      toast.error(err?.message || "Could not complete skip request");
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-500">Loading your portal setup...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-rose-50/30 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Top Banner */}
        <div className="bg-slate-900 text-white rounded-2xl p-6 sm:p-8 shadow-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/20 border border-rose-400/30 text-rose-300 text-xs font-bold mb-3">
              <KeyRound className="w-3.5 h-3.5" />
              First-Time Publisher &amp; BYOK Setup
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Configure Your News Portal &amp; Bring Your Own Keys
            </h1>
            <p className="text-sm text-slate-300 mt-1.5">
              Set up your logo, contact details, Cloudflare R2 storage, OneSignal push, and payment keys in one place.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            disabled={saving}
            className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-700 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <SkipForward className="w-3.5 h-3.5" />
            Skip for now
          </button>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const completed = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`text-left p-3.5 rounded-xl border transition-all ${
                  active
                    ? "bg-white border-[#C41E3A] ring-2 ring-[#C41E3A]/15 shadow-sm"
                    : completed
                    ? "bg-emerald-50/70 border-emerald-200"
                    : "bg-white border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold ${
                      active
                        ? "bg-[#C41E3A] text-white"
                        : completed
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {completed ? <CheckCircle2 className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                  </span>
                  <span className="text-[11px] font-bold text-slate-400">Step {s.id}/4</span>
                </div>
                <div className="text-xs font-bold text-slate-900">{s.title}</div>
                <div className="text-[11px] text-slate-500 truncate">{s.subtitle}</div>
              </button>
            );
          })}
        </div>

        {/* Step Card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Brand Identity &amp; Masthead Logo</h2>
                <p className="text-xs text-slate-500 mt-0.5">Customize how your publication appears to readers.</p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Publication Name (English)</label>
                  <input
                    type="text"
                    value={form.site_title}
                    onChange={(e) => updateField("site_title", e.target.value)}
                    placeholder="e.g. ACPS News"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-[#C41E3A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Publication Name (Local / Telugu)</label>
                  <input
                    type="text"
                    value={form.site_title_local}
                    onChange={(e) => updateField("site_title_local", e.target.value)}
                    placeholder="e.g. ఏసీపీఎస్ న్యూస్"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-[#C41E3A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Tagline</label>
                  <input
                    type="text"
                    value={form.site_tagline}
                    onChange={(e) => updateField("site_tagline", e.target.value)}
                    placeholder="Fast & Unbiased Regional News"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-[#C41E3A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Primary Brand Color</label>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="color"
                      value={form.brand_color || "#C41E3A"}
                      onChange={(e) => updateField("brand_color", e.target.value)}
                      className="h-10 w-14 rounded border border-slate-300 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={form.brand_color}
                      onChange={(e) => updateField("brand_color", e.target.value)}
                      className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                    />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Header Logo URL or Upload</label>
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      type="text"
                      value={form.logo_url}
                      onChange={(e) => updateField("logo_url", e.target.value)}
                      placeholder="https://... or upload an image"
                      className="flex-1 min-w-[240px] px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                    />
                    <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer hover:bg-slate-800">
                      <UploadCloud className="w-4 h-4" />
                      {uploadingLogo ? "Uploading..." : "Upload Logo"}
                      <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                    </label>
                  </div>
                  {form.logo_url && (
                    <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 inline-block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={form.logo_url} alt="Logo preview" className="h-10 object-contain" />
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Homepage Layout Template</label>
                  <select
                    value={form.homepage_layout}
                    onChange={(e) => updateField("homepage_layout", e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="broadsheet">Classic Broadsheet (Default)</option>
                    <option value="digital_first">Digital First</option>
                    <option value="video_hub">Video Hub</option>
                    <option value="magazine">Magazine</option>
                    <option value="hyperlocal">Hyperlocal</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Favicon URL</label>
                  <input
                    type="text"
                    value={form.favicon_url}
                    onChange={(e) => updateField("favicon_url", e.target.value)}
                    placeholder="https://.../favicon.png"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Contact &amp; Newsroom Legal Details</h2>
                <p className="text-xs text-slate-500 mt-0.5">Shown in your footer, contact page, and Google News E-E-A-T pages.</p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Contact Email</label>
                  <input
                    type="email"
                    value={form.contact_email}
                    onChange={(e) => updateField("contact_email", e.target.value)}
                    placeholder="contact@yournews.in"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Contact Phone / WhatsApp</label>
                  <input
                    type="text"
                    value={form.contact_phone}
                    onChange={(e) => updateField("contact_phone", e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Editorial Desk Email</label>
                  <input
                    type="email"
                    value={form.editorial_email}
                    onChange={(e) => updateField("editorial_email", e.target.value)}
                    placeholder="editor@yournews.in"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Grievance Officer Email</label>
                  <input
                    type="email"
                    value={form.grievance_email}
                    onChange={(e) => updateField("grievance_email", e.target.value)}
                    placeholder="grievance@yournews.in"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Legal Entity / Publisher Name</label>
                  <input
                    type="text"
                    value={form.publisher_legal_name}
                    onChange={(e) => updateField("publisher_legal_name", e.target.value)}
                    placeholder="e.g. ACPS Media Network Pvt Ltd"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Newsroom Office Address</label>
                  <input
                    type="text"
                    value={form.contact_address}
                    onChange={(e) => updateField("contact_address", e.target.value)}
                    placeholder="Door No, Street, City, State, PIN"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Cloudflare R2 Storage (BYOK)</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Connect your own Cloudflare R2 bucket so all images &amp; ePaper PDFs stay in your own cloud storage. Leave blank to use shared platform storage.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Cloudflare Account ID</label>
                  <input
                    type="text"
                    value={form.r2_account_id}
                    onChange={(e) => updateField("r2_account_id", e.target.value)}
                    placeholder="32-char Cloudflare Account ID"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">R2 Bucket Name</label>
                  <input
                    type="text"
                    value={form.r2_bucket_name}
                    onChange={(e) => updateField("r2_bucket_name", e.target.value)}
                    placeholder="e.g. my-news-media"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">R2 Access Key ID</label>
                  <input
                    type="text"
                    value={form.r2_access_key_id}
                    onChange={(e) => updateField("r2_access_key_id", e.target.value)}
                    placeholder="S3 Access Key ID"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">R2 Secret Access Key</label>
                  <input
                    type="password"
                    value={form.r2_secret_access_key}
                    onChange={(e) => updateField("r2_secret_access_key", e.target.value)}
                    placeholder="••••••••••••••••"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">R2 Public CDN URL</label>
                  <input
                    type="text"
                    value={form.r2_public_url}
                    onChange={(e) => updateField("r2_public_url", e.target.value)}
                    placeholder="https://media.yourdomain.in"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                  />
                </div>
              </div>

              {/* R2 Connection Tester */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900">Verify Cloudflare R2 Upload &amp; Public CDN</div>
                    <div className="text-[11px] text-slate-500">
                      Runs a real SigV4 test upload, checks Public CDN URL reachability, and deletes the test object automatically.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleTestR2}
                    disabled={r2Testing || saving}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    {r2Testing ? "Testing R2..." : "Test R2 Connection"}
                  </button>
                </div>
                {r2TestResult && (
                  <div
                    className={`rounded-lg border p-3 text-xs space-y-1 ${
                      r2TestResult.success && r2TestResult.publicUrlOk !== false
                        ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                        : r2TestResult.success
                        ? "bg-amber-50 border-amber-200 text-amber-900"
                        : "bg-rose-50 border-rose-200 text-rose-900"
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>
                        {r2TestResult.success && r2TestResult.publicUrlOk !== false
                          ? "● R2 Bucket & CDN Operational"
                          : r2TestResult.success
                          ? "● R2 Write Passed (Public CDN Warning)"
                          : "● R2 Connection Failed"}
                      </span>
                      {r2TestResult.latencyMs !== undefined && (
                        <span className="font-mono text-[11px]">{r2TestResult.latencyMs}ms</span>
                      )}
                    </div>
                    <p>{r2TestResult.message}</p>
                    {r2TestResult.hint && <p className="opacity-85">Hint: {r2TestResult.hint}</p>}
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">OneSignal Push, Monetization &amp; AI (BYOK)</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Connect your own OneSignal, AdSense, Analytics, Razorpay, and Gemini AI keys.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">OneSignal App ID</label>
                  <input
                    type="text"
                    value={form.onesignal_app_id}
                    onChange={(e) => updateField("onesignal_app_id", e.target.value)}
                    placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">OneSignal REST API Key</label>
                  <input
                    type="password"
                    value={form.onesignal_api_key}
                    onChange={(e) => updateField("onesignal_api_key", e.target.value)}
                    placeholder="••••••••••••••••"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Google AdSense Publisher ID</label>
                  <input
                    type="text"
                    value={form.google_adsense_client}
                    onChange={(e) => updateField("google_adsense_client", e.target.value)}
                    placeholder="ca-pub-xxxxxxxxxxxxxxxx"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Google Analytics (GA4) ID</label>
                  <input
                    type="text"
                    value={form.google_analytics_id}
                    onChange={(e) => updateField("google_analytics_id", e.target.value)}
                    placeholder="G-XXXXXXXXXX"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Razorpay Key ID (BYOK)</label>
                  <input
                    type="text"
                    value={form.razorpay_key_id}
                    onChange={(e) => updateField("razorpay_key_id", e.target.value)}
                    placeholder="rzp_live_..."
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Razorpay Key Secret</label>
                  <input
                    type="password"
                    value={form.razorpay_key_secret}
                    onChange={(e) => updateField("razorpay_key_secret", e.target.value)}
                    placeholder="••••••••••••••••"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Gemini AI API Key (For AI Headlines &amp; Summaries)</label>
                  <input
                    type="password"
                    value={form.gemini_api_key}
                    onChange={(e) => updateField("gemini_api_key", e.target.value)}
                    placeholder="AIzaSy..."
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStep((s) => (s > 1 ? ((s - 1) as StepId) : s))}
              disabled={step === 1 || saving}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>

            <div className="flex items-center gap-3">
              {step < 4 ? (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await saveSettings(false);
                    if (ok) setStep((s) => (s < 4 ? ((s + 1) as StepId) : s));
                  }}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#C41E3A] hover:bg-[#a6172f] text-white text-sm font-bold shadow-sm disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save & Next"} <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => saveSettings(true)}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm disabled:opacity-50"
                >
                  <Rocket className="w-4 h-4" />
                  {saving ? "Launching..." : "Finish Setup & Launch CMS"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
