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
} from "lucide-react";
import { TemplateSelector } from "@/components/template-selector";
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
    nextAuthSecret: boolean;
    geminiKey: boolean;
    onesignalConfigured?: boolean;
    adsenseConfigured?: boolean;
  };
}

const STEPS = [
  { id: 1, title: "Cloud Health", icon: Database },
  { id: 2, title: "Admin Account", icon: ShieldCheck },
  { id: 3, title: "Branding", icon: Palette },
  { id: 4, title: "Contact & Legal", icon: Building },
  { id: 5, title: "Social Media", icon: Share2 },
  { id: 6, title: "APIs & Ads", icon: Radio },
  { id: 7, title: "Launch", icon: FileCheck },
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

  const [testDbUrl, setTestDbUrl] = useState<string>("");
  const [testingDb, setTestingDb] = useState<boolean>(false);
  const [showDbHelper, setShowDbHelper] = useState<boolean>(false);

  async function handleTestDbConnection() {
    if (!testDbUrl.trim()) {
      toast.error("Please enter a PostgreSQL Database URL to test.");
      return;
    }
    setTestingDb(true);
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test-connection", databaseUrl: testDbUrl.trim() }),
      });
      const data = await parseJsonResponse(res);
      if (res.ok && data.success) {
        toast.success("Database Connected!", { description: data.message });
      } else {
        toast.error("Connection Failed", { description: data.error || "Could not reach database." });
      }
    } catch (err: any) {
      toast.error("Connection Error", { description: err.message });
    } finally {
      setTestingDb(false);
    }
  }

  function handleCopyVercelEnv() {
    const randomSecret = Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const origin = typeof window !== "undefined" ? window.location.origin : "https://your-domain.vercel.app";
    const dbVal = testDbUrl.trim() || "postgresql://USER:PASSWORD@HOST:5432/DB_NAME?sslmode=require";

    const envBlock = [
      "# LumiNews - Required Vercel Environment Variables",
      `DATABASE_URL="${dbVal}"`,
      `NEXTAUTH_SECRET="${randomSecret}"`,
      `NEXTAUTH_URL="${origin}"`,
      "",
      "# Optional Cloudflare R2 Object Storage",
      'R2_ACCOUNT_ID=""',
      'R2_ACCESS_KEY_ID=""',
      'R2_SECRET_ACCESS_KEY=""',
      'R2_BUCKET_NAME=""',
      'R2_PUBLIC_URL=""',
    ].join("\n");

    navigator.clipboard.writeText(envBlock);
    toast.success("Copied Vercel .env to clipboard!", {
      description: "Paste into Vercel -> Project Settings -> Environment Variables, then Redeploy.",
    });
  }

  // Step 2: Admin Account
  const [adminName, setAdminName] = useState<string>("Super Admin");
  const [adminEmail, setAdminEmail] = useState<string>("");
  const [adminPassword, setAdminPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");
  const [adminPhone, setAdminPhone] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);

  // Step 3: Branding
  const [siteTitle, setSiteTitle] = useState<string>("LumiNews");
  const [siteTitleLocal, setSiteTitleLocal] = useState<string>("ల్యూమినో న్యూస్");
  const [siteDescription, setSiteDescription] = useState<string>("Independent Digital News & Media Platform");
  const [brandColor, setBrandColor] = useState<string>("#C41E3A");
  const [logoUrl, setLogoUrl] = useState<string>("");
  const [logoStorageProvider, setLogoStorageProvider] = useState<string>("");
  const [themeTemplate, setThemeTemplate] = useState<string>("broadsheet");

  // Step 4: Contact & Legal Entity
  const [publisherLegalName, setPublisherLegalName] = useState<string>("LumiNews Media Private Limited");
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
  const [googleAdSenseId, setGoogleAdSenseId] = useState<string>("");
  const [adsenseEnabled, setAdsenseEnabled] = useState<boolean>(false);
  const [onesignalAppId, setOnesignalAppId] = useState<string>("");
  const [clarityProjectId, setClarityProjectId] = useState<string>("");
  const [googleSiteVerification, setGoogleSiteVerification] = useState<string>("");

  // Completed Details
  const [completedEmail, setCompletedEmail] = useState<string>("");

  useEffect(() => {
    checkStatus();
  }, []);

  async function checkStatus() {
    setLoadingStatus(true);
    try {
      const res = await fetch("/api/setup");
      const data = await parseJsonResponse(res);
      if (data.success && data.status) {
        setStatus(data.status);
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
      toast.error("Database connection note", {
        description: err.message,
      });
      setStatus({
        databaseConnected: false,
        tablesExist: false,
        hasAdmin: false,
        setupComplete: false,
        databaseHost: "Connection Pending",
        error: err.message,
      });
      setShowDbHelper(true);
    } finally {
      setLoadingStatus(false);
    }
  }

  async function handleInitDb() {
    setActionLoading(true);
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "init-db" }),
      });
      const data = await parseJsonResponse(res);
      if (data.success) {
        toast.success("Database Initialized", {
          description: "All tables, enums, categories, and locations created successfully.",
        });
        await checkStatus();
      } else {
        toast.error("Initialization failed", { description: data.error });
      }
    } catch (err: any) {
      toast.error("Failed to run database initialization", { description: err.message });
    } finally {
      setActionLoading(false);
    }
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
        toast.success("Setup Completed!", {
          description: "All branding, contacts, APIs, and administrator created.",
        });
      } else {
        toast.error("Setup Completion Failed", { description: data.error });
      }
    } catch (err: any) {
      toast.error("Network error during setup completion", { description: err.message });
    } finally {
      setActionLoading(false);
    }
  }

  if (loadingStatus) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 text-white">
        <div className="flex items-center gap-3 bg-slate-900 border border-slate-800 px-6 py-4 rounded-xl shadow-2xl">
          <Loader2 className="size-6 animate-spin text-emerald-400" />
          <span className="text-sm font-medium">Checking infrastructure and system status...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6 lg:p-8 font-sans selection:bg-emerald-500 selection:text-white">
      <Toaster richColors position="top-right" />
      {/* Background radial glow */}
      <div className="fixed inset-0 pointer-events-none bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(16,185,129,0.15),rgba(255,255,255,0))]" />

      <div className="w-full max-w-4xl relative z-10 space-y-6">
        {/* Header Branding */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold uppercase tracking-wider">
            <Sparkles className="size-3.5" />
            Commercial White-Label Onboarding
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            LumiNews Platform Setup
          </h1>
          <p className="text-slate-400 text-sm max-w-xl mx-auto">
            Configure your publication identity, administrative account, contact details, social channels, and third-party APIs in a single guided wizard.
          </p>
        </div>

        {/* Step Progress Pills */}
        <div className="flex items-center justify-between overflow-x-auto py-2 px-1 border-b border-slate-800/80 gap-2">
          {STEPS.map((step) => {
            const Icon = step.icon;
            const isDone = currentStep > step.id;
            const isCurrent = currentStep === step.id;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => {
                  if (currentStep !== 7 && step.id <= currentStep) setCurrentStep(step.id);
                }}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all shrink-0 ${isCurrent
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm"
                    : isDone
                      ? "text-slate-300 hover:text-white"
                      : "text-slate-600 cursor-not-allowed"
                  }`}
              >
                <div
                  className={`size-5 rounded-full flex items-center justify-center text-[10px] font-bold ${isDone
                      ? "bg-emerald-500 text-slate-950"
                      : isCurrent
                        ? "bg-emerald-400/20 text-emerald-300 border border-emerald-400/40"
                        : "bg-slate-800 text-slate-500"
                    }`}
                >
                  {isDone ? "✓" : step.id}
                </div>
                <span>{step.title}</span>
              </button>
            );
          })}
        </div>

        {/* Main Wizard Card */}
        <Card className="bg-slate-900/90 border-slate-800 backdrop-blur-xl shadow-2xl text-slate-100 overflow-hidden">
          {/* STEP 1: Cloud & Infrastructure Health */}
          {currentStep === 1 && (
            <>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <Database className="size-5" />
                  </div>
                  <div>
                    <CardTitle className="text-xl text-white">System & Cloud Storage Health</CardTitle>
                    <CardDescription className="text-slate-400">
                      Verify database connectivity, Cloudflare R2 object storage, and environment variables.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Database Connectivity Card */}
                <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/50 space-y-3">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${status?.databaseConnected ? "bg-emerald-500/20 text-emerald-400" : "bg-red-500/20 text-red-400"}`}>
                        {status?.databaseConnected ? <CheckCircle2 className="size-5" /> : <AlertCircle className="size-5" />}
                      </div>
                      <div>
                        <div className="font-semibold text-sm text-white">
                          PostgreSQL Database: {status?.databaseConnected ? "Connected" : "Disconnected"}
                        </div>
                        <div className="text-xs text-slate-400 font-mono mt-0.5">
                          Host: {status?.databaseHost || "Connecting to DATABASE_URL..."}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setShowDbHelper(!showDbHelper)}
                        className="border-slate-800 text-slate-300 hover:text-white text-xs gap-1.5"
                      >
                        <Terminal className="size-3.5" />
                        {showDbHelper ? "Hide Vercel Helper" : "Vercel / Database Helper"}
                      </Button>
                      {status?.tablesExist ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          <CheckCircle2 className="size-3.5" /> Schema Ready (54 Tables)
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          onClick={handleInitDb}
                          disabled={actionLoading || !status?.databaseConnected}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs"
                        >
                          {actionLoading ? <Loader2 className="size-3.5 animate-spin mr-1.5" /> : null}
                          Initialize Schema
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Expandable Vercel / Database Configuration Helper */}
                  {(showDbHelper || !status?.databaseConnected) && (
                    <div className="pt-3 border-t border-slate-800/80 space-y-3 bg-slate-900/60 p-3.5 rounded-lg">
                      <div className="flex items-center justify-between">
                        <div>
                          <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                            <Terminal className="size-3.5 text-emerald-400" />
                            Vercel & Database Quick Setup
                          </h5>
                          <p className="text-[11px] text-slate-400">
                            Paste your PostgreSQL URL (Neon, Supabase, Railway) to test, or copy the ready-to-paste environment block for Vercel.
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleCopyVercelEnv}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs gap-1.5 shrink-0"
                        >
                          <Copy className="size-3.5" />
                          1-Click Copy for Vercel
                        </Button>
                      </div>

                      <div className="flex gap-2">
                        <Input
                          placeholder="postgresql://user:pass@ep-cool.neon.tech/neondb?sslmode=require"
                          value={testDbUrl}
                          onChange={(e) => setTestDbUrl(e.target.value)}
                          className="bg-slate-950 border-slate-800 text-white text-xs font-mono"
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={handleTestDbConnection}
                          disabled={testingDb || !testDbUrl.trim()}
                          className="text-xs shrink-0"
                        >
                          {testingDb ? <Loader2 className="size-3.5 animate-spin mr-1" /> : null}
                          Test URL
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Cloudflare R2 / Storage Health Card */}
                <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${status?.storage?.configured ? "bg-emerald-500/20 text-emerald-400" : "bg-amber-500/20 text-amber-400"}`}>
                        <HardDrive className="size-5" />
                      </div>
                      <div>
                        <div className="font-semibold text-sm text-white">
                          Cloudflare R2 Object Storage: {status?.storage?.configured ? "Active" : "Unconfigured"}
                        </div>
                        <div className="text-xs text-slate-400 font-mono mt-0.5">
                          Provider: {status?.storage?.provider || "None"} {status?.storage?.bucketName ? `• Bucket: ${status?.storage?.bucketName}` : ""}
                        </div>
                      </div>
                    </div>
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${status?.storage?.configured ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" : "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                      }`}>
                      {status?.storage?.configured ? "R2 Ready" : "Missing Env"}
                    </span>
                  </div>

                  {Boolean(status?.storage?.missingR2Vars?.length) && (
                    <div className="bg-amber-950/30 border border-amber-800/40 rounded-lg p-3 text-xs text-amber-300 space-y-1">
                      <div className="font-medium">Missing R2 Environment Variables in Vercel:</div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {status?.storage?.missingR2Vars?.map((v) => (
                          <span key={v} className="bg-amber-900/60 font-mono px-2 py-0.5 rounded text-[11px] border border-amber-700/50">
                            {v}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Core Environment Status */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div className="p-3 rounded-lg border border-slate-800 bg-slate-950/30 flex items-center justify-between text-xs">
                    <span className="text-slate-400">DATABASE_URL</span>
                    <span className={status?.env?.databaseUrl ? "text-emerald-400 font-medium" : "text-red-400 font-medium"}>
                      {status?.env?.databaseUrl ? "Set" : "Missing"}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-800 bg-slate-950/30 flex items-center justify-between text-xs">
                    <span className="text-slate-400">AUTH_SECRET</span>
                    <span className={status?.env?.nextAuthSecret ? "text-emerald-400 font-medium" : "text-amber-400 font-medium"}>
                      {status?.env?.nextAuthSecret ? "Configured" : "Using Built-in"}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-800 bg-slate-950/30 flex items-center justify-between text-xs">
                    <span className="text-slate-400">GEMINI_API_KEY</span>
                    <span className={status?.env?.geminiKey ? "text-emerald-400 font-medium" : "text-slate-500 font-medium"}>
                      {status?.env?.geminiKey ? "Connected" : "Optional"}
                    </span>
                  </div>
                </div>
              </CardContent>

              <CardFooter className="flex justify-between border-t border-slate-800 pt-4">
                <Button variant="ghost" size="sm" onClick={checkStatus} disabled={loadingStatus} className="text-slate-400 hover:text-white">
                  Refresh Status
                </Button>
                <Button
                  onClick={() => setCurrentStep(2)}
                  disabled={!status?.databaseConnected || !status?.tablesExist}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                >
                  Continue to Admin Setup <ArrowRight className="size-4 ml-2" />
                </Button>
              </CardFooter>
            </>
          )}

          {/* STEP 2: Administrator Account */}
          {currentStep === 2 && (
            <>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <ShieldCheck className="size-5" />
                  </div>
                  <div>
                    <CardTitle className="text-xl text-white">Master Administrator Profile</CardTitle>
                    <CardDescription className="text-slate-400">
                      Create the root administrator account to access the CMS and manage staff.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="adminName" className="text-slate-300">Admin Full Name</Label>
                    <Input
                      id="adminName"
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      placeholder="e.g. Rajesh Kumar"
                      className="bg-slate-950 border-slate-800 text-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="adminPhone" className="text-slate-300">Admin Phone / WhatsApp (Optional)</Label>
                    <Input
                      id="adminPhone"
                      value={adminPhone}
                      onChange={(e) => setAdminPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="bg-slate-950 border-slate-800 text-white"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="adminEmail" className="text-slate-300">Admin Login Email</Label>
                  <Input
                    id="adminEmail"
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@yourdomain.com"
                    className="bg-slate-950 border-slate-800 text-white"
                  />
                  <p className="text-[11px] text-slate-500">You will use this email address (or your auto-generated staff code) to sign in.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="adminPassword" className="text-slate-300">Password</Label>
                    <div className="relative">
                      <Input
                        id="adminPassword"
                        type={showPassword ? "text" : "password"}
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="Min. 8 characters"
                        className="bg-slate-950 border-slate-800 text-white pr-10"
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
                    <Label htmlFor="confirmPassword" className="text-slate-300">Confirm Password</Label>
                    <Input
                      id="confirmPassword"
                      type={showPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      className="bg-slate-950 border-slate-800 text-white"
                    />
                  </div>
                </div>
              </CardContent>

              <CardFooter className="flex justify-between border-t border-slate-800 pt-4">
                <Button variant="ghost" size="sm" onClick={() => setCurrentStep(1)} className="text-slate-400 hover:text-white">
                  <ArrowLeft className="size-4 mr-2" /> Back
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
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                >
                  Continue to Branding <ArrowRight className="size-4 ml-2" />
                </Button>
              </CardFooter>
            </>
          )}

          {/* STEP 3: Brand & Publication */}
          {currentStep === 3 && (
            <>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <Palette className="size-5" />
                  </div>
                  <div>
                    <CardTitle className="text-xl text-white">Brand & Publication Identity</CardTitle>
                    <CardDescription className="text-slate-400">
                      Customize publication names, brand accent color, and upload your site logo.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="siteTitle" className="text-slate-300">Publication Title (English)</Label>
                    <Input
                      id="siteTitle"
                      value={siteTitle}
                      onChange={(e) => setSiteTitle(e.target.value)}
                      placeholder="e.g. LumiNews"
                      className="bg-slate-950 border-slate-800 text-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="siteTitleLocal" className="text-slate-300">Regional / Native Title</Label>
                    <Input
                      id="siteTitleLocal"
                      value={siteTitleLocal}
                      onChange={(e) => setSiteTitleLocal(e.target.value)}
                      placeholder="e.g. రాయలసీమ న్యూస్ / ల్యూమినో న్యూస్"
                      className="bg-slate-950 border-slate-800 text-white"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="siteDescription" className="text-slate-300">Publication Tagline / Meta Description</Label>
                  <Input
                    id="siteDescription"
                    value={siteDescription}
                    onChange={(e) => setSiteDescription(e.target.value)}
                    placeholder="Brief tagline or description of the media portal"
                    className="bg-slate-950 border-slate-800 text-white"
                  />
                </div>

                {/* Brand Color Picker */}
                <div className="space-y-1.5">
                  <Label className="text-slate-300">Primary Brand Color</Label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={brandColor}
                      onChange={(e) => setBrandColor(e.target.value)}
                      className="size-10 rounded-lg cursor-pointer border border-slate-700 bg-transparent"
                    />
                    <Input
                      value={brandColor}
                      onChange={(e) => setBrandColor(e.target.value)}
                      placeholder="#C41E3A"
                      className="w-36 font-mono uppercase bg-slate-950 border-slate-800 text-white"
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
                    <Label className="text-slate-300">Publication Logo</Label>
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
                      <div className="text-sm font-medium text-slate-300">
                        {uploadingLogo ? "Uploading logo to storage..." : "Click or drag & drop to upload publication logo"}
                      </div>
                      <div className="text-xs text-slate-500">
                        PNG, SVG, or WebP recommended. Transparent background supported.
                      </div>
                    </div>
                  ) : (
                    <Input
                      value={logoUrl}
                      onChange={(e) => setLogoUrl(e.target.value)}
                      placeholder="https://your-domain.com/logo.png"
                      className="bg-slate-950 border-slate-800 text-white"
                    />
                  )}

                  {/* Live Logo Preview Card */}
                  {logoUrl && (
                    <div className="p-3 rounded-xl border border-slate-800 bg-slate-950/80 flex items-center justify-between gap-4 mt-2">
                      <div className="flex items-center gap-4">
                        <div className="p-2 bg-white rounded-lg border border-slate-200">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={logoUrl} alt="Logo Light" className="h-8 max-w-[120px] object-contain" />
                        </div>
                        <div className="p-2 bg-slate-900 rounded-lg border border-slate-800">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={logoUrl} alt="Logo Dark" className="h-8 max-w-[120px] object-contain" />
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

                {/* Newsroom Template & Layout Preset */}
                <div className="space-y-3 pt-4 border-t border-slate-800">
                  <div>
                    <Label className="text-slate-200 font-semibold text-sm">Choose Newsroom Template & Layout</Label>
                    <p className="text-xs text-slate-400 mt-0.5">Select a pre-built publication design. You can switch this at any time in Admin Settings.</p>
                  </div>
                  <TemplateSelector
                    selectedId={themeTemplate}
                    onSelect={setThemeTemplate}
                    dark={true}
                  />
                </div>
              </CardContent>

              <CardFooter className="flex justify-between border-t border-slate-800 pt-4">
                <Button variant="ghost" size="sm" onClick={() => setCurrentStep(2)} className="text-slate-400 hover:text-white">
                  <ArrowLeft className="size-4 mr-2" /> Back
                </Button>
                <Button
                  onClick={() => setCurrentStep(4)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                >
                  Continue to Contact Info <ArrowRight className="size-4 ml-2" />
                </Button>
              </CardFooter>
            </>
          )}

          {/* STEP 4: Contact & Legal Entity */}
          {currentStep === 4 && (
            <>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <Building className="size-5" />
                  </div>
                  <div>
                    <CardTitle className="text-xl text-white">Contact & Publisher Details (E-E-A-T)</CardTitle>
                    <CardDescription className="text-slate-400">
                      Required by Google News, AdSense reviewers, and footer copyright compliance.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="publisherLegalName" className="text-slate-300">Publisher Legal Entity Name</Label>
                  <Input
                    id="publisherLegalName"
                    value={publisherLegalName}
                    onChange={(e) => setPublisherLegalName(e.target.value)}
                    placeholder="e.g. Medha Publications Pvt Ltd / LumiNews Media"
                    className="bg-slate-950 border-slate-800 text-white"
                  />
                  <p className="text-[11px] text-slate-500">Renders in the footer copyright notice and legal impressum.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="contactEmail" className="text-slate-300">Public Contact / Desk Email</Label>
                    <Input
                      id="contactEmail"
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="contact@yourdomain.com"
                      className="bg-slate-950 border-slate-800 text-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="contactPhone" className="text-slate-300">Contact / Helpline Phone</Label>
                    <Input
                      id="contactPhone"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="bg-slate-950 border-slate-800 text-white"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="contactAddress" className="text-slate-300">Office Physical Address</Label>
                  <Input
                    id="contactAddress"
                    value={contactAddress}
                    onChange={(e) => setContactAddress(e.target.value)}
                    placeholder="e.g. 1st Floor, Media Complex, Kurnool, Andhra Pradesh - 518001"
                    className="bg-slate-950 border-slate-800 text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="editorialEmail" className="text-slate-300">Editorial & Corrections Email</Label>
                  <Input
                    id="editorialEmail"
                    type="email"
                    value={editorialEmail}
                    onChange={(e) => setEditorialEmail(e.target.value)}
                    placeholder="editorial@yourdomain.com"
                    className="bg-slate-950 border-slate-800 text-white"
                  />
                  <p className="text-[11px] text-slate-500">Renders on the public Corrections Policy and Contact pages.</p>
                </div>
              </CardContent>

              <CardFooter className="flex justify-between border-t border-slate-800 pt-4">
                <Button variant="ghost" size="sm" onClick={() => setCurrentStep(3)} className="text-slate-400 hover:text-white">
                  <ArrowLeft className="size-4 mr-2" /> Back
                </Button>
                <Button
                  onClick={() => setCurrentStep(5)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                >
                  Continue to Social Channels <ArrowRight className="size-4 ml-2" />
                </Button>
              </CardFooter>
            </>
          )}

          {/* STEP 5: Social Media Channels */}
          {currentStep === 5 && (
            <>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <Share2 className="size-5" />
                  </div>
                  <div>
                    <CardTitle className="text-xl text-white">Social Media Channels</CardTitle>
                    <CardDescription className="text-slate-400">
                      Links displayed in the site header, mobile navigation, footer, and Organization schema.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="twitterUrl" className="text-slate-300">Twitter / X URL</Label>
                    <Input
                      id="twitterUrl"
                      value={twitterUrl}
                      onChange={(e) => setTwitterUrl(e.target.value)}
                      placeholder="https://x.com/yourhandle"
                      className="bg-slate-950 border-slate-800 text-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="facebookUrl" className="text-slate-300">Facebook Page URL</Label>
                    <Input
                      id="facebookUrl"
                      value={facebookUrl}
                      onChange={(e) => setFacebookUrl(e.target.value)}
                      placeholder="https://facebook.com/yourpage"
                      className="bg-slate-950 border-slate-800 text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="youtubeUrl" className="text-slate-300">YouTube Channel URL</Label>
                    <Input
                      id="youtubeUrl"
                      value={youtubeUrl}
                      onChange={(e) => setYoutubeUrl(e.target.value)}
                      placeholder="https://youtube.com/@yourchannel"
                      className="bg-slate-950 border-slate-800 text-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="instagramUrl" className="text-slate-300">Instagram Profile URL</Label>
                    <Input
                      id="instagramUrl"
                      value={instagramUrl}
                      onChange={(e) => setInstagramUrl(e.target.value)}
                      placeholder="https://instagram.com/yourprofile"
                      className="bg-slate-950 border-slate-800 text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="whatsappNumber" className="text-slate-300">WhatsApp Channel / Group Link</Label>
                    <Input
                      id="whatsappNumber"
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="https://whatsapp.com/channel/... or phone"
                      className="bg-slate-950 border-slate-800 text-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="telegramUrl" className="text-slate-300">Telegram Channel URL</Label>
                    <Input
                      id="telegramUrl"
                      value={telegramUrl}
                      onChange={(e) => setTelegramUrl(e.target.value)}
                      placeholder="https://t.me/yourchannel"
                      className="bg-slate-950 border-slate-800 text-white"
                    />
                  </div>
                </div>
              </CardContent>

              <CardFooter className="flex justify-between border-t border-slate-800 pt-4">
                <Button variant="ghost" size="sm" onClick={() => setCurrentStep(4)} className="text-slate-400 hover:text-white">
                  <ArrowLeft className="size-4 mr-2" /> Back
                </Button>
                <Button
                  onClick={() => setCurrentStep(6)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                >
                  Continue to APIs & Monetization <ArrowRight className="size-4 ml-2" />
                </Button>
              </CardFooter>
            </>
          )}

          {/* STEP 6: APIs & Monetization */}
          {currentStep === 6 && (
            <>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <Radio className="size-5" />
                  </div>
                  <div>
                    <CardTitle className="text-xl text-white">Third-Party APIs & Monetization</CardTitle>
                    <CardDescription className="text-slate-400">
                      Configure Google AdSense, web push notifications, and analytics integration keys.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Google AdSense Section */}
                <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/50 space-y-3">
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
                    <Label htmlFor="googleAdSenseId" className="text-slate-300 text-xs">AdSense Publisher ID</Label>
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
                  <Label htmlFor="onesignalAppId" className="text-slate-300">OneSignal App ID (Web Push Notifications)</Label>
                  <Input
                    id="onesignalAppId"
                    value={onesignalAppId}
                    onChange={(e) => setOnesignalAppId(e.target.value)}
                    placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                    className="bg-slate-950 border-slate-800 text-white font-mono text-xs"
                  />
                  <p className="text-[11px] text-slate-500">Allows visitors to subscribe to breaking news alerts on desktop and mobile.</p>
                </div>

                {/* Microsoft Clarity & Search Console */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="clarityProjectId" className="text-slate-300">Microsoft Clarity Project ID</Label>
                    <Input
                      id="clarityProjectId"
                      value={clarityProjectId}
                      onChange={(e) => setClarityProjectId(e.target.value)}
                      placeholder="e.g. k7j4mn9x"
                      className="bg-slate-950 border-slate-800 text-white font-mono text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="googleSiteVerification" className="text-slate-300">Google Search Console Verification</Label>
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

              <CardFooter className="flex justify-between border-t border-slate-800 pt-4">
                <Button variant="ghost" size="sm" onClick={() => setCurrentStep(5)} className="text-slate-400 hover:text-white">
                  <ArrowLeft className="size-4 mr-2" /> Back
                </Button>
                <Button
                  onClick={handleCompleteSetup}
                  disabled={actionLoading}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-lg shadow-emerald-500/20"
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
                <div className="text-slate-400 pt-1">Template: <span className="text-emerald-400 font-semibold">{TEMPLATE_PRESETS.find(p => p.id === themeTemplate)?.name || "Broadsheet"}</span></div>
                <div className="text-slate-500 pt-1">Setup route is permanently locked for security.</div>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <Button
                  onClick={() => router.push("/admin/login")}
                  className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-500 text-white font-medium px-6"
                >
                  Go to Admin Login <ArrowRight className="size-4 ml-2" />
                </Button>
                <Button
                  variant="outline"
                  onClick={() => router.push("/")}
                  className="w-full sm:w-auto border-slate-700 text-slate-300 hover:text-white"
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
