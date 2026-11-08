"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Database,
  ShieldCheck,
  Palette,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  ArrowLeft,
  Lock,
  Eye,
  EyeOff,
  Sparkles,
  UploadCloud,
  Image as ImageIcon,
  Trash2,
  ExternalLink,
  HardDrive,
  Key,
  Building,
  Share2,
  Radio,
  FileCheck,
  Terminal,
  Copy,
  RefreshCw,
  Server,
  Zap,
  Check,
} from "lucide-react";
import { TemplateSelector } from "@/components/template-selector";
import { getTenantConfig } from "@rayalaseema/config";
import { TEMPLATE_PRESETS } from "@/lib/template-presets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";

interface SetupStatus {
  databaseConnected: boolean;
  tablesExist: boolean;
  hasAdmin: boolean;
  setupComplete: boolean;
  databaseHost?: string;
  adminCount?: number;
  error?: string;
  storage?: {
    configured: boolean;
    isR2: boolean;
    isAzure: boolean;
    provider: string;
    bucketName?: string | null;
    publicUrl?: string | null;
    missingR2Vars: string[];
  };
  env?: {
    databaseUrl: boolean;
    databaseUrlMasked?: string | null;
    nextAuthSecret: boolean;
    geminiKey: boolean;
    onesignalConfigured?: boolean;
    adsenseConfigured?: boolean;
  };
}

const STEPS = [
  { id: 1, title: "Database & Cloud", subtitle: "Connect Postgres & R2", icon: Database },
  { id: 2, title: "Super Admin", subtitle: "Master credentials", icon: ShieldCheck },
  { id: 3, title: "Branding", subtitle: "Identity & template", icon: Palette },
  { id: 4, title: "Legal & Contact", subtitle: "E-E-A-T compliance", icon: Building },
  { id: 5, title: "Social Links", subtitle: "Audience channels", icon: Share2 },
  { id: 6, title: "APIs & Ads", subtitle: "AdSense & push", icon: Radio },
  { id: 7, title: "Launch", subtitle: "Go live", icon: FileCheck },
];

async function parseJsonResponse(res: Response): Promise<any> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      `Server returned HTTP ${res.status} ${res.statusText || ""}: ${text.slice(0, 140)}`
    );
  }
}

