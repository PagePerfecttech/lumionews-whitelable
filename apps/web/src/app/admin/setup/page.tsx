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
} from "lucide-react";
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
  };
}

export default function SetupWizardPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Wizard Step: 1 = DB & Storage Check, 2 = Admin Account, 3 = Branding, 4 = Success
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [uploadingLogo, setUploadingLogo] = useState<boolean>(false);
  const [showManualUrl, setShowManualUrl] = useState<boolean>(false);

  // Admin Account State
  const [adminName, setAdminName] = useState<string>("Super Admin");
  const [adminEmail, setAdminEmail] = useState<string>("");
  const [adminPassword, setAdminPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);

  // Branding State
  const [siteTitle, setSiteTitle] = useState<string>("LumiNews");
  const [siteTitleLocal, setSiteTitleLocal] = useState<string>("లూమినీవ్స్");
  const [brandColor, setBrandColor] = useState<string>("#C41E3A");
  const [logoUrl, setLogoUrl] = useState<string>("");
  const [logoStorageProvider, setLogoStorageProvider] = useState<string>("");

  // Completed Details
  const [completedEmail, setCompletedEmail] = useState<string>("");

  useEffect(() => {
    checkStatus();
  }, []);

  async function checkStatus() {
    setLoadingStatus(true);
    try {
      const res = await fetch("/api/setup");
      const data = await res.json();
      if (data.success && data.status) {
        setStatus(data.status);
        if (data.status.hasAdmin) {
          // System already initialized - lock wizard
          setCurrentStep(4);
        }
      } else {
        toast.error(data.error || "Failed to inspect database setup.");
      }
    } catch (err: any) {
      toast.error("Could not reach setup service: " + err.message);
    } finally {
      setLoadingStatus(false);
    }
  }

  async function handleInitDatabase() {
    setActionLoading(true);
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "init-db" }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || "Database tables initialized successfully!");
        await checkStatus();
        setCurrentStep(2);
      } else {
        toast.error(data.error || "Database initialization failed.");
      }
    } catch (err: any) {
      toast.error("Error running database setup: " + err.message);
    } finally {
      setActionLoading(false);
    }
  }

  async function handleLogoFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Logo file must be smaller than 5MB.");
      return;
    }

    setUploadingLogo(true);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (data.success && data.url) {
        setLogoUrl(data.url);
        setLogoStorageProvider(data.provider || "Storage");
        toast.success(`Logo uploaded successfully (${data.provider || "Cloud"})`);
        if (data.notice) {
          toast.info(data.notice);
        }
      } else {
        toast.error(data.error || "Failed to upload logo.");
      }
    } catch (err: any) {
      toast.error("Upload error: " + err.message);
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  function handleRemoveLogo() {
    setLogoUrl("");
    setLogoStorageProvider("");
  }

  async function handleCompleteSetup(e: React.FormEvent) {
    e.preventDefault();

    if (!siteTitle.trim()) {
      toast.error("Please enter a publication title.");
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
            name: adminName,
            email: adminEmail,
            password: adminPassword,
            siteTitle: siteTitle.trim(),
            siteTitleLocal: siteTitleLocal.trim() || undefined,
            brandColor: brandColor.trim() || "#C41E3A",
            logoUrl: logoUrl.trim() || undefined,
          },
        }),
      });

      const data = await res.json();
      if (data.success) {
        setCompletedEmail(data.adminEmail || adminEmail);
        toast.success("Platform initialized! Setup is now complete.");
        setCurrentStep(4);
      } else {
        toast.error(data.error || "Failed to finalize setup.");
      }
    } catch (err: any) {
      toast.error("Setup error: " + err.message);
    } finally {
      setActionLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6 selection:bg-rose-500/30">
      {/* Background Glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-[25%] -left-[10%] w-[500px] h-[500px] rounded-full bg-rose-600/10 blur-[120px]" />
        <div className="absolute -bottom-[25%] -right-[10%] w-[500px] h-[500px] rounded-full bg-indigo-600/10 blur-[120px]" />
      </div>

      <div className="relative w-full max-w-2xl">
        {/* Header Branding */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-semibold mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            LumiNews White-Label News Platform
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            1-Click Platform Setup
          </h1>
          <p className="text-slate-400 text-xs sm:text-sm mt-1">
            Initialize your database, check Cloudflare R2 storage, and launch your publication.
          </p>
        </div>

        {/* Step Tabs */}
        {currentStep < 4 && (
          <div className="grid grid-cols-3 gap-2 mb-6">
            <div
              className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-medium transition-all ${
                currentStep === 1
                  ? "bg-rose-500/10 border-rose-500/40 text-rose-300"
                  : currentStep > 1
                  ? "bg-slate-900 border-emerald-500/30 text-emerald-400"
                  : "bg-slate-900/50 border-slate-800 text-slate-500"
              }`}
            >
              <Database className="w-4 h-4 shrink-0" />
              <span>1. Database & Storage</span>
            </div>
            <div
              className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-medium transition-all ${
                currentStep === 2
                  ? "bg-rose-500/10 border-rose-500/40 text-rose-300"
                  : currentStep > 2
                  ? "bg-slate-900 border-emerald-500/30 text-emerald-400"
                  : "bg-slate-900/50 border-slate-800 text-slate-500"
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>2. Super Admin</span>
            </div>
            <div
              className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-medium transition-all ${
                currentStep === 3
                  ? "bg-rose-500/10 border-rose-500/40 text-rose-300"
                  : "bg-slate-900/50 border-slate-800 text-slate-500"
              }`}
            >
              <Palette className="w-4 h-4 shrink-0" />
              <span>3. Branding & Logo</span>
            </div>
          </div>
        )}

        {/* Card Body */}
        <Card className="bg-slate-900/80 border-slate-800 backdrop-blur-xl shadow-2xl">
          {loadingStatus ? (
            <div className="py-20 flex flex-col items-center justify-center text-center">
              <Loader2 className="w-8 h-8 text-rose-500 animate-spin mb-3" />
              <p className="text-sm text-slate-400">
                Inspecting database, Cloudflare R2, and environment configuration...
              </p>
            </div>
          ) : currentStep === 1 ? (
            /* STEP 1: Database Status, Schema, & Storage Check */
            <>
              <CardHeader>
                <CardTitle className="text-xl text-white flex items-center gap-2">
                  <Database className="w-5 h-5 text-rose-500" />
                  Database Connection & Media Storage
                </CardTitle>
                <CardDescription className="text-slate-400 text-sm">
                  Verify PostgreSQL connectivity, Cloudflare R2 media bucket, and initialize all 54 core tables.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Database Connectivity Card */}
                <div className="p-4 rounded-lg bg-slate-950/60 border border-slate-800/80 space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-400">Database Connection:</span>
                    {status?.databaseConnected ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                        <CheckCircle2 className="w-4 h-4" /> Connected
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-rose-400 font-medium">
                        <AlertCircle className="w-4 h-4" /> Connection Failed
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-400">Host / Target:</span>
                    <span className="font-mono text-xs text-slate-200">
                      {status?.databaseHost || "DATABASE_URL"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-400">Tables Installed:</span>
                    {status?.tablesExist ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                        <CheckCircle2 className="w-4 h-4" /> Ready (54 Tables Active)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-amber-400 font-medium">
                        <AlertCircle className="w-4 h-4" /> Empty / Pending Initialization
                      </span>
                    )}
                  </div>
                </div>

                {/* Cloudflare R2 Storage Status Card */}
                <div className="p-4 rounded-lg bg-slate-950/60 border border-slate-800/80 space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <HardDrive className="w-4 h-4 text-indigo-400" /> Cloudflare R2 Media Storage:
                    </span>
                    {status?.storage?.isR2 ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                        <CheckCircle2 className="w-4 h-4" /> Connected
                      </span>
                    ) : status?.storage?.isAzure ? (
                      <span className="inline-flex items-center gap-1.5 text-sky-400 font-medium">
                        <CheckCircle2 className="w-4 h-4" /> Connected (Azure)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-amber-400 font-medium">
                        <AlertCircle className="w-4 h-4" /> Not Configured
                      </span>
                    )}
                  </div>

                  {status?.storage?.isR2 && (
                    <>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-400">R2 Bucket:</span>
                        <span className="font-mono text-xs text-indigo-300">
                          {status.storage.bucketName}
                        </span>
                      </div>
                      {status.storage.publicUrl && (
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-slate-400">Public Media CDN:</span>
                          <span className="font-mono text-xs text-indigo-300 truncate max-w-[280px]">
                            {status.storage.publicUrl}
                          </span>
                        </div>
                      )}
                    </>
                  )}

                  {!status?.storage?.configured && status?.storage?.missingR2Vars && status.storage.missingR2Vars.length > 0 && (
                    <div className="pt-2 border-t border-slate-800/60">
                      <p className="text-xs text-slate-400 mb-2">
                        Missing Cloudflare R2 environment variables in Vercel:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {status.storage.missingR2Vars.map((v) => (
                          <span
                            key={v}
                            className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[11px] font-mono text-amber-300"
                          >
                            {v}
                          </span>
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-2">
                        Note: You can still complete setup now! Images will use embedded previews until R2 is added.
                      </p>
                    </div>
                  )}
                </div>

                {/* Core Env Health Check */}
                <div className="p-3 rounded-lg bg-slate-950/40 border border-slate-800/60 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${status?.env?.databaseUrl ? "bg-emerald-400" : "bg-rose-400"}`} />
                    <span className="text-slate-300">DATABASE_URL</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${status?.env?.nextAuthSecret ? "bg-emerald-400" : "bg-amber-400"}`} />
                    <span className="text-slate-300">AUTH_SECRET</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${status?.env?.geminiKey ? "bg-emerald-400" : "bg-slate-500"}`} />
                    <span className="text-slate-300">GEMINI_AI (Opt)</span>
                  </div>
                </div>

                {!status?.databaseConnected && (
                  <div className="p-3 rounded bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                    Could not connect to PostgreSQL. Please make sure
                    <code className="mx-1 px-1 rounded bg-slate-900 text-rose-200">
                      DATABASE_URL
                    </code>
                    is configured in your Vercel Environment Variables.
                  </div>
                )}
              </CardContent>
              <CardFooter className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                {status?.tablesExist ? (
                  <Button
                    onClick={() => setCurrentStep(2)}
                    className="bg-rose-600 hover:bg-rose-700 text-white"
                  >
                    Next: Super Admin Account
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                ) : (
                  <Button
                    onClick={handleInitDatabase}
                    disabled={!status?.databaseConnected || actionLoading}
                    className="bg-rose-600 hover:bg-rose-700 text-white"
                  >
                    {actionLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Applying Tables & Seed Metadata...
                      </>
                    ) : (
                      <>
                        Initialize Database Schema
                        <ArrowRight className="w-4 h-4 ml-2" />
                      </>
                    )}
                  </Button>
                )}
              </CardFooter>
            </>
          ) : currentStep === 2 ? (
            /* STEP 2: Super Admin Account */
            <>
              <CardHeader>
                <CardTitle className="text-xl text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-rose-500" />
                  Create Master Administrator Account
                </CardTitle>
                <CardDescription className="text-slate-400 text-sm">
                  This user will have full access to publish, manage staff, edit CMS pages, and configure settings.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs text-slate-300">Full Name</Label>
                  <Input
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="Chief Editor"
                    className="bg-slate-950 border-slate-800 text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs text-slate-300">
                    Email Address (Login Username)
                  </Label>
                  <Input
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@yourpublication.com"
                    className="bg-slate-950 border-slate-800 text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-300">Password</Label>
                    <div className="relative">
                      <Input
                        type={showPassword ? "text" : "password"}
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="At least 8 characters"
                        className="bg-slate-950 border-slate-800 text-white pr-9"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-300">
                      Confirm Password
                    </Label>
                    <Input
                      type={showPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      className="bg-slate-950 border-slate-800 text-white"
                    />
                  </div>
                </div>
              </CardContent>
              <CardFooter className="flex justify-between gap-3 pt-4 border-t border-slate-800">
                <Button
                  variant="outline"
                  onClick={() => setCurrentStep(1)}
                  className="border-slate-800 text-slate-300 hover:bg-slate-800"
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <Button
                  onClick={() => {
                    if (!adminEmail.includes("@")) {
                      toast.error("Please enter a valid email address.");
                      return;
                    }
                    if (adminPassword.length < 8) {
                      toast.error("Password must be at least 8 characters long.");
                      return;
                    }
                    if (adminPassword !== confirmPassword) {
                      toast.error("Passwords do not match.");
                      return;
                    }
                    setCurrentStep(3);
                  }}
                  className="bg-rose-600 hover:bg-rose-700 text-white"
                >
                  Next: Publication Branding
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </CardFooter>
            </>
          ) : currentStep === 3 ? (
            /* STEP 3: Publication Branding & Direct Logo Upload */
            <form onSubmit={handleCompleteSetup}>
              <CardHeader>
                <CardTitle className="text-xl text-white flex items-center gap-2">
                  <Palette className="w-5 h-5 text-rose-500" />
                  Publication Branding & Logo Upload
                </CardTitle>
                <CardDescription className="text-slate-400 text-sm">
                  Upload your brand logo, set your publication name, and customize your primary theme color.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-300">
                      Publication Title (English)
                    </Label>
                    <Input
                      value={siteTitle}
                      onChange={(e) => setSiteTitle(e.target.value)}
                      placeholder="LumiNews"
                      className="bg-slate-950 border-slate-800 text-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-300">
                      Native / Local Title (e.g. Telugu)
                    </Label>
                    <Input
                      value={siteTitleLocal}
                      onChange={(e) => setSiteTitleLocal(e.target.value)}
                      placeholder="లూమినీవ్స్"
                      className="bg-slate-950 border-slate-800 text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-300">
                      Brand Accent Color
                    </Label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={brandColor}
                        onChange={(e) => setBrandColor(e.target.value)}
                        className="w-10 h-10 rounded cursor-pointer border border-slate-700 bg-transparent"
                      />
                      <Input
                        value={brandColor}
                        onChange={(e) => setBrandColor(e.target.value)}
                        placeholder="#C41E3A"
                        className="bg-slate-950 border-slate-800 text-white font-mono"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-300">
                      Developer / Agency Credit
                    </Label>
                    <Input
                      disabled
                      value="LumioVex (https://lumiovex.com)"
                      className="bg-slate-950/60 border-slate-800/60 text-slate-400 text-xs"
                    />
                  </div>
                </div>

                {/* Direct Logo Upload Section */}
                <div className="space-y-2 pt-2 border-t border-slate-800/80">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4 text-rose-500" /> Publication Logo
                    </Label>
                    {logoUrl && (
                      <span className="text-[11px] text-emerald-400 font-medium flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Logo Ready {logoStorageProvider ? `(${logoStorageProvider})` : ""}
                      </span>
                    )}
                  </div>

                  {logoUrl ? (
                    /* Live Preview Box */
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        {/* Dark backdrop preview */}
                        <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center min-w-[120px] max-w-[180px]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={logoUrl}
                            alt="Uploaded Logo"
                            className="h-10 max-h-12 w-auto object-contain"
                          />
                        </div>
                        {/* Light backdrop preview */}
                        <div className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-center min-w-[120px] max-w-[180px]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={logoUrl}
                            alt="Uploaded Logo Light"
                            className="h-10 max-h-12 w-auto object-contain"
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={uploadingLogo}
                          className="border-slate-700 text-slate-200 hover:bg-slate-800 text-xs"
                        >
                          Change Logo
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={handleRemoveLogo}
                          className="text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 text-xs"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  ) : (
                    /* Upload Drag & Drop Area */
                    <div
                      onClick={() => !uploadingLogo && fileInputRef.current?.click()}
                      className="border-2 border-dashed border-slate-800 hover:border-rose-500/60 rounded-xl p-6 text-center cursor-pointer transition-colors bg-slate-950/40 hover:bg-slate-900/40"
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        className="hidden"
                        onChange={handleLogoFileUpload}
                      />
                      {uploadingLogo ? (
                        <div className="flex flex-col items-center justify-center py-2">
                          <Loader2 className="w-7 h-7 text-rose-500 animate-spin mb-2" />
                          <p className="text-sm font-medium text-slate-200">
                            Uploading logo to storage...
                          </p>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center">
                          <div className="w-10 h-10 rounded-full bg-rose-500/10 flex items-center justify-center text-rose-400 mb-2">
                            <UploadCloud className="w-5 h-5" />
                          </div>
                          <p className="text-sm font-semibold text-slate-200">
                            Click to upload your logo file
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            PNG, SVG, WebP, or JPEG (transparent background recommended, max 5MB)
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Manual URL Link Toggle */}
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowManualUrl(!showManualUrl)}
                      className="text-[11px] text-slate-400 hover:text-rose-300 underline underline-offset-4"
                    >
                      {showManualUrl ? "Hide manual URL input" : "Or enter external logo URL directly"}
                    </button>
                    {showManualUrl && (
                      <div className="mt-2 space-y-1">
                        <Input
                          value={logoUrl}
                          onChange={(e) => setLogoUrl(e.target.value)}
                          placeholder="https://your-cdn.com/logo.png"
                          className="bg-slate-950 border-slate-800 text-white text-xs font-mono"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
              <CardFooter className="flex justify-between gap-3 pt-4 border-t border-slate-800">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCurrentStep(2)}
                  className="border-slate-800 text-slate-300 hover:bg-slate-800"
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <Button
                  type="submit"
                  disabled={actionLoading || uploadingLogo}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {actionLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Provisioning Setup...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 mr-2" />
                      Complete Setup & Launch
                    </>
                  )}
                </Button>
              </CardFooter>
            </form>
          ) : (
            /* STEP 4: Success / Setup Locked */
            <>
              <CardHeader className="text-center pb-2">
                <div className="mx-auto w-12 h-12 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mb-3">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <CardTitle className="text-2xl text-white">
                  {status?.hasAdmin
                    ? "Setup Is Complete & Secured"
                    : "Setup Completed Successfully!"}
                </CardTitle>
                <CardDescription className="text-slate-400 text-sm max-w-md mx-auto">
                  {status?.hasAdmin
                    ? "Your publication is already configured with an administrator account. The setup wizard is permanently locked for security."
                    : "Your database tables, seed taxonomy, branding, and master administrator account have been created."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                <div className="p-4 rounded-lg bg-slate-950/60 border border-slate-800/80 text-sm space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Security Status:</span>
                    <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                      <Lock className="w-3.5 h-3.5" /> Wizard Locked
                    </span>
                  </div>
                  {completedEmail && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Admin Username:</span>
                      <span className="font-mono text-white text-xs">
                        {completedEmail}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Database Tables:</span>
                    <span className="text-emerald-400 font-medium">
                      54 Tables Active
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Media Storage:</span>
                    <span className="text-emerald-400 font-medium">
                      {status?.storage?.provider || "Configured"}
                    </span>
                  </div>
                </div>
              </CardContent>
              <CardFooter className="flex justify-center pt-2">
                <Button
                  onClick={() => router.push("/login")}
                  className="w-full sm:w-auto bg-rose-600 hover:bg-rose-700 text-white px-8"
                >
                  Proceed to Admin Login
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </CardFooter>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
