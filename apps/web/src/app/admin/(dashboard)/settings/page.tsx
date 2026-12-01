"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { TemplateSelector } from "@/components/template-selector";
import { useTenantPaths } from "@/lib/use-tenant-paths";

type SettingTab = "all" | "branding" | "domain" | "live-tv" | "adsense" | "editorial" | "integrations";

const SETTINGS_TABS: { id: SettingTab; label: string; icon: string }[] = [
  { id: "all", label: "All Settings", icon: "⚙️" },
  { id: "branding", label: "Branding & Layout", icon: "🎨" },
  { id: "domain", label: "Domain & R2", icon: "🌐" },
  { id: "live-tv", label: "Live TV", icon: "📺" },
  { id: "adsense", label: "AdSense & SEO", icon: "💰" },
  { id: "editorial", label: "Editorial & Legal", icon: "🏛️" },
  { id: "integrations", label: "APIs & Social", icon: "🤖" },
];

type SettingField = {
  key: string;
  label: string;
  type: string;
  placeholder?: string;
  options?: string[];
};

const sections: { title: string; tab: Exclude<SettingTab, "all">; icon: string; fields: SettingField[] }[] = [
  {
    title: "Custom Domain & Cloudflare SSL",
    tab: "domain",
    icon: "🌐",
    fields: [
      { key: "custom_domain", label: "Custom Domain Name", type: "text", placeholder: "e.g. xyznews.in or news.xyz.com" },
      { key: "cname_instructions", label: "DNS CNAME Target (Copy to your Domain DNS)", type: "text", placeholder: "cname.newslinks.in (Host: @ or www)" },
      { key: "custom_domain_status", label: "Domain Status (managed via Cloudflare for SaaS)", type: "text", placeholder: "Active or Pending DNS verification" },
    ],
  },
  {
    title: "Cloudflare R2 Storage (BYOK - Bring Your Own Storage)",
    tab: "domain",
    icon: "☁️",
    fields: [
      { key: "r2_bucket_name", label: "Custom R2 Bucket Name", type: "text", placeholder: "e.g. acps-media-bucket (Leave blank to use platform storage)" },
      { key: "r2_account_id", label: "Cloudflare Account ID", type: "text", placeholder: "e.g. 8b9f023... (From Cloudflare R2 dashboard)" },
      { key: "r2_access_key_id", label: "R2 Access Key ID", type: "text", placeholder: "e.g. 6c34... (API Token S3 Credential)" },
      { key: "r2_secret_access_key", label: "R2 Secret Access Key", type: "password", placeholder: "••••••••••••••••" },
      { key: "r2_public_url", label: "R2 Public CDN Domain / URL", type: "text", placeholder: "e.g. https://media.xyznews.in" },
    ],
  },
  {
    title: "Payment Gateway (Razorpay BYOK)",
    tab: "integrations",
    icon: "💳",
    fields: [
      { key: "razorpay_key_id", label: "Razorpay Key ID", type: "text", placeholder: "rzp_live_... (Your merchant key)" },
      { key: "razorpay_key_secret", label: "Razorpay Key Secret", type: "password", placeholder: "••••••••••••••••" },
    ],
  },
  {
    title: "Branding",
    tab: "branding",
    icon: "🎨",
    fields: [
      { key: "site_title", label: "Publication Name (English)", type: "text", placeholder: "e.g. Daily Chronicle" },
      { key: "site_title_local", label: "Publication Name (Telugu)", type: "text", placeholder: "e.g. డైలీ క్రానికల్" },
      { key: "site_tagline", label: "Site Tagline (English)", type: "text", placeholder: "e.g. Digital News Today - Fast & Unbiased" },
      { key: "site_tagline_local", label: "Site Tagline (Telugu)", type: "text", placeholder: "e.g. తాజా వార్తలు ఎప్పటికప్పుడు" },
      { key: "site_description", label: "Site Description (SEO Meta)", type: "textarea", placeholder: "Comprehensive Telugu news portal covering politics, cinema, sports, business..." },
      { key: "brand_color", label: "Primary Brand Color", type: "color" },
      { key: "brand_color_dark", label: "Dark / Accent Color", type: "color" },
      { key: "logo_url", label: "Header Logo (Light / Colored)", type: "text", placeholder: "https://... or upload" },
      { key: "footer_logo_url", label: "Footer Logo (Dark Background / Transparent)", type: "text", placeholder: "https://... or upload" },
      { key: "favicon_url", label: "Favicon / Browser Tab Icon (.png, .ico)", type: "text", placeholder: "https://... or upload" },
      { key: "og_image_url", label: "Social Share Card (OpenGraph 1200x630)", type: "text", placeholder: "https://... or upload" },
    ],
  },
  {
    title: "Homepage Layout",
    tab: "branding",
    icon: "🏠",
    fields: [
      { key: "homepage_layout", label: "Active Layout Preset ID", type: "select", options: ["broadsheet", "digital_first", "video_hub", "magazine", "hyperlocal", "custom"] },
      { key: "slider_count", label: "Slider Articles Count", type: "number", placeholder: "6" },
      { key: "ticker_speed", label: "News Ticker Speed (seconds - higher = slower & readable)", type: "number", placeholder: "85 (recommended: 75-120)" },
    ],
  },
  {
    title: "Live TV & 24x7 Broadcast",
    tab: "live-tv",
    icon: "📺",
    fields: [
      { key: "live_tv_enabled", label: "Live TV Enabled (Show in Header & Player)", type: "select", options: ["true", "false"] },
      { key: "live_tv_youtube_id", label: "YouTube Video ID or Stream URL", type: "text", placeholder: "e.g. 5qap5aO4i9A or https://youtube.com/watch?v=..." },
      { key: "live_tv_title", label: "Live Stream Display Title", type: "text", placeholder: "ప్రత్యక్ష ప్రసారం | 24x7 Live TV" },
    ],
  },
  {
    title: "Contact Information",
    tab: "editorial",
    icon: "📞",
    fields: [
      { key: "contact_email", label: "Contact / General Email", type: "text", placeholder: "contact@yourdomain.com" },
      { key: "contact_phone", label: "Contact Phone", type: "text", placeholder: "+91 ..." },
      { key: "contact_address", label: "Office Address", type: "text", placeholder: "Hyderabad / Amaravati" },
      { key: "editorial_email", label: "Editorial Desk Email", type: "text", placeholder: "editor@yourdomain.com" },
      { key: "grievance_email", label: "Grievance Redressal Officer Email", type: "text", placeholder: "grievance@yourdomain.com" },
      { key: "news_tips_email", label: "News Tips / Story Leads Email", type: "text", placeholder: "tips@yourdomain.com" },
      { key: "ads_email", label: "Advertising & Business Email", type: "text", placeholder: "ads@yourdomain.com" },
    ],
  },
  {
    // Publisher identity shown in the site footer and institutional pages.
    title: "Publisher & Legal",
    tab: "editorial",
    icon: "🏛️",
    fields: [
      { key: "publisher_legal_name", label: "Legal Entity Name", type: "text", placeholder: "e.g. Media Network Private Limited" },
      { key: "publisher_brand_name", label: "Publication Brand Name", type: "text", placeholder: "e.g. Daily Chronicle" },
      { key: "publisher_cin", label: "Corporate Identification Number (CIN)", type: "text", placeholder: "e.g. U58130AP2026PTC127049" },
      { key: "publisher_rni", label: "RNI Registration No.", type: "text", placeholder: "Leave blank until issued" },
      { key: "publisher_gst", label: "GSTIN", type: "text", placeholder: "Leave blank until issued" },
      { key: "coverage_area", label: "Coverage Area (Telugu/English)", type: "text", placeholder: "e.g. ప్రాంతీయ, జాతీయ మరియు అంతర్జాతీయ సమగ్ర వార్తలు" },
      { key: "footer_about", label: "Footer 'About' paragraph (English)", type: "textarea", placeholder: "Overrides the built-in description" },
      { key: "android_app_url", label: "Android App URL", type: "text", placeholder: "Play Store link (footer hides this until set)" },
      { key: "ios_app_url", label: "iPhone App URL", type: "text", placeholder: "App Store link (footer hides this until set)" },
      { key: "developer_name", label: "Agency / Developer Credit", type: "text", placeholder: "LumioVex" },
      { key: "developer_url", label: "Developer Website URL", type: "text", placeholder: "https://lumiovex.com" },
    ],
  },
  {
    title: "Legal & Policy Pages Content (Custom Overrides)",
    tab: "editorial",
    icon: "📜",
    fields: [
      { key: "page_editorial_standards", label: "Editorial Standards Page Content (/editorial-standards)", type: "textarea", placeholder: "Custom markdown/text to override /editorial-standards (Leave blank for default)..." },
      { key: "page_ethics_policy", label: "Code of Ethics Page Content (/ethics-policy)", type: "textarea", placeholder: "Custom markdown/text to override /ethics-policy (Leave blank for default)..." },
      { key: "page_corrections_policy", label: "Corrections Policy Page Content (/corrections-policy)", type: "textarea", placeholder: "Custom markdown/text to override /corrections-policy (Leave blank for default)..." },
      { key: "page_feedback_policy", label: "Feedback Policy Page Content (/feedback-policy)", type: "textarea", placeholder: "Custom markdown/text to override /feedback-policy (Leave blank for default)..." },
      { key: "page_diversity_policy", label: "Diversity Policy Page Content (/diversity-policy)", type: "textarea", placeholder: "Custom markdown/text to override /diversity-policy (Leave blank for default)..." },
      { key: "page_ownership", label: "Ownership & Funding Page Content (/ownership)", type: "textarea", placeholder: "Custom markdown/text to override /ownership (Leave blank for default)..." },
      { key: "page_mission", label: "Mission Statement Page Content (/mission)", type: "textarea", placeholder: "Custom markdown/text to override /mission (Leave blank for default)..." },
      { key: "page_contact", label: "Contact Page Custom Intro Content (/contact)", type: "textarea", placeholder: "Custom text to display above contact cards on /contact..." },
      { key: "page_privacy", label: "Privacy Policy Page Content (/privacy)", type: "textarea", placeholder: "Custom markdown/text to override /privacy (Leave blank for default)..." },
      { key: "page_terms", label: "Terms of Service Page Content (/terms)", type: "textarea", placeholder: "Custom markdown/text to override /terms (Leave blank for default)..." },
      { key: "page_refund_policy", label: "Cancellation & Refund Policy (/refund-policy - Razorpay required)", type: "textarea", placeholder: "Custom cancellation & refund policy (Leave blank for default)..." },
      { key: "page_shipping_policy", label: "Shipping & Digital Delivery Policy (/shipping-policy - Razorpay required)", type: "textarea", placeholder: "Custom delivery policy (Leave blank for default)..." },
    ],
  },
  {
    title: "Social Media URLs",
    tab: "editorial",
    icon: "🌐",
    fields: [
      { key: "facebook_url", label: "Facebook Page", type: "text", placeholder: "https://facebook.com/..." },
      { key: "twitter_url", label: "Twitter / X", type: "text", placeholder: "https://x.com/..." },
      { key: "youtube_url", label: "YouTube Channel", type: "text", placeholder: "https://youtube.com/..." },
      { key: "instagram_url", label: "Instagram", type: "text", placeholder: "https://instagram.com/..." },
      { key: "whatsapp_number", label: "WhatsApp Number", type: "text", placeholder: "919876543210" },
      { key: "telegram_url", label: "Telegram Channel", type: "text", placeholder: "https://t.me/..." },
      { key: "pinterest_url", label: "Pinterest", type: "text", placeholder: "https://pinterest.com/..." },
    ],
  },
  {
    title: "SEO & Analytics",
    tab: "adsense",
    icon: "📊",
    fields: [
      { key: "google_site_verification", label: "Google Search Console Verification", type: "text", placeholder: "HTML tag content or code from Search Console" },
      { key: "google_analytics_id", label: "Google Analytics ID", type: "text", placeholder: "G-XXXXXXXXXX" },
      { key: "google_adsense_id", label: "Google AdSense Publisher ID", type: "text", placeholder: "ca-pub-XXXXXXXXXX" },
      // The AdSense loader costs ~195 KB of third-party JS on every page and
      // shows nothing until the account is approved. Set to "true" when
      // submitting for review (Google must see the tag live) and leave it on.
      { key: "adsense_enabled", label: "Load AdSense script? (true/false)", type: "text", placeholder: "false until approved - script costs ~195 KB" },
      { key: "google_tag_manager_id", label: "Google Tag Manager ID", type: "text", placeholder: "GTM-XXXXXXX" },
      { key: "meta_keywords", label: "Default Meta Keywords", type: "text", placeholder: "Telugu news, regional news, breaking news, ePaper..." },
      { key: "onesignal_app_id", label: "OneSignal App ID", type: "text", placeholder: "From onesignal.com dashboard" },
      // Spec #4 A4 (#195) - new SEO/analytics provider IDs.
      { key: "bing_webmaster_id", label: "Bing Webmaster verification", type: "text", placeholder: "msvalidate.01 content (no quotes)" },
      { key: "clarity_project_id", label: "Microsoft Clarity Project ID", type: "text", placeholder: "From clarity.microsoft.com" },
      { key: "sentry_dsn_web", label: "Sentry DSN - apps/web", type: "password", placeholder: "https://...@o0.ingest.sentry.io/0" },
      { key: "sentry_dsn_admin", label: "Sentry DSN - apps/admin", type: "password", placeholder: "https://...@o0.ingest.sentry.io/0" },
      { key: "indexnow_key", label: "IndexNow API key (Bing/Yandex/Naver)", type: "text", placeholder: "32-char hex; saved to /.well-known/<key>.txt" },
      { key: "google_news_publisher_id", label: "Google News Publisher Center publication id", type: "text", placeholder: "From publishercenter.google.com" },
    ],
  },
  {
    title: "Google AdSense Slot IDs",
    tab: "adsense",
    icon: "💰",
    fields: [
      { key: "adsense_slot_header", label: "Header Leaderboard (728x90)", type: "text", placeholder: "1234567890" },
      { key: "adsense_slot_banner_mid", label: "Below Slider Banner", type: "text", placeholder: "1234567890" },
      { key: "adsense_slot_sidebar", label: "Sidebar Rectangle (300x250)", type: "text", placeholder: "1234567890" },
      { key: "adsense_slot_sidebar_sticky", label: "Sidebar Sticky (300x600)", type: "text", placeholder: "1234567890" },
      { key: "adsense_slot_in_feed", label: "In-Feed (between sections)", type: "text", placeholder: "1234567890" },
      { key: "adsense_slot_in_article", label: "In-Article", type: "text", placeholder: "1234567890" },
      { key: "adsense_slot_mobile_anchor", label: "Mobile Anchor (sticky bottom)", type: "text", placeholder: "1234567890" },
    ],
  },
  {
    title: "AI & External News API Keys",
    tab: "integrations",
    icon: "🤖",
    fields: [
      { key: "gemini_api_key", label: "Google Gemini AI API Key", type: "password", placeholder: "AIzaSy... (Used for AI Rewriting & News Summaries)" },
      { key: "news_api_key", label: "NewsData.io / NewsAPI Key", type: "password", placeholder: "pub_... or api key (Used for Auto-Fetch News Feed)" },
      { key: "openai_api_key", label: "OpenAI API Key (Optional)", type: "password", placeholder: "sk-proj-... (Alternative AI model)" },
      { key: "youtube_api_key", label: "YouTube Data API v3 Key", type: "password", placeholder: "From Google Cloud Console" },
    ],
  },
  {
    title: "Cricket Live Scores & Sports API",
    tab: "integrations",
    icon: "🏏",
    fields: [
      { key: "cricket_enabled", label: "Enable Cricket Live Scores", type: "select", options: ["false", "true"] },
      { key: "cricket_api_provider", label: "Cricket API Provider", type: "select", options: ["cricapi", "rapidapi", "cricinfo"] },
      { key: "cricket_api_key", label: "Cricket API Key (CricAPI / RapidAPI)", type: "password", placeholder: "e.g. cricapi.com key or RapidAPI key" },
      { key: "cricket_show_in_ticker", label: "Show in Top Header Ticker", type: "select", options: ["true", "false"] },
      { key: "cricket_show_widget", label: "Show Cricket Score Widget in Sidebar", type: "select", options: ["true", "false"] },
      { key: "cricket_refresh_seconds", label: "Score Refresh Interval (Seconds)", type: "select", options: ["30", "60", "120", "300"] },
    ],
  },
  {
    title: "Social Media API Keys (for auto-posting)",
    tab: "integrations",
    icon: "🔑",
    fields: [
      { key: "telegram_bot_token", label: "Telegram Bot Token", type: "password", placeholder: "From @BotFather" },
      { key: "telegram_channel_id", label: "Telegram Channel ID", type: "text", placeholder: "@channelname or -100..." },
      { key: "twitter_api_key", label: "Twitter API Key", type: "password", placeholder: "From developer.x.com" },
      { key: "twitter_api_secret", label: "Twitter API Secret", type: "password", placeholder: "" },
      { key: "twitter_access_token", label: "Twitter Access Token", type: "password", placeholder: "" },
      { key: "twitter_access_secret", label: "Twitter Access Secret", type: "password", placeholder: "" },
      { key: "facebook_page_id", label: "Facebook Page ID", type: "text", placeholder: "" },
      { key: "facebook_page_token", label: "Facebook Page Token", type: "password", placeholder: "Long-lived token" },
      { key: "linkedin_access_token", label: "LinkedIn Access Token", type: "password", placeholder: "" },
      { key: "linkedin_org_id", label: "LinkedIn Organization ID", type: "text", placeholder: "" },
    ],
  },
];

function SettingsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { adminHref } = useTenantPaths();

  const rawTab = (searchParams.get("tab") || "all") as SettingTab;
  const activeTab: SettingTab = SETTINGS_TABS.some((t) => t.id === rawTab) ? rawTab : "all";

  const [settings, setSettings] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [cricketTesting, setCricketTesting] = useState(false);
  const [cricketTestResult, setCricketTestResult] = useState<any>(null);
  const [r2Testing, setR2Testing] = useState(false);
  const [r2TestResult, setR2TestResult] = useState<any>(null);
  const [domainTesting, setDomainTesting] = useState(false);
  const [domainTestResult, setDomainTestResult] = useState<any>(null);

  const selectTab = (tab: SettingTab) => {
    const base = adminHref("/admin/settings");
    router.replace(tab === "all" ? base : `${base}?tab=${tab}`, { scroll: false });
  };

  const handleVerifyDomain = async () => {
    setDomainTesting(true);
    setDomainTestResult(null);
    try {
      const res = await fetch("/api/admin/domain-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: settings.custom_domain }),
      });
      const data = await res.json();
      setDomainTestResult(data);
      if (data.success) {
        setSettings((prev) => ({
          ...prev,
          custom_domain: data.domain || prev.custom_domain,
          custom_domain_status: data.verified ? "Active (DNS Verified)" : "Pending DNS verification",
        }));
      }
    } catch (err: any) {
      setDomainTestResult({ success: false, message: err?.message || "Domain verification failed" });
    } finally {
      setDomainTesting(false);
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
          accountId: settings.r2_account_id,
          bucketName: settings.r2_bucket_name,
          accessKeyId: settings.r2_access_key_id,
          secretAccessKey: settings.r2_secret_access_key,
          publicUrl: settings.r2_public_url,
        }),
      });
      const data = await res.json();
      setR2TestResult(data);
    } catch (err: any) {
      setR2TestResult({ success: false, message: err?.message || "Connection failed" });
    } finally {
      setR2Testing(false);
    }
  };

  const handleTestCricket = async () => {
    setCricketTesting(true);
    setCricketTestResult(null);
    try {
      const res = await fetch("/api/admin/cricket/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: settings.cricket_api_key,
          provider: settings.cricket_api_provider || "cricapi",
        }),
      });
      const data = await res.json();
      setCricketTestResult(data);
    } catch (err: any) {
      setCricketTestResult({ success: false, message: err?.message || "Connection failed" });
    } finally {
      setCricketTesting(false);
    }
  };

  useEffect(() => {
    fetch("/api/settings")
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data?.error || "Failed to load settings");
        return data;
      })
      .then((data) => {
        if (data && typeof data === "object" && !Array.isArray(data)) {
          setSettings(data);
        }
      })
      .catch((err: any) => {
        setSaveError(err?.message || "Could not load site settings");
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `Failed to save settings (${res.status})`);
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err: any) {
      setSaveError(err?.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const update = (key: string, value: string) => setSettings((prev) => ({ ...prev, [key]: value }));

  const visibleSections =
    activeTab === "all" ? sections : sections.filter((section) => section.tab === activeTab);

  if (loading) return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f3f4f6" }}>
      <main className="admin-main" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
        <p style={{ color: "#888" }}>Loading settings...</p>
      </main>
    </div>
  );

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f3f4f6" }}>
      <main className="admin-main">
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 24, position: "sticky", top: 0, background: "#f3f4f6", zIndex: 10, padding: "8px 0" }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: "#111" }}>Site Settings</h1>
            <p style={{ fontSize: 13, color: "#888", marginTop: 4 }}>Configure your newspaper portal - all changes apply to frontend</p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {saved && <span style={{ fontSize: 13, color: "#16a34a", fontWeight: 600, background: "#dcfce7", padding: "4px 12px", borderRadius: 6 }}>Saved!</span>}
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                if (!confirm("Clean all existing article headlines and summaries to strip provider suffixes (e.g. - TV9 Telugu, - Eenadu)?")) return;
                try {
                  const res = await fetch("/api/admin/clean-db-headlines", { method: "POST" });
                  const d = await res.json();
                  alert(d.message || `Cleaned ${d.updated || 0} articles.`);
                } catch (e: any) {
                  alert("Error: " + e.message);
                }
              }}
              className="border-gray-300 font-semibold text-gray-700 bg-white hover:bg-gray-50 text-xs px-3"
            >
              🧹 Sanitize Existing News Titles
            </Button>
            <Button onClick={handleSave} disabled={saving} className="bg-[#FF2C2C] px-7 font-bold text-white shadow-md hover:bg-[#e02525]">
              {saving ? "Saving..." : "Save All Settings"}
            </Button>
          </div>
        </div>

        {/* Save error alert */}
        {saveError && (
          <div style={{ background: "#fef2f2", border: "1px solid #fecaca", color: "#991b1b", borderRadius: 10, padding: "12px 16px", marginBottom: 16, fontSize: 13, fontWeight: 600 }}>
            {saveError}
          </div>
        )}

        {/* Settings Tab Navigation (matches Sidebar ?tab= deep links) */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>
          {SETTINGS_TABS.map((t) => {
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => selectTab(t.id)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "8px 14px",
                  borderRadius: 10,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                  border: isActive ? "1px solid #0f172a" : "1px solid #e2e8f0",
                  background: isActive ? "#0f172a" : "#ffffff",
                  color: isActive ? "#ffffff" : "#475569",
                }}
              >
                <span>{t.icon}</span>
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* SaaS Subscription & License Quick Card */}
        {activeTab === "all" && (
          <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 12, padding: "16px 20px", marginBottom: 16, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: 24 }}>💳</span>
              <div>
                <h3 style={{ fontSize: 14, fontWeight: 700, color: "#0f172a", margin: 0 }}>SaaS Subscription & Plan Entitlements</h3>
                <p style={{ fontSize: 12, color: "#64748b", margin: "2px 0 0" }}>Check active plan, renew before expiration, pay via Razorpay, or review feature locks.</p>
              </div>
            </div>
            <Link
              href={adminHref("/admin/subscription")}
              style={{ fontSize: 12, fontWeight: 700, background: "#0f172a", color: "#fff", padding: "8px 14px", borderRadius: 8, textDecoration: "none", whiteSpace: "nowrap" }}
            >
              Manage Subscription &rarr;
            </Link>
          </div>
        )}

        {/* Settings Sections */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {visibleSections.map((section) => (
            <div key={section.title} style={{ background: "#fff", borderRadius: 12, boxShadow: "0 1px 3px rgba(0,0,0,0.06)", overflow: "hidden" }}>
              {/* Section Header */}
              <div style={{ padding: "14px 20px", borderBottom: "1px solid #f3f4f6", display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontSize: 18 }}>{section.icon}</span>
                <h2 style={{ fontSize: 15, fontWeight: 700, color: "#111" }}>{section.title}</h2>
              </div>
              {/* Fields */}
              <div className="admin-form-grid" style={{ padding: 20, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                {section.title === "Homepage Layout" && (
                  <div style={{ gridColumn: "1 / -1", marginBottom: 12 }}>
                    <label style={{ display: "block", fontSize: 13, fontWeight: 700, color: "#111", marginBottom: 8 }}>
                      Newsroom Layout & Template Preset (Click to activate)
                    </label>
                    <TemplateSelector
                      selectedId={settings.theme_template || settings.homepage_layout || "broadsheet"}
                      onSelect={(id) => {
                        update("theme_template", id);
                        update("homepage_layout", id);
                      }}
                      dark={false}
                    />
                  </div>
                )}
                {section.fields.map((f) => (
                  <div key={f.key} style={f.type === "textarea" || (f.type === "text" && f.key.includes("description")) ? { gridColumn: "1 / -1" } : {}}>
                    <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#555", marginBottom: 4 }}>{f.label}</label>
                    {f.type === "color" ? (
                      <div style={{ display: "flex", gap: 8 }}>
                        <input type="color" value={settings[f.key] || "#FF2C2C"} onChange={(e) => update(f.key, e.target.value)}
                          style={{ width: 44, height: 38, border: "1px solid #e5e7eb", borderRadius: 8, cursor: "pointer", padding: 2 }} />
                        <input type="text" value={settings[f.key] || ""} onChange={(e) => update(f.key, e.target.value)}
                          style={{ flex: 1, border: "1px solid #e5e7eb", borderRadius: 8, padding: "8px 12px", fontSize: 13, fontFamily: "monospace", outline: "none", boxSizing: "border-box" }} />
                      </div>
                    ) : f.type === "select" ? (
                      <select value={settings[f.key] || f.options?.[0] || ""} onChange={(e) => update(f.key, e.target.value)}
                        style={{ width: "100%", border: "1px solid #e5e7eb", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none", boxSizing: "border-box", background: "#fff" }}>
                        {f.options?.map((o) => <option key={o} value={o}>{o.charAt(0).toUpperCase() + o.slice(1)}</option>)}
                      </select>
                    ) : f.type === "textarea" ? (
                      <textarea
                        value={settings[f.key] || ""}
                        onChange={(e) => update(f.key, e.target.value)}
                        placeholder={f.placeholder || ""}
                        rows={5}
                        style={{ width: "100%", border: "1px solid #e5e7eb", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none", boxSizing: "border-box", fontFamily: "inherit", resize: "vertical" }}
                      />
                    ) : f.type === "password" ? (
                      <input
                        type="password"
                        value={settings[f.key] || ""}
                        onChange={(e) => update(f.key, e.target.value)}
                        placeholder={f.placeholder || ""}
                        style={{ width: "100%", border: "1px solid #e5e7eb", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none", boxSizing: "border-box", fontFamily: "monospace" }}
                      />
                    ) : f.key === "logo_url" || f.key === "favicon_url" || f.key === "footer_logo_url" || f.key === "og_image_url" ? (
                      <div>
                        <div style={{ display: "flex", gap: 8 }}>
                          <input
                            type="text"
                            value={settings[f.key] || ""}
                            onChange={(e) => update(f.key, e.target.value)}
                            placeholder={f.placeholder || ""}
                            style={{ flex: 1, border: "1px solid #e5e7eb", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none", boxSizing: "border-box" }}
                          />
                          <label
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              padding: "0 14px",
                              background: "#f3f4f6",
                              border: "1px solid #d1d5db",
                              borderRadius: 8,
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: "pointer",
                              color: "#374151",
                              whiteSpace: "nowrap",
                            }}
                          >
                            <span>Upload</span>
                            <input
                              type="file"
                              accept={f.key === "favicon_url" ? ".ico,image/png,image/svg+xml,image/webp,image/x-icon" : "image/*"}
                              style={{ display: "none" }}
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const formData = new FormData();
                                formData.append("file", file);
                                formData.append("purpose", f.key === "og_image_url" ? "media" : "branding");
                                formData.append("assetType", f.key);
                                try {
                                  const res = await fetch("/api/upload", { method: "POST", body: formData });
                                  const d = await res.json();
                                  if (res.ok && d.url) {
                                    update(f.key, d.url);
                                  } else {
                                    alert(d.error || "Upload failed");
                                  }
                                } catch (err: any) {
                                  alert("Upload failed: " + err.message);
                                }
                              }}
                            />
                          </label>
                        </div>
                        {settings[f.key] && (
                          <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 8 }}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={settings[f.key]}
                              alt="Preview"
                              style={{ maxHeight: 28, maxWidth: 64, objectFit: "contain", borderRadius: 4, background: "#f8fafc", border: "1px solid #e2e8f0", padding: 2 }}
                            />
                            <span style={{ fontSize: 11, color: "#16a34a", fontWeight: 500 }}>Ready</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <input
                        type={f.type === "number" ? "number" : "text"}
                        value={settings[f.key] || ""}
                        onChange={(e) => update(f.key, e.target.value)}
                        placeholder={f.placeholder || ""}
                        style={{ width: "100%", border: "1px solid #e5e7eb", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none", boxSizing: "border-box" }}
                      />
                    )}
                  </div>
                ))}
                {section.title.startsWith("Custom Domain") && (
                  <div style={{ gridColumn: "1 / -1", marginTop: 12, paddingTop: 14, borderTop: "1px dashed #e5e7eb" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
                      <div>
                        <p style={{ fontSize: 13, fontWeight: 700, color: "#1f2937", margin: 0 }}>Verify Custom Domain DNS &amp; SSL Routing</p>
                        <p style={{ fontSize: 12, color: "#6b7280", margin: "2px 0 0" }}>Save your custom domain above, point A / CNAME records to NewsLinks, then run DNS check</p>
                      </div>
                      <button
                        type="button"
                        onClick={handleVerifyDomain}
                        disabled={domainTesting || !settings.custom_domain}
                        style={{
                          padding: "8px 16px",
                          borderRadius: 8,
                          background: "#1e293b",
                          color: "#fff",
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: domainTesting || !settings.custom_domain ? "not-allowed" : "pointer",
                          opacity: domainTesting || !settings.custom_domain ? 0.6 : 1,
                          border: "none",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        {domainTesting ? "Checking DNS..." : "🌐 Verify DNS Propagation"}
                      </button>
                    </div>
                    {domainTestResult && (
                      <div
                        style={{
                          marginTop: 12,
                          padding: 12,
                          borderRadius: 8,
                          fontSize: 12,
                          background: domainTestResult.verified ? "#f0fdf4" : domainTestResult.success ? "#fffbeb" : "#fef2f2",
                          border: `1px solid ${domainTestResult.verified ? "#bbf7d0" : domainTestResult.success ? "#fde68a" : "#fecaca"}`,
                          color: domainTestResult.verified ? "#166534" : domainTestResult.success ? "#92400e" : "#991b1b",
                        }}
                      >
                        <p style={{ fontWeight: 700, margin: 0 }}>
                          {domainTestResult.verified
                            ? "● Custom Domain Verified & Ready"
                            : domainTestResult.success
                              ? "● DNS Pending Propagation"
                              : "● Verification Error"}
                        </p>
                        <p style={{ margin: "4px 0 0" }}>{domainTestResult.message || domainTestResult.error}</p>
                      </div>
                    )}
                  </div>
                )}
                {section.title.startsWith("Cloudflare R2 Storage") && (
                  <div style={{ gridColumn: "1 / -1", marginTop: 12, paddingTop: 14, borderTop: "1px dashed #e5e7eb" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
                      <div>
                        <p style={{ fontSize: 13, fontWeight: 700, color: "#1f2937", margin: 0 }}>Verify Cloudflare R2 Storage &amp; Public CDN</p>
                        <p style={{ fontSize: 12, color: "#6b7280", margin: "2px 0 0" }}>Runs a real SigV4 test upload, checks Public CDN reachability, and cleans up automatically</p>
                      </div>
                      <button
                        type="button"
                        onClick={handleTestR2}
                        disabled={r2Testing}
                        style={{
                          padding: "8px 16px",
                          borderRadius: 8,
                          background: "#1e293b",
                          color: "#fff",
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: r2Testing ? "not-allowed" : "pointer",
                          opacity: r2Testing ? 0.6 : 1,
                          border: "none",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        {r2Testing ? "Testing R2..." : "☁️ Test R2 Connection"}
                      </button>
                    </div>
                    {r2TestResult && (
                      <div
                        style={{
                          marginTop: 12,
                          padding: 12,
                          borderRadius: 8,
                          fontSize: 12,
                          background: r2TestResult.success && r2TestResult.publicUrlOk !== false ? "#f0fdf4" : r2TestResult.success ? "#fffbeb" : "#fef2f2",
                          border: `1px solid ${r2TestResult.success && r2TestResult.publicUrlOk !== false ? "#bbf7d0" : r2TestResult.success ? "#fde68a" : "#fecaca"}`,
                          color: r2TestResult.success && r2TestResult.publicUrlOk !== false ? "#166534" : r2TestResult.success ? "#92400e" : "#991b1b",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                          <span style={{ fontWeight: 700 }}>
                            {r2TestResult.success && r2TestResult.publicUrlOk !== false
                              ? "● R2 Bucket & CDN Operational"
                              : r2TestResult.success
                              ? "● R2 Write Passed (Public CDN Warning)"
                              : "● R2 Connection Failed"}
                          </span>
                          {r2TestResult.latencyMs !== undefined && (
                            <span style={{ fontSize: 11, opacity: 0.8 }}>Latency: {r2TestResult.latencyMs}ms</span>
                          )}
                        </div>
                        <p style={{ margin: "4px 0 0" }}>{r2TestResult.message}</p>
                        {r2TestResult.hint && <p style={{ margin: "4px 0 0", opacity: 0.85 }}>Hint: {r2TestResult.hint}</p>}
                      </div>
                    )}
                  </div>
                )}
                {section.title === "Cricket Live Scores & Sports API" && (
                  <div style={{ gridColumn: "1 / -1", marginTop: 12, paddingTop: 14, borderTop: "1px dashed #e5e7eb" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
                      <div>
                        <p style={{ fontSize: 13, fontWeight: 700, color: "#1f2937", margin: 0 }}>Verify Cricket API Connectivity</p>
                        <p style={{ fontSize: 12, color: "#6b7280", margin: "2px 0 0" }}>Test your CricAPI / RapidAPI key against live match feeds</p>
                      </div>
                      <button
                        type="button"
                        onClick={handleTestCricket}
                        disabled={cricketTesting}
                        style={{
                          padding: "8px 16px",
                          borderRadius: 8,
                          background: "#1e293b",
                          color: "#fff",
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: cricketTesting ? "not-allowed" : "pointer",
                          opacity: cricketTesting ? 0.6 : 1,
                          border: "none",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        {cricketTesting ? "Testing API Key..." : "🏏 Test Cricket API Now"}
                      </button>
                    </div>

                    {cricketTestResult && (
                      <div
                        style={{
                          marginTop: 12,
                          padding: 12,
                          borderRadius: 8,
                          fontSize: 12,
                          background: cricketTestResult.success ? "#f0fdf4" : "#fef2f2",
                          border: `1px solid ${cricketTestResult.success ? "#bbf7d0" : "#fecaca"}`,
                          color: cricketTestResult.success ? "#166534" : "#991b1b",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                          <span style={{ fontWeight: 700 }}>
                            {cricketTestResult.success ? "● API Connected & Operational" : "● Connection Alert"}
                          </span>
                          {cricketTestResult.latencyMs && (
                            <span style={{ fontSize: 11, opacity: 0.8 }}>Latency: {cricketTestResult.latencyMs}ms</span>
                          )}
                        </div>
                        <p style={{ margin: "4px 0 0" }}>{cricketTestResult.message}</p>
                        {cricketTestResult.matchesCount > 0 && (
                          <p style={{ margin: "4px 0 0", fontWeight: 600 }}>
                            Current Matches Found: {cricketTestResult.matchesCount}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div style={{ display: "flex", minHeight: "100vh", background: "#f3f4f6" }}>
          <main className="admin-main" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
            <p style={{ color: "#888" }}>Loading settings...</p>
          </main>
        </div>
      }
    >
      <SettingsPageContent />
    </Suspense>
  );
}