export default function SetupWizardPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [currentStep, setCurrentStep] = useState<number>(1);
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [uploadingLogo, setUploadingLogo] = useState<boolean>(false);
  const [showManualUrl, setShowManualUrl] = useState<boolean>(false);
  const faviconInputRef = useRef<HTMLInputElement>(null);
  const [uploadingFavicon, setUploadingFavicon] = useState<boolean>(false);
  const [showManualFaviconUrl, setShowManualFaviconUrl] = useState<boolean>(false);
  const [faviconUrl, setFaviconUrl] = useState<string>("");

  // Database Connection State
  const [testDbUrl, setTestDbUrl] = useState<string>("");
  const [activeDbUrl, setActiveDbUrl] = useState<string>("");
  const [testingDb, setTestingDb] = useState<boolean>(false);
  const [dbVerified, setDbVerified] = useState<boolean>(false);

  // Step 2: Admin Account
  const [adminName, setAdminName] = useState<string>("Super Admin");
  const [adminEmail, setAdminEmail] = useState<string>("");
  const [adminPassword, setAdminPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");
  const [adminPhone, setAdminPhone] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);

  const tenant = getTenantConfig();

  // Step 3: Branding
  const [siteTitle, setSiteTitle] = useState<string>(tenant.name || "News Portal");
  const [siteTitleLocal, setSiteTitleLocal] = useState<string>(tenant.nameLocal || "వార్తా పోర్టల్");
  const [siteDescription, setSiteDescription] = useState<string>(tenant.description || "Independent Digital News & Media Platform");
  const [brandColor, setBrandColor] = useState<string>(tenant.theme?.primaryColor || "#C41E3A");
  const [logoUrl, setLogoUrl] = useState<string>(tenant.assets?.logoLightUrl || "");
  const [logoStorageProvider, setLogoStorageProvider] = useState<string>("");
  const [themeTemplate, setThemeTemplate] = useState<string>("broadsheet");

  // Step 4: Contact & Legal Entity
  const [publisherLegalName, setPublisherLegalName] = useState<string>(tenant.organization?.legalName || "Digital Media Private Limited");
  const [contactEmail, setContactEmail] = useState<string>("");
  const [contactPhone, setContactPhone] = useState<string>("");
  const [contactAddress, setContactAddress] = useState<string>("");
  const [editorialEmail, setEditorialEmail] = useState<string>("");

  // Step 5: Social Media
  const [twitterUrl, setTwitterUrl] = useState<string>("");
  const [facebookUrl, setFacebookUrl] = useState<string>("");
  const [youtubeUrl, setYoutubeUrl] = useState<string>("");
  const [instagramUrl, setInstagramUrl] = useState<string>("");
  const [whatsappNumber, setWhatsappNumber] = useState<string>("");
  const [telegramUrl, setTelegramUrl] = useState<string>("");

  // Step 6: APIs & Integrations
  const [geminiApiKey, setGeminiApiKey] = useState<string>("");
  const [googleAdSenseId, setGoogleAdSenseId] = useState<string>("");
  const [adsenseEnabled, setAdsenseEnabled] = useState<boolean>(false);
  const [onesignalAppId, setOnesignalAppId] = useState<string>("");
  const [clarityProjectId, setClarityProjectId] = useState<string>("");
  const [googleSiteVerification, setGoogleSiteVerification] = useState<string>("");

  // Step 7: Completed State
  const [completedEmail, setCompletedEmail] = useState<string>("");

  useEffect(() => {
    checkStatus();
  }, []);

  async function checkStatus(customDbUrl?: string) {
    setLoadingStatus(true);
    try {
      const targetUrl = customDbUrl || activeDbUrl;
      const endpoint = targetUrl
        ? `/api/setup?dbUrl=${encodeURIComponent(targetUrl)}`
        : "/api/setup";
      const res = await fetch(endpoint);
      const data = await parseJsonResponse(res);
      if (data.success && data.status) {
        setStatus(data.status);
        if (data.status.databaseConnected) {
          setDbVerified(true);
        }
        if (data.status.hasAdmin) {
          toast.info("Setup already completed", {
            description: "Redirecting to admin login...",
          });
          setTimeout(() => router.push("/admin/login"), 2500);
        }
      } else {
        toast.error("Could not fetch setup status", {
          description: data.error || "Unknown server response",
        });
      }
    } catch (err: any) {
      toast.error("Database status check", {
        description: err.message,
      });
      setStatus({
        databaseConnected: false,
        tablesExist: false,
        hasAdmin: false,
        setupComplete: false,
        databaseHost: "Awaiting Connection",
        error: err.message,
      });
    } finally {
      setLoadingStatus(false);
    }
  }

  async function handleTestAndConnectDb() {
    const urlToTest = testDbUrl.trim() || activeDbUrl.trim();
    if (!urlToTest) {
      toast.error("Please enter a PostgreSQL Database URL.");
      return;
    }
    setTestingDb(true);
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test-connection", databaseUrl: urlToTest }),
      });
      const data = await parseJsonResponse(res);
      if (res.ok && data.success) {
        toast.success("Database Connected Successfully!", {
          description: "Credentials are valid. You can now initialize the schema.",
        });
        setActiveDbUrl(urlToTest);
        setDbVerified(true);
        await checkStatus(urlToTest);
      } else {
        toast.error("Connection Failed", {
          description: data.error || "Could not reach database.",
        });
        setDbVerified(false);
      }
    } catch (err: any) {
      toast.error("Connection Error", { description: err.message });
      setDbVerified(false);
    } finally {
      setTestingDb(false);
    }
  }

  async function handleInitDb() {
    setActionLoading(true);
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "init-db",
          databaseUrl: activeDbUrl.trim() || undefined,
        }),
      });
      const data = await parseJsonResponse(res);
      if (data.success) {
        toast.success("Database Initialized!", {
          description: `All 54 tables, categories, and locations created (${data.statementsExecuted || 54} statements).`,
        });
        await checkStatus(activeDbUrl);
      } else {
        toast.error("Initialization failed", { description: data.error });
      }
    } catch (err: any) {
      toast.error("Database initialization failed", { description: err.message });
    } finally {
      setActionLoading(false);
    }
  }

  function handleCopyVercelEnv() {
    const randomSecret = Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const origin = typeof window !== "undefined" ? window.location.origin : "https://your-domain.vercel.app";
    const dbVal = activeDbUrl.trim() || testDbUrl.trim() || "postgresql://USER:PASSWORD@HOST:5432/DB_NAME?sslmode=require";

    const envBlock = [
      "# Production Environment Variables",
      `DATABASE_URL="${dbVal}"`,
      `NEXTAUTH_SECRET="${randomSecret}"`,
      `NEXTAUTH_URL="${origin}"`,
      "",
      "# Cloudflare R2 Object Storage",
      'R2_ACCOUNT_ID=""',
      'R2_ACCESS_KEY_ID=""',
      'R2_SECRET_ACCESS_KEY=""',
      'R2_BUCKET_NAME=""',
      'R2_PUBLIC_URL=""',
    ].join("\n");

    navigator.clipboard.writeText(envBlock);
    toast.success("Copied environment configuration to clipboard!", {
      description: "Paste in Vercel -> Project Settings -> Environment Variables, then click Redeploy.",
    });
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Invalid file format", { description: "Please upload an image file (PNG, SVG, WEBP, or JPEG)." });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("File too large", { description: "Maximum allowed logo file size is 5MB." });
      return;
    }

    setUploadingLogo(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/setup", {
        method: "POST",
        body: formData,
      });

      const data = await parseJsonResponse(res);
      if (data.success && data.url) {
        setLogoUrl(data.url);
        setLogoStorageProvider(data.provider || "Cloud Storage");
        toast.success("Logo uploaded successfully", {
          description: `Uploaded to ${data.provider || "Storage"}${data.notice ? ` (${data.notice})` : ""}`,
        });
      } else {
        toast.error("Failed to upload logo", { description: data.error || "Upload failed" });
      }
    } catch (err: any) {
      toast.error("Error uploading logo", { description: err.message });
    } finally {
      setUploadingLogo(false);
    }
  }

  async function handleFaviconUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/") && !file.name.endsWith(".ico")) {
      toast.error("Invalid file format", { description: "Please upload an icon or image file (.ico, .png, .svg, .webp)." });
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      toast.error("File too large", { description: "Maximum allowed favicon file size is 2MB." });
      return;
    }

    setUploadingFavicon(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/setup", {
        method: "POST",
        body: formData,
      });

      const data = await parseJsonResponse(res);
      if (data.success && data.url) {
        setFaviconUrl(data.url);
        toast.success("Favicon uploaded successfully", {
          description: `Uploaded to ${data.provider || "Storage"}${data.notice ? ` (${data.notice})` : ""}`,
        });
      } else {
        toast.error("Failed to upload favicon", { description: data.error || "Upload failed" });
      }
    } catch (err: any) {
      toast.error("Error uploading favicon", { description: err.message });
    } finally {
      setUploadingFavicon(false);
    }
  }

  async function handleCompleteSetup() {
    if (!adminName.trim()) {
      toast.error("Admin Name required", { description: "Please enter administrator full name." });
      setCurrentStep(2);
      return;
    }
    if (!adminEmail.trim()) {
      toast.error("Email required", { description: "Please provide an email address." });
      setCurrentStep(2);
      return;
    }
    if (adminPassword.length < 8) {
      toast.error("Password too short", { description: "Password must be at least 8 characters long." });
      setCurrentStep(2);
      return;
    }
    if (adminPassword !== confirmPassword) {
      toast.error("Passwords do not match", { description: "Please re-type the exact same password." });
      setCurrentStep(2);
      return;
    }
    if (!siteTitle.trim()) {
      toast.error("Publication title required", { description: "Please provide a name for your publication." });
      setCurrentStep(3);
      return;
    }

    setActionLoading(true);
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "complete",
          databaseUrl: activeDbUrl.trim() || undefined,
          data: {
            name: adminName.trim(),
            email: adminEmail.trim(),
            password: adminPassword,
            phone: adminPhone.trim() || undefined,
            siteTitle: siteTitle.trim(),
            siteTitleLocal: siteTitleLocal.trim() || undefined,
            siteDescription: siteDescription.trim() || undefined,
            brandColor,
            logoUrl: logoUrl.trim() || undefined,
            faviconUrl: faviconUrl.trim() || undefined,
            themeTemplate,
            publisherLegalName: publisherLegalName.trim() || undefined,
            contactEmail: contactEmail.trim() || adminEmail.trim(),
            contactPhone: contactPhone.trim() || adminPhone.trim() || undefined,
            contactAddress: contactAddress.trim() || undefined,
            editorialEmail: editorialEmail.trim() || undefined,
            facebookUrl: facebookUrl.trim() || undefined,
            twitterUrl: twitterUrl.trim() || undefined,
            youtubeUrl: youtubeUrl.trim() || undefined,
            instagramUrl: instagramUrl.trim() || undefined,
            whatsappNumber: whatsappNumber.trim() || undefined,
            telegramUrl: telegramUrl.trim() || undefined,
            geminiApiKey: geminiApiKey.trim() || undefined,
            googleAdSenseId: googleAdSenseId.trim() || undefined,
            adsenseEnabled,
            onesignalAppId: onesignalAppId.trim() || undefined,
            clarityProjectId: clarityProjectId.trim() || undefined,
            googleSiteVerification: googleSiteVerification.trim() || undefined,
          },
        }),
      });

      const data = await parseJsonResponse(res);
      if (data.success) {
        setCompletedEmail(data.adminEmail || adminEmail);
        setCurrentStep(7);
        toast.success("Setup Completed Successfully!", {
          description: "All branding, contacts, APIs, and administrator created.",
        });
      } else {
        toast.error("Setup Completion Failed", { description: data.error });
      }
    } catch (err: any) {
      toast.error("Error during setup completion", { description: err.message });
    } finally {
      setActionLoading(false);
    }
  }

  const progressPercent = Math.round((currentStep / 7) * 100);

  if (loadingStatus && !status) {
    return (
      <div className="dark min-h-screen bg-[#070b14] flex flex-col items-center justify-center p-4 text-slate-100">
        <div className="flex items-center gap-3 bg-[#0f172a] border border-slate-800 px-6 py-4 rounded-2xl shadow-2xl">
          <Loader2 className="size-5 animate-spin text-emerald-400" />
          <span className="text-sm font-medium text-slate-300">Checking system infrastructure...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="dark min-h-screen bg-[#070b14] text-slate-100 flex flex-col items-center justify-center p-3 sm:p-6 lg:p-8 font-sans selection:bg-emerald-500 selection:text-white">
      <Toaster richColors position="top-right" />

      {/* Subtle modern radial background */}
      <div className="fixed inset-0 pointer-events-none bg-[radial-gradient(ellipse_80%_80%_at_50%_-10%,rgba(16,185,129,0.12),rgba(0,0,0,0))]" />

      <div className="w-full max-w-4xl relative z-10 space-y-5 my-auto py-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold tracking-wide">
            <Sparkles className="size-3.5" />
            White-Label Newsroom Installer
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Newsroom Platform Setup
          </h1>
          <p className="text-slate-400 text-xs sm:text-sm max-w-lg mx-auto">
            Step-by-step onboarding for digital news, e-paper, and editorial workflows.
          </p>
        </div>

        {/* Stepper Progress Card */}
        <div className="bg-[#0f172a]/95 border border-slate-800/80 rounded-2xl p-3 sm:p-4 shadow-xl backdrop-blur-md space-y-3">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-400 font-bold font-mono">
                {currentStep} / 7
              </span>
              <span className="font-semibold text-slate-200">
                {STEPS.find((s) => s.id === currentStep)?.title}
              </span>
              <span className="text-slate-500 hidden sm:inline">• {STEPS.find((s) => s.id === currentStep)?.subtitle}</span>
            </div>
            <span className="text-slate-400 font-mono text-[11px]">{progressPercent}% Completed</span>
          </div>

          {/* Animated Progress Bar */}
          <div className="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-gradient-to-r from-emerald-500 to-teal-400 h-1.5 rounded-full transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Step Pills */}
          <div className="grid grid-cols-7 gap-1 pt-1">
            {STEPS.map((step) => {
              const Icon = step.icon;
              const isDone = currentStep > step.id;
              const isCurrent = currentStep === step.id;
              return (
                <button
                  key={step.id}
                  type="button"
                  disabled={step.id > currentStep}
                  onClick={() => {
                    if (currentStep !== 7 && step.id <= currentStep) setCurrentStep(step.id);
                  }}
                  className={`flex flex-col items-center justify-center p-1.5 rounded-lg transition-all text-center ${
                    isCurrent
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                      : isDone
                      ? "text-slate-400 hover:text-white cursor-pointer"
                      : "text-slate-600 opacity-40 cursor-not-allowed"
                  }`}
                >
                  <Icon className="size-4 shrink-0" />
                  <span className="text-[10px] font-medium hidden sm:block truncate mt-0.5">
                    {step.title.split(" ")[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Wizard Main Card */}
        <Card className="bg-[#0f172a]/95 border-slate-800/80 shadow-2xl backdrop-blur-xl text-slate-100 rounded-2xl overflow-hidden">
          {/* STEP 1: Database & Cloud Health */}
          {currentStep === 1 && (
            <>
              <CardHeader className="border-b border-slate-800/60 pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <Database className="size-5" />
                  </div>
                  <div>
                    <CardTitle className="text-lg sm:text-xl text-white">Database & Cloud Health</CardTitle>
                    <CardDescription className="text-slate-400 text-xs sm:text-sm">
                      Connect PostgreSQL, initialize schema, and verify Cloudflare R2 object storage.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4 pt-5">
                {/* Vercel Environment Notice Banner */}
                {(!status?.databaseConnected && !dbVerified) && (
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3.5 text-xs text-amber-200 space-y-1.5">
                    <div className="font-semibold flex items-center gap-1.5 text-amber-300">
                      <Zap className="size-4 text-amber-400 shrink-0" />
                      Connecting Database on Vercel:
                    </div>
                    <p className="text-amber-200/80 leading-relaxed">
                      If you added <code className="bg-amber-950/60 font-mono px-1.5 py-0.5 rounded text-amber-300">DATABASE_URL</code> in Vercel Project Settings, Vercel requires a <strong className="text-white">Redeploy</strong> for the variable to apply to your live site.
                    </p>
                    <p className="text-amber-200/80">
                      Alternatively, <strong className="text-white">paste your Cloud PostgreSQL URL directly below</strong> to connect and initialize your newsroom right now without waiting!
                    </p>
                  </div>
                )}

                {/* Primary Database Card */}
                <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 space-y-3">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`p-2.5 rounded-xl ${
                          status?.databaseConnected || dbVerified
                            ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                            : "bg-red-500/20 text-red-400 border border-red-500/30"
                        }`}
                      >
                        {status?.databaseConnected || dbVerified ? (
                          <CheckCircle2 className="size-5" />
                        ) : (
                          <AlertCircle className="size-5" />
                        )}
                      </div>
                      <div>
                        <div className="font-semibold text-sm text-white flex items-center gap-2">
                          PostgreSQL Database:{" "}
                          <span
                            className={
                              status?.databaseConnected || dbVerified ? "text-emerald-400" : "text-red-400"
                            }
                          >
                            {status?.databaseConnected || dbVerified ? "Connected" : "Disconnected"}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 font-mono mt-0.5">
                          Host: {status?.databaseHost || (activeDbUrl ? "Custom Cloud Database" : "Not reachable")}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-2 w-full sm:w-auto justify-end">
                      {status?.tablesExist ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          <CheckCircle2 className="size-3.5" /> Schema Ready (54 Tables)
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          onClick={handleInitDb}
                          disabled={actionLoading || (!status?.databaseConnected && !dbVerified)}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs px-4"
                        >
                          {actionLoading ? <Loader2 className="size-3.5 animate-spin mr-1.5" /> : null}
                          Initialize 54 Tables
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Direct Connection String Input */}
                  <div className="pt-3 border-t border-slate-800/80 space-y-2">
                    <Label htmlFor="customDbUrl" className="text-xs text-slate-300 font-medium flex items-center justify-between">
                      <span>Cloud PostgreSQL Connection String (Neon, Supabase, Railway):</span>
                      <button
                        type="button"
                        onClick={handleCopyVercelEnv}
                        className="text-emerald-400 hover:text-emerald-300 text-[11px] flex items-center gap-1 underline"
                      >
                        <Copy className="size-3" /> Copy Vercel .env format
                      </button>
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        id="customDbUrl"
                        placeholder="postgresql://user:password@ep-cool-1234.us-east-2.aws.neon.tech/neondb?sslmode=require"
                        value={testDbUrl}
                        onChange={(e) => setTestDbUrl(e.target.value)}
                        className="bg-slate-900 border-slate-800 text-white text-xs font-mono"
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleTestAndConnectDb}
                        disabled={testingDb || !testDbUrl.trim()}
                        className="text-xs shrink-0 bg-slate-800 hover:bg-slate-700 text-slate-200"
                      >
                        {testingDb ? <Loader2 className="size-3.5 animate-spin mr-1.5" /> : null}
                        Connect & Verify
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Cloudflare R2 / Storage Health Card */}
                <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div
                        className={`p-2.5 rounded-xl ${
                          status?.storage?.configured
                            ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                            : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                        }`}
                      >
                        <HardDrive className="size-5" />
                      </div>
                      <div>
                        <div className="font-semibold text-sm text-white">
                          Cloud Storage: {status?.storage?.configured ? "Active" : "Unconfigured (Local fallback)"}
                        </div>
                        <div className="text-xs text-slate-400 font-mono mt-0.5">
                          Provider: {status?.storage?.provider || "None"}{" "}
                          {status?.storage?.bucketName ? `• Bucket: ${status.storage.bucketName}` : ""}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold ${
                        status?.storage?.configured
                          ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                          : "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                      }`}
                    >
                      {status?.storage?.configured ? "R2 Ready" : "Missing Vars"}
                    </span>
                  </div>

                  {Boolean(status?.storage?.missingR2Vars?.length) && (
                    <div className="bg-amber-950/30 border border-amber-800/40 rounded-lg p-2.5 text-xs text-amber-300 space-y-1">
                      <div className="font-medium text-[11px]">Missing R2 Environment Variables in Vercel:</div>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {status?.storage?.missingR2Vars?.map((v) => (
                          <span
                            key={v}
                            className="bg-amber-900/60 font-mono px-2 py-0.5 rounded text-[10px] border border-amber-700/50"
                          >
                            {v}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Core Environment Status Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  <div className="p-3 rounded-xl border border-slate-800 bg-slate-950/40 flex items-center justify-between text-xs">
                    <span className="text-slate-400">Vercel DATABASE_URL</span>
                    <span
                      className={
                        status?.env?.databaseUrl ? "text-emerald-400 font-medium" : "text-amber-400 font-medium"
                      }
                    >
                      {status?.env?.databaseUrl ? "Configured" : "Not Set"}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-800 bg-slate-950/40 flex items-center justify-between text-xs">
                    <span className="text-slate-400">AUTH_SECRET</span>
                    <span
                      className={
                        status?.env?.nextAuthSecret ? "text-emerald-400 font-medium" : "text-emerald-400 font-medium"
                      }
                    >
                      {status?.env?.nextAuthSecret ? "Configured" : "Auto-Generated"}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-800 bg-slate-950/40 flex items-center justify-between text-xs">
                    <span className="text-slate-400">GEMINI_API_KEY</span>
                    <span
                      className={status?.env?.geminiKey ? "text-emerald-400 font-medium" : "text-slate-500 font-medium"}
                    >
                      {status?.env?.geminiKey ? "Connected" : "Optional"}
                    </span>
                  </div>
                </div>
              </CardContent>

              <CardFooter className="flex justify-between border-t border-slate-800/80 pt-4 pb-4">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => checkStatus(activeDbUrl)}
                  disabled={loadingStatus}
                  className="text-slate-400 hover:text-white text-xs gap-1.5"
                >
                  <RefreshCw className="size-3.5" /> Refresh
                </Button>
                <Button
                  onClick={() => setCurrentStep(2)}
                  disabled={!status?.databaseConnected && !dbVerified}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs px-5"
                >
                  Continue to Admin Setup <ArrowRight className="size-4 ml-1.5" />
                </Button>
              </CardFooter>
            </>
          )}

          {/* STEP 2: Administrator Profile */}
          {currentStep === 2 && (
            <>
              <CardHeader className="border-b border-slate-800/60 pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <ShieldCheck className="size-5" />
                  </div>
                  <div>
                    <CardTitle className="text-lg sm:text-xl text-white">Master Administrator Profile</CardTitle>
                    <CardDescription className="text-slate-400 text-xs sm:text-sm">
                      Create the root administrator account to access the CMS and manage staff.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4 pt-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="adminName" className="text-slate-300 text-xs font-medium">
                      Admin Full Name
                    </Label>
                    <Input
                      id="adminName"
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      placeholder="e.g. Rajesh Kumar"
                      className="bg-slate-950 border-slate-800 text-white text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="adminPhone" className="text-slate-300 text-xs font-medium">
                      Phone / WhatsApp (Optional)
                    </Label>
                    <Input
                      id="adminPhone"
                      value={adminPhone}
                      onChange={(e) => setAdminPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="bg-slate-950 border-slate-800 text-white text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="adminEmail" className="text-slate-300 text-xs font-medium">
                    Admin Login Email
                  </Label>
                  <Input
                    id="adminEmail"
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@yourdomain.com"
                    className="bg-slate-950 border-slate-800 text-white text-xs"
                  />
                  <p className="text-[11px] text-slate-500">
                    You will use this email address (or your auto-generated staff code) to sign in.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="adminPassword" className="text-slate-300 text-xs font-medium">
                      Password
                    </Label>
                    <div className="relative">
                      <Input
                        id="adminPassword"
                        type={showPassword ? "text" : "password"}
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="Min. 8 characters"
                        className="bg-slate-950 border-slate-800 text-white pr-10 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                      >
                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="confirmPassword" className="text-slate-300 text-xs font-medium">
                      Confirm Password
                    </Label>
                    <Input
                      id="confirmPassword"
                      type={showPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      className="bg-slate-950 border-slate-800 text-white text-xs"
                    />
                  </div>
                </div>
              </CardContent>

              <CardFooter className="flex justify-between border-t border-slate-800/80 pt-4 pb-4">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCurrentStep(1)}
                  className="text-slate-400 hover:text-white text-xs"
                >
                  <ArrowLeft className="size-3.5 mr-1.5" /> Back
                </Button>
                <Button
                  onClick={() => {
                    if (!adminName.trim() || !adminEmail.trim() || adminPassword.length < 8) {
                      toast.error("Please fill in all admin fields (password min. 8 chars)");
                      return;
                    }
                    if (adminPassword !== confirmPassword) {
                      toast.error("Passwords do not match");
                      return;
                    }
                    setCurrentStep(3);
                  }}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs px-5"
                >
                  Continue to Branding <ArrowRight className="size-3.5 ml-1.5" />
                </Button>
              </CardFooter>
            </>
          )}

          {/* STEP 3: Brand & Publication */}
          {currentStep === 3 && (
            <>
              <CardHeader className="border-b border-slate-800/60 pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <Palette className="size-5" />
                  </div>
                  <div>
                    <CardTitle className="text-lg sm:text-xl text-white">Brand & Publication Identity</CardTitle>
                    <CardDescription className="text-slate-400 text-xs sm:text-sm">
                      Customize publication names, brand accent color, and upload your site logo.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4 pt-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="siteTitle" className="text-slate-300 text-xs font-medium">
                      Publication Title (English)
                    </Label>
                    <Input
                      id="siteTitle"
                      value={siteTitle}
                      onChange={(e) => setSiteTitle(e.target.value)}
                      placeholder="e.g. Daily Express / News Chronicle"
                      className="bg-slate-950 border-slate-800 text-white text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="siteTitleLocal" className="text-slate-300 text-xs font-medium">
                      Regional / Native Title
                    </Label>
                    <Input
                      id="siteTitleLocal"
                      value={siteTitleLocal}
                      onChange={(e) => setSiteTitleLocal(e.target.value)}
                      placeholder="e.g. రాయలసీమ న్యూస్ / ల్యూమినో న్యూస్"
                      className="bg-slate-950 border-slate-800 text-white text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="siteDescription" className="text-slate-300 text-xs font-medium">
                    Publication Tagline / Meta Description
                  </Label>
                  <Input
                    id="siteDescription"
                    value={siteDescription}
                    onChange={(e) => setSiteDescription(e.target.value)}
                    placeholder="Brief tagline or description of the media portal"
                    className="bg-slate-950 border-slate-800 text-white text-xs"
                  />
                </div>

                {/* Brand Color Picker */}
                <div className="space-y-1.5">
                  <Label className="text-slate-300 text-xs font-medium">Primary Brand Color</Label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={brandColor}
                      onChange={(e) => setBrandColor(e.target.value)}
                      className="size-9 rounded-lg cursor-pointer border border-slate-700 bg-transparent"
                    />
                    <Input
                      value={brandColor}
                      onChange={(e) => setBrandColor(e.target.value)}
                      placeholder="#C41E3A"
                      className="w-32 font-mono uppercase bg-slate-950 border-slate-800 text-white text-xs"
                    />
                    <div className="flex items-center gap-2">
                      {["#DC2626", "#2563EB", "#059669", "#7C3AED", "#EA580C"].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setBrandColor(preset)}
                          style={{ backgroundColor: preset }}
                          className="size-6 rounded-full border border-white/20 transition-transform hover:scale-110"
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Direct Logo Upload Zone */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <Label className="text-slate-300 text-xs font-medium">Publication Logo</Label>
                    <button
                      type="button"
                      onClick={() => setShowManualUrl(!showManualUrl)}
                      className="text-xs text-emerald-400 hover:text-emerald-300 underline"
                    >
                      {showManualUrl ? "Upload File instead" : "Enter Image URL manually"}
                    </button>
                  </div>

                  {!showManualUrl ? (
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-slate-800 hover:border-emerald-500/50 bg-slate-950/40 hover:bg-slate-950/80 rounded-xl p-5 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2 group"
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/svg+xml,image/webp,image/jpeg"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                      <div className="p-3 rounded-full bg-slate-900 group-hover:bg-emerald-500/20 text-slate-400 group-hover:text-emerald-400 transition-colors">
                        {uploadingLogo ? (
                          <Loader2 className="size-6 animate-spin" />
                        ) : (
                          <UploadCloud className="size-6" />
                        )}
                      </div>
                      <div className="text-xs sm:text-sm font-medium text-slate-300">
                        {uploadingLogo ? "Uploading logo to storage..." : "Click or drag & drop to upload publication logo"}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        PNG, SVG, or WebP recommended. Transparent background supported.
                      </div>
                    </div>
                  ) : (
                    <Input
                      value={logoUrl}
                      onChange={(e) => setLogoUrl(e.target.value)}
                      placeholder="https://your-domain.com/logo.png"
                      className="bg-slate-950 border-slate-800 text-white text-xs"
                    />
                  )}

                  {/* Logo Preview */}
                  {logoUrl && (
                    <div className="p-3 rounded-xl border border-slate-800 bg-slate-950/80 flex items-center justify-between gap-4 mt-2">
                      <div className="flex items-center gap-4">
                        <div className="p-2 bg-white rounded-lg border border-slate-200">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={logoUrl} alt="Logo Light" className="h-7 max-w-[120px] object-contain" />
                        </div>
                        <div className="p-2 bg-slate-900 rounded-lg border border-slate-800">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={logoUrl} alt="Logo Dark" className="h-7 max-w-[120px] object-contain" />
                        </div>
                        <div className="text-xs text-slate-400">
                          <span className="text-white font-medium">Logo Ready</span>
                          {logoStorageProvider && <div className="text-[11px] text-slate-500">{logoStorageProvider}</div>}
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setLogoUrl("");
                          setLogoStorageProvider("");
                        }}
                        className="text-red-400 hover:text-red-300"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  )}
                </div>

                {/* Direct Favicon Upload Zone */}
                <div className="space-y-2 pt-1 border-t border-slate-800/60">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label className="text-slate-300 text-xs font-medium">Favicon / Browser Tab Icon</Label>
                      <span className="text-[11px] text-slate-500 ml-2">(Displayed in browser tabs and bookmarks)</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowManualFaviconUrl(!showManualFaviconUrl)}
                      className="text-xs text-emerald-400 hover:text-emerald-300 underline"
                    >
                      {showManualFaviconUrl ? "Upload File instead" : "Enter Favicon URL manually"}
                    </button>
                  </div>

                  {!showManualFaviconUrl ? (
                    <div
                      onClick={() => faviconInputRef.current?.click()}
                      className="border-2 border-dashed border-slate-800 hover:border-emerald-500/50 bg-slate-950/40 hover:bg-slate-950/80 rounded-xl p-4 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2 group"
                    >
                      <input
                        ref={faviconInputRef}
                        type="file"
                        accept="image/x-icon,image/vnd.microsoft.icon,image/png,image/svg+xml,image/webp,.ico"
                        onChange={handleFaviconUpload}
                        className="hidden"
                      />
                      <div className="p-2.5 rounded-full bg-slate-900 group-hover:bg-emerald-500/20 text-slate-400 group-hover:text-emerald-400 transition-colors">
                        {uploadingFavicon ? (
                          <Loader2 className="size-5 animate-spin" />
                        ) : (
                          <UploadCloud className="size-5" />
                        )}
                      </div>
                      <div className="text-xs font-medium text-slate-300">
                        {uploadingFavicon ? "Uploading favicon..." : "Click or drag & drop to upload publication favicon (.ico, .png, .svg)"}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        32×32 or 64×64 square icon recommended.
                      </div>
                    </div>
                  ) : (
                    <Input
                      value={faviconUrl}
                      onChange={(e) => setFaviconUrl(e.target.value)}
                      placeholder="https://your-domain.com/favicon.ico"
                      className="bg-slate-950 border-slate-800 text-white text-xs"
                    />
                  )}

                  {/* Favicon Preview */}
                  {faviconUrl && (
                    <div className="p-3 rounded-xl border border-slate-800 bg-slate-950/80 flex items-center justify-between gap-4 mt-2">
                      <div className="flex items-center gap-4">
                        <div className="size-10 bg-slate-900 rounded-lg border border-slate-800 flex items-center justify-center p-1.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={faviconUrl} alt="Favicon Preview" className="size-6 object-contain" />
                        </div>
                        <div className="text-xs text-slate-400">
                          <span className="text-white font-medium">Favicon Ready</span>
                          <div className="text-[11px] text-slate-500">Rendered in browser tabs</div>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setFaviconUrl("")}
                        className="text-red-400 hover:text-red-300"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  )}
                </div>

                {/* Newsroom Template & Layout Preset */}
                <div className="space-y-3 pt-3 border-t border-slate-800">
                  <div>
                    <Label className="text-slate-200 font-semibold text-xs sm:text-sm">Choose Newsroom Template & Layout</Label>
                    <p className="text-[11px] text-slate-400 mt-0.5">Select a pre-built publication design. You can switch this at any time in Admin Settings.</p>
                  </div>
                  <TemplateSelector
                    selectedId={themeTemplate}
                    onSelect={setThemeTemplate}
                    dark={true}
                  />
                </div>
              </CardContent>

              <CardFooter className="flex justify-between border-t border-slate-800/80 pt-4 pb-4">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCurrentStep(2)}
                  className="text-slate-400 hover:text-white text-xs"
                >
                  <ArrowLeft className="size-3.5 mr-1.5" /> Back
                </Button>
                <Button
                  onClick={() => setCurrentStep(4)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs px-5"
                >
                  Continue to Contact Info <ArrowRight className="size-3.5 ml-1.5" />
                </Button>
              </CardFooter>
            </>
          )}

          {/* STEP 4: Contact & Legal Entity */}
          {currentStep === 4 && (
            <>
              <CardHeader className="border-b border-slate-800/60 pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <Building className="size-5" />
                  </div>
                  <div>
                    <CardTitle className="text-lg sm:text-xl text-white">Contact & Publisher Details (E-E-A-T)</CardTitle>
                    <CardDescription className="text-slate-400 text-xs sm:text-sm">
                      Required by Google News, AdSense reviewers, and footer copyright compliance.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4 pt-5">
                <div className="space-y-1.5">
                  <Label htmlFor="publisherLegalName" className="text-slate-300 text-xs font-medium">
                    Publisher Legal Entity Name
                  </Label>
                  <Input
                    id="publisherLegalName"
                    value={publisherLegalName}
                    onChange={(e) => setPublisherLegalName(e.target.value)}
                    placeholder="e.g. Medha Publications Pvt Ltd / Daily Media Ltd"
                    className="bg-slate-950 border-slate-800 text-white text-xs"
                  />
                  <p className="text-[11px] text-slate-500">Renders in the footer copyright notice and legal impressum.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="contactEmail" className="text-slate-300 text-xs font-medium">
                      Public Contact / Desk Email
                    </Label>
                    <Input
                      id="contactEmail"
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="contact@yourdomain.com"
                      className="bg-slate-950 border-slate-800 text-white text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="contactPhone" className="text-slate-300 text-xs font-medium">
                      Contact / Helpline Phone
                    </Label>
                    <Input
                      id="contactPhone"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="bg-slate-950 border-slate-800 text-white text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="contactAddress" className="text-slate-300 text-xs font-medium">
                    Office Physical Address
                  </Label>
                  <Input
                    id="contactAddress"
                    value={contactAddress}
                    onChange={(e) => setContactAddress(e.target.value)}
                    placeholder="e.g. 1st Floor, Media Complex, Kurnool, Andhra Pradesh - 518001"
                    className="bg-slate-950 border-slate-800 text-white text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="editorialEmail" className="text-slate-300 text-xs font-medium">
                    Editorial & Corrections Email
                  </Label>
                  <Input
                    id="editorialEmail"
                    type="email"
                    value={editorialEmail}
                    onChange={(e) => setEditorialEmail(e.target.value)}
                    placeholder="editorial@yourdomain.com"
                    className="bg-slate-950 border-slate-800 text-white text-xs"
                  />
                  <p className="text-[11px] text-slate-500">Renders on the public Corrections Policy and Contact pages.</p>
                </div>
              </CardContent>

              <CardFooter className="flex justify-between border-t border-slate-800/80 pt-4 pb-4">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCurrentStep(3)}
                  className="text-slate-400 hover:text-white text-xs"
                >
                  <ArrowLeft className="size-3.5 mr-1.5" /> Back
                </Button>
                <Button
                  onClick={() => setCurrentStep(5)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs px-5"
                >
                  Continue to Social Channels <ArrowRight className="size-3.5 ml-1.5" />
                </Button>
              </CardFooter>
            </>
          )}

          {/* STEP 5: Social Media Channels */}
          {currentStep === 5 && (
            <>
              <CardHeader className="border-b border-slate-800/60 pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <Share2 className="size-5" />
                  </div>
                  <div>
                    <CardTitle className="text-lg sm:text-xl text-white">Social Media Channels</CardTitle>
                    <CardDescription className="text-slate-400 text-xs sm:text-sm">
                      Links displayed in the site header, mobile navigation, footer, and Organization schema.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4 pt-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="twitterUrl" className="text-slate-300 text-xs font-medium">
                      Twitter / X URL
                    </Label>
                    <Input
                      id="twitterUrl"
                      value={twitterUrl}
                      onChange={(e) => setTwitterUrl(e.target.value)}
                      placeholder="https://x.com/yourhandle"
                      className="bg-slate-950 border-slate-800 text-white text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="facebookUrl" className="text-slate-300 text-xs font-medium">
                      Facebook Page URL
                    </Label>
                    <Input
                      id="facebookUrl"
                      value={facebookUrl}
                      onChange={(e) => setFacebookUrl(e.target.value)}
                      placeholder="https://facebook.com/yourpage"
                      className="bg-slate-950 border-slate-800 text-white text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="youtubeUrl" className="text-slate-300 text-xs font-medium">
                      YouTube Channel URL
                    </Label>
                    <Input
                      id="youtubeUrl"
                      value={youtubeUrl}
                      onChange={(e) => setYoutubeUrl(e.target.value)}
                      placeholder="https://youtube.com/@yourchannel"
                      className="bg-slate-950 border-slate-800 text-white text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="instagramUrl" className="text-slate-300 text-xs font-medium">
                      Instagram Profile URL
                    </Label>
                    <Input
                      id="instagramUrl"
                      value={instagramUrl}
                      onChange={(e) => setInstagramUrl(e.target.value)}
                      placeholder="https://instagram.com/yourprofile"
                      className="bg-slate-950 border-slate-800 text-white text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="whatsappNumber" className="text-slate-300 text-xs font-medium">
                      WhatsApp Channel / Group Link
                    </Label>
                    <Input
                      id="whatsappNumber"
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="https://whatsapp.com/channel/... or phone"
                      className="bg-slate-950 border-slate-800 text-white text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="telegramUrl" className="text-slate-300 text-xs font-medium">
                      Telegram Channel URL
                    </Label>
                    <Input
                      id="telegramUrl"
                      value={telegramUrl}
                      onChange={(e) => setTelegramUrl(e.target.value)}
                      placeholder="https://t.me/yourchannel"
                      className="bg-slate-950 border-slate-800 text-white text-xs"
                    />
                  </div>
                </div>
              </CardContent>

              <CardFooter className="flex justify-between border-t border-slate-800/80 pt-4 pb-4">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCurrentStep(4)}
                  className="text-slate-400 hover:text-white text-xs"
                >
                  <ArrowLeft className="size-3.5 mr-1.5" /> Back
                </Button>
                <Button
                  onClick={() => setCurrentStep(6)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs px-5"
                >
                  Continue to APIs & Monetization <ArrowRight className="size-3.5 ml-1.5" />
                </Button>
              </CardFooter>
            </>
          )}

          {/* STEP 6: APIs & Monetization */}
          {currentStep === 6 && (
            <>
              <CardHeader className="border-b border-slate-800/60 pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <Radio className="size-5" />
                  </div>
                  <div>
                    <CardTitle className="text-lg sm:text-xl text-white">Third-Party APIs & Monetization</CardTitle>
                    <CardDescription className="text-slate-400 text-xs sm:text-sm">
                      Configure Google AdSense, web push notifications, and analytics integration keys.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4 pt-5">
                {/* Google Gemini AI API Key */}
                <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="geminiApiKey" className="text-slate-200 font-semibold text-xs flex items-center gap-2">
                      <Sparkles className="size-4 text-emerald-400" />
                      Google Gemini AI API Key
                    </Label>
                    <span className="text-[11px] text-emerald-400 font-medium">Recommended for AI Headlines & Summaries</span>
                  </div>
                  <Input
                    id="geminiApiKey"
                    type="password"
                    value={geminiApiKey}
                    onChange={(e) => setGeminiApiKey(e.target.value)}
                    placeholder="AIzaSy... (From Google AI Studio)"
                    className="bg-slate-900 border-slate-800 text-white font-mono text-xs"
                  />
                  <p className="text-[11px] text-slate-400">
                    Powers automatic article translation, Telugu broadcast-quality headline rewriting, and automated summaries. Get free at aistudio.google.com.
                  </p>
                </div>

                {/* Google AdSense Section */}
                <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-sm text-white">Google AdSense Integration</div>
                      <div className="text-xs text-slate-400">Generates ads.txt and injects leaderboard/sidebar slot tags</div>
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-300">
                      <input
                        type="checkbox"
                        checked={adsenseEnabled}
                        onChange={(e) => setAdsenseEnabled(e.target.checked)}
                        className="rounded border-slate-700 bg-slate-900 size-4 text-emerald-500 focus:ring-emerald-500"
                      />
                      Enable Script
                    </label>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="googleAdSenseId" className="text-slate-300 text-xs">
                      AdSense Publisher ID
                    </Label>
                    <Input
                      id="googleAdSenseId"
                      value={googleAdSenseId}
                      onChange={(e) => setGoogleAdSenseId(e.target.value)}
                      placeholder="ca-pub-1234567890123456"
                      className="bg-slate-900 border-slate-800 text-white font-mono text-xs"
                    />
                  </div>
                </div>

                {/* OneSignal Web Push */}
                <div className="space-y-1.5">
                  <Label htmlFor="onesignalAppId" className="text-slate-300 text-xs">
                    OneSignal App ID (Web Push Notifications)
                  </Label>
                  <Input
                    id="onesignalAppId"
                    value={onesignalAppId}
                    onChange={(e) => setOnesignalAppId(e.target.value)}
                    placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                    className="bg-slate-950 border-slate-800 text-white font-mono text-xs"
                  />
                  <p className="text-[11px] text-slate-500">
                    Allows visitors to subscribe to breaking news alerts on desktop and mobile.
                  </p>
                </div>

                {/* Microsoft Clarity & Search Console */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="clarityProjectId" className="text-slate-300 text-xs">
                      Microsoft Clarity Project ID
                    </Label>
                    <Input
                      id="clarityProjectId"
                      value={clarityProjectId}
                      onChange={(e) => setClarityProjectId(e.target.value)}
                      placeholder="e.g. k7j4mn9x"
                      className="bg-slate-950 border-slate-800 text-white font-mono text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="googleSiteVerification" className="text-slate-300 text-xs">
                      Google Search Console Verification
                    </Label>
                    <Input
                      id="googleSiteVerification"
                      value={googleSiteVerification}
                      onChange={(e) => setGoogleSiteVerification(e.target.value)}
                      placeholder="Verification token string"
                      className="bg-slate-950 border-slate-800 text-white font-mono text-xs"
                    />
                  </div>
                </div>
              </CardContent>

              <CardFooter className="flex justify-between border-t border-slate-800/80 pt-4 pb-4">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCurrentStep(5)}
                  className="text-slate-400 hover:text-white text-xs"
                >
                  <ArrowLeft className="size-3.5 mr-1.5" /> Back
                </Button>
                <Button
                  onClick={handleCompleteSetup}
                  disabled={actionLoading}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs px-6 shadow-lg shadow-emerald-500/20"
                >
                  {actionLoading ? <Loader2 className="size-4 animate-spin mr-2" /> : <Sparkles className="size-4 mr-2" />}
                  Complete Setup & Launch Platform
                </Button>
              </CardFooter>
            </>
          )}

          {/* STEP 7: Success & Launch Confirmation */}
          {currentStep === 7 && (
            <div className="p-8 text-center space-y-6">
              <div className="size-16 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto shadow-xl shadow-emerald-500/10">
                <CheckCircle2 className="size-8" />
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl font-extrabold text-white">Platform Ready & Provisioned!</h2>
                <p className="text-slate-400 text-sm max-w-md mx-auto">
                  Your white-label news platform has been initialized. Branding, contact details, social links, APIs, and the administrator account are live.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 max-w-sm mx-auto text-left space-y-1.5 text-xs">
                <div className="text-slate-400">Admin Account:</div>
                <div className="text-white font-mono font-medium">{completedEmail || adminEmail}</div>
                <div className="text-slate-400 pt-1">
                  Template:{" "}
                  <span className="text-emerald-400 font-semibold">
                    {TEMPLATE_PRESETS.find((p) => p.id === themeTemplate)?.name || "Broadsheet"}
                  </span>
                </div>
                <div className="text-slate-500 pt-1 text-[11px]">
                  Setup route is permanently locked for security.
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <Button
                  onClick={() => router.push("/admin/login")}
                  className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-500 text-white font-medium px-6 text-xs"
                >
                  Go to Admin Login <ArrowRight className="size-4 ml-2" />
                </Button>
                <Button
                  variant="outline"
                  onClick={() => router.push("/")}
                  className="w-full sm:w-auto border-slate-700 text-slate-300 hover:text-white text-xs"
                >
                  View Public Website <ExternalLink className="size-4 ml-2" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
