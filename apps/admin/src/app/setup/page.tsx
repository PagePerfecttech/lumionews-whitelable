"use client";

import { useEffect, useState } from "react";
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
}

export default function SetupWizardPage() {
  const router = useRouter();

  // Wizard Step: 1 = DB Check, 2 = Admin Account, 3 = Branding, 4 = Success
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);

  // Admin Account State
  const [adminName, setAdminName] = useState<string>("Super Admin");
  const [adminEmail, setAdminEmail] = useState<string>("");
  const [adminPassword, setAdminPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);

  // Branding State
  const [siteTitle, setSiteTitle] = useState<string>("LumioNews");
  const [siteTitleLocal, setSiteTitleLocal] = useState<string>("");
  const [brandColor, setBrandColor] = useState<string>("#C41E3A");
  const [logoUrl, setLogoUrl] = useState<string>("");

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
        toast.success(
          data.message || "Database tables & seed categories created!"
        );
        setStatus((prev) =>
          prev ? { ...prev, tablesExist: true } : null
        );
        setCurrentStep(2);
      } else {
        toast.error(data.error || "Database initialization failed.");
      }
    } catch (err: any) {
      toast.error("Failed to run database initialization: " + err.message);
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCompleteSetup(e: React.FormEvent) {
    e.preventDefault();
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
    if (!siteTitle.trim()) {
      toast.error("Publication title is required.");
      return;
    }

    setActionLoading(true);
    try {
      const payload = {
        name: adminName.trim(),
        email: adminEmail.trim(),
        password: adminPassword,
        siteTitle: siteTitle.trim(),
        siteTitleLocal: siteTitleLocal.trim() || undefined,
        brandColor: brandColor.trim() || "#C41E3A",
        logoUrl: logoUrl.trim() || undefined,
      };

      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "complete", data: payload }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success("Setup complete! Your admin account is ready.");
        setCompletedEmail(adminEmail);
        setCurrentStep(4);
      } else {
        toast.error(data.error || "Setup failed.");
      }
    } catch (err: any) {
      toast.error("Setup request failed: " + err.message);
    } finally {
      setActionLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center items-center p-4 sm:p-6 selection:bg-rose-600 selection:text-white">
      {/* Background Glow */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] from-rose-950/30 via-slate-950 to-slate-950 pointer-events-none -z-10" />

      {/* Main Container */}
      <div className="w-full max-w-2xl">
        {/* Header Branding */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-semibold uppercase tracking-wider mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            1-Click Publication Setup
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            LumioNews Admin Setup
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Initialize database tables, create your master admin account, and
            customize branding in under 60 seconds.
          </p>
        </div>

        {/* Wizard Step Indicator */}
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
              <span>1. Database</span>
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
              <span>3. Branding</span>
            </div>
          </div>
        )}

        {/* Card Body */}
        <Card className="bg-slate-900/80 border-slate-800 backdrop-blur-xl shadow-2xl">
          {loadingStatus ? (
            <div className="py-20 flex flex-col items-center justify-center text-center">
              <Loader2 className="w-8 h-8 text-rose-500 animate-spin mb-3" />
              <p className="text-sm text-slate-400">
                Inspecting database and environment configuration...
              </p>
            </div>
          ) : currentStep === 1 ? (
            /* STEP 1: Database Status & Migration */
            <>
              <CardHeader>
                <CardTitle className="text-xl text-white flex items-center gap-2">
                  <Database className="w-5 h-5 text-rose-500" />
                  Database Connection & Schema
                </CardTitle>
                <CardDescription className="text-slate-400 text-sm">
                  We check your PostgreSQL connection and prepare the 54 core
                  publication tables.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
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
                        <CheckCircle2 className="w-4 h-4" /> Ready (54 Tables)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-amber-400 font-medium">
                        <AlertCircle className="w-4 h-4" /> Empty / Pending
                        Initialization
                      </span>
                    )}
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
            /* STEP 2: Super Admin Account Creation */
            <>
              <CardHeader>
                <CardTitle className="text-xl text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-rose-500" />
                  Create Master Administrator Account
                </CardTitle>
                <CardDescription className="text-slate-400 text-sm">
                  This user will have full access to manage news, reporters,
                  epaper, ads, and settings.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs text-slate-300">
                    Administrator Full Name
                  </Label>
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
                      toast.error(
                        "Password must be at least 8 characters long."
                      );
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
            /* STEP 3: Publication Branding */
            <form onSubmit={handleCompleteSetup}>
              <CardHeader>
                <CardTitle className="text-xl text-white flex items-center gap-2">
                  <Palette className="w-5 h-5 text-rose-500" />
                  Publication Branding & Identity
                </CardTitle>
                <CardDescription className="text-slate-400 text-sm">
                  Customize the name, local language title, and brand colors for
                  your portal.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-300">
                      Publication Title (English)
                    </Label>
                    <Input
                      value={siteTitle}
                      onChange={(e) => setSiteTitle(e.target.value)}
                      placeholder="Rayalaseema News"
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
                      placeholder="రాయలసీమ న్యూస్"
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
                      Logo URL (Optional)
                    </Label>
                    <Input
                      value={logoUrl}
                      onChange={(e) => setLogoUrl(e.target.value)}
                      placeholder="https://.../logo.png"
                      className="bg-slate-950 border-slate-800 text-white"
                    />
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
                  disabled={actionLoading}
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

