"use client";

import { useState } from "react";
import {
  CreditCard,
  CheckCircle2,
  Lock,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  Zap,
  Layers,
  ArrowRight,
  Clock,
  Sparkles,
} from "lucide-react";
import type { LicenseInfo } from "@/lib/saas-license";

interface CatalogPlan {
  code: string;
  name: string;
  priceFormatted: string;
  amount: number;
  currency: string;
  billingCycle: string;
  description: string;
  isPopular?: boolean;
  features: Array<{
    key: string;
    name: string;
    included: boolean;
    note?: string;
    highlight?: boolean;
  }>;
}

interface SubscriptionCockpitProps {
  license: LicenseInfo;
  availablePlans: CatalogPlan[];
  lockedFeature?: string;
  maskedKey: string;
}

export function SubscriptionCockpit({
  license: initialLicense,
  availablePlans,
  lockedFeature,
  maskedKey,
}: SubscriptionCockpitProps) {
  const [license, setLicense] = useState<LicenseInfo>(initialLicense);
  const [isRenewing, setIsRenewing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Expiration calculations
  const validUntilDate = license.validUntil ? new Date(license.validUntil) : null;
  const now = new Date();
  const msRemaining = validUntilDate ? validUntilDate.getTime() - now.getTime() : null;
  const daysRemaining = msRemaining !== null ? Math.ceil(msRemaining / (1000 * 60 * 60 * 24)) : null;

  const isExpired = daysRemaining !== null && daysRemaining <= 0;
  const isExpiringSoon = daysRemaining !== null && daysRemaining > 0 && daysRemaining <= 7;
  const isGracePeriod = license.status === "GRACE_PERIOD";

  // Feature status evaluator
  const features = license.features || {};

  const featureList = [
    {
      key: "webPortal",
      title: "Web News Portal & Admin CMS",
      description: "Full responsive publication site, article editor, media manager, categories & desks.",
      enabled: true,
      category: "Core",
    },
    {
      key: "enableBreakingNews",
      title: "Breaking News Live Ticker",
      description: "Urgent red flash ticker on desktop and mobile web headers.",
      enabled: true,
      category: "Core",
    },
    {
      key: "enableLiveTv",
      title: "24x7 Live TV Stream Player",
      description: "Embedded YouTube live video player for 24-hour live channel broadcasting.",
      enabled: features.enableLiveTv !== false,
      category: "Broadcast",
    },
    {
      key: "enableYouTubeSync",
      title: "YouTube Channel Auto-Sync & Video IQ",
      description: "Automatic background syncing of channel uploads and editorial conversion to news stories.",
      enabled: features.enableYouTubeSync !== false,
      category: "Broadcast",
    },
    {
      key: "enableMandiRates",
      title: "Mandi Market Rates Widget",
      description: "Daily agricultural crop and market price monitoring for AP & Telangana farmers.",
      enabled: features.enableMandiRates !== false,
      category: "Hyperlocal",
    },
    {
      key: "enablePreciousMetals",
      title: "Gold & Silver Live Bullion Rates",
      description: "22K, 24K gold and silver per-gram rates displayed in public ticker and rate cards.",
      enabled: features.enablePreciousMetals !== false,
      category: "Hyperlocal",
    },
    {
      key: "enablePolls",
      title: "Interactive Reader Polls",
      description: "Public opinion polls with real-time voting analytics and anti-bot IP tracking.",
      enabled: features.enablePolls !== false,
      category: "Engagement",
    },
    {
      key: "enableEpaper",
      title: "Digital PDF ePaper Edition & Archive",
      description: "High-resolution digital paper reader, page crop & share, edition calendar, and ePaper ad insertions.",
      enabled: Boolean(features.enableEpaper),
      category: "Print",
      requiredPlan: "Website Pro (₹599/mo)",
    },
    {
      key: "enableMobileApi",
      title: "Consumer Mobile App (Android / iOS)",
      description: "REST API feeds, mobile reader authentication, native comments, and push notifications.",
      enabled: Boolean(features.enableMobileApi),
      category: "Mobile",
      requiredPlan: "Newsroom Suite (₹999/mo)",
    },
  ];

  // Trigger Renewal
  const handleRenewNow = async () => {
    setIsRenewing(true);
    setErrorMessage(null);
    try {
      // First check if paymentUrl is already cached
      if (license.paymentUrl && license.paymentUrl.startsWith("http")) {
        window.open(license.paymentUrl, "_blank", "noopener,noreferrer");
        setIsRenewing(false);
        return;
      }

      // Contact renewal endpoint
      const res = await fetch("/api/admin/subscription", { method: "POST" });
      const data = await res.json().catch(() => ({}));

      if (data.success && data.paymentUrl) {
        setLicense((prev) => ({ ...prev, paymentUrl: data.paymentUrl }));
        window.open(data.paymentUrl, "_blank", "noopener,noreferrer");
      } else {
        const hubBilling = license.paymentUrl || `${license.hubUrl || "https://app.smsinfotek.in"}/billing`;
        window.open(hubBilling, "_blank", "noopener,noreferrer");
      }
    } catch {
      const hubBilling = license.paymentUrl || `${license.hubUrl || "https://app.smsinfotek.in"}/billing`;
      window.open(hubBilling, "_blank", "noopener,noreferrer");
    } finally {
      setIsRenewing(false);
    }
  };

  // Sync with Central Hub
  const handleSyncStatus = async () => {
    setIsSyncing(true);
    setSyncMessage(null);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/admin/subscription?sync=true");
      const data = await res.json();
      if (data.success && data.license) {
        setLicense(data.license);
        setSyncMessage("License synchronized with Central Hub successfully.");
        setTimeout(() => setSyncMessage(null), 4000);
      } else {
        setErrorMessage(data.error || "Could not sync license. Central Hub may be offline.");
      }
    } catch (err: any) {
      setErrorMessage(err?.message || "Network error during sync.");
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Locked Feature Alert (triggered if user navigated to a feature not in their plan) */}
      {lockedFeature && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
          <div className="p-2 bg-amber-100 rounded-lg text-amber-700">
            <Lock className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h4 className="text-sm font-bold text-amber-900">
              Module Locked on Current Plan: {lockedFeature.toUpperCase()}
            </h4>
            <p className="text-xs text-amber-700 mt-1">
              {lockedFeature === "epaper" &&
                "The Digital ePaper publishing suite requires the 'Website Pro + ePaper' plan (₹599/mo). Upgrade to unlock PDF uploads, flipbook reader, and edition cropping."}
              {lockedFeature === "mobile" &&
                "Mobile App APIs and Reader App comment moderation require the 'Newsroom Suite + Mobile Apps' plan (₹999/mo)."}
              {lockedFeature !== "epaper" &&
                lockedFeature !== "mobile" &&
                `This module (${lockedFeature}) is not included in your current subscription tier. Upgrade your package below to unlock it.`}
            </p>
          </div>
        </div>
      )}

      {/* Sync Success Banner */}
      {syncMessage && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center gap-2 text-emerald-800 text-sm">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{syncMessage}</span>
        </div>
      )}

      {/* Error Alert */}
      {errorMessage && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-rose-800 text-sm">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <a
            href={license.paymentUrl || `${license.hubUrl || "https://app.smsinfotek.in"}/billing`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white font-semibold text-xs hover:bg-rose-700 transition flex items-center justify-center gap-1.5 self-start sm:self-auto shrink-0"
          >
            Open Central SaaS Portal <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {/* Executive Hero: Current Subscription Card */}
      <div className="bg-white border border-gray-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="p-6 md:p-8 bg-gradient-to-r from-gray-900 via-gray-800 to-gray-900 text-white">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-md bg-white/10 text-white/80 border border-white/10">
                  Current Active Plan
                </span>
                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-md ${license.status === "ACTIVE"
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                      : isGracePeriod
                        ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                        : "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                    }`}
                >
                  ● {license.status}
                </span>
              </div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-white">
                {license.planName || "Website Basic Plan"}
              </h1>
              <p className="text-sm text-gray-300">
                Managed securely by Lumio SaaS Master Control Plane (
                <span className="text-gray-200 font-mono text-xs">{maskedKey}</span>)
              </p>
            </div>

            {/* Price & Renewal Actions */}
            <div className="flex flex-col sm:flex-row md:flex-col items-start md:items-end justify-between gap-3 bg-white/5 p-4 rounded-xl border border-white/10">
              <div className="text-left md:text-right">
                <span className="text-xs text-gray-400 block font-medium">Monthly Fee</span>
                <span className="text-3xl font-extrabold text-white">
                  ₹{((license.amount || 49900) / 100).toLocaleString("en-IN")}
                  <span className="text-xs font-normal text-gray-300"> / month</span>
                </span>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  onClick={handleRenewNow}
                  disabled={isRenewing}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-gray-950 font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition cursor-pointer disabled:opacity-50"
                >
                  <CreditCard className="w-4 h-4" />
                  {isRenewing ? "Opening Razorpay..." : "Renew / Pay Now"}
                </button>

                <button
                  onClick={handleSyncStatus}
                  disabled={isSyncing}
                  title="Refresh License Cache from Central Hub"
                  className="p-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncing ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>
          </div>

          {/* Expiration Progress Bar */}
          <div className="mt-8 pt-6 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <span className="text-gray-400 block mb-1">Billing Period</span>
              <span className="font-semibold text-white">Monthly Auto-Renewal (Paise)</span>
            </div>
            <div>
              <span className="text-gray-400 block mb-1">Valid Until</span>
              <span className="font-semibold text-white">
                {validUntilDate ? validUntilDate.toLocaleDateString("en-IN", { dateStyle: "long" }) : "Active"}
              </span>
            </div>
            <div>
              <span className="text-gray-400 block mb-1">Days Remaining</span>
              <span
                className={`font-bold ${isExpired
                    ? "text-rose-400"
                    : isExpiringSoon || isGracePeriod
                      ? "text-amber-300"
                      : "text-emerald-400"
                  }`}
              >
                {daysRemaining !== null ? `${daysRemaining} days left` : "Unlimited / Managed"}
              </span>
            </div>
          </div>
        </div>

        {/* Grace Period / Overdue Warning Box */}
        {isGracePeriod && (
          <div className="bg-amber-500/10 border-t border-b border-amber-500/20 px-6 py-4 flex items-center justify-between gap-4 text-sm text-amber-900">
            <div className="flex items-center gap-3">
              <Clock className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <p className="font-bold">Subscription Overdue - Grace Period Active</p>
                <p className="text-xs text-amber-700">
                  Your billing cycle has expired. Complete payment to prevent automatic CMS lockout.
                </p>
              </div>
            </div>
            <button
              onClick={handleRenewNow}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition shrink-0"
            >
              Pay via Razorpay &rarr;
            </button>
          </div>
        )}
      </div>

      {/* Feature Capabilities Breakdown */}
      <div className="bg-white border border-gray-200 rounded-2xl p-6 md:p-8 shadow-xs">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Layers className="w-5 h-5 text-gray-700" />
              Plan Feature Entitlements
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Features enabled for your current subscription tier. Clients only have access to their contracted features.
            </p>
          </div>
          <span className="text-xs font-medium text-gray-500 bg-gray-100 px-3 py-1 rounded-full">
            {featureList.filter((f) => f.enabled).length} of {featureList.length} Unlocked
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {featureList.map((f) => (
            <div
              key={f.key}
              className={`p-4 rounded-xl border transition flex flex-col justify-between ${f.enabled
                  ? "bg-gray-50/60 border-gray-200 hover:border-gray-300"
                  : "bg-gray-50/20 border-dashed border-gray-300 opacity-70"
                }`}
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                    {f.category}
                  </span>
                  {f.enabled ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Unlocked
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full border border-gray-200">
                      <Lock className="w-3.5 h-3.5 text-gray-400" />
                      Locked
                    </span>
                  )}
                </div>
                <h3 className="text-sm font-bold text-gray-900">{f.title}</h3>
                <p className="text-xs text-gray-500 mt-1 leading-relaxed">{f.description}</p>
              </div>

              {!f.enabled && f.requiredPlan && (
                <div className="mt-4 pt-3 border-t border-gray-200/60 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-amber-700">
                    {f.requiredPlan}
                  </span>
                  <button
                    onClick={handleRenewNow}
                    className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1"
                  >
                    Upgrade <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Available SaaS Packages & Upgrade Comparison */}
      <div className="bg-white border border-gray-200 rounded-2xl p-6 md:p-8 shadow-xs">
        <div className="mb-6">
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <Zap className="w-5 h-5 text-amber-500" />
            Available Subscription Tiers & Pricing
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Compare plans from the Lumio SaaS Hub. Need to upgrade to ePaper or Mobile Apps? Switch your tier anytime.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {availablePlans.map((plan) => {
            const isCurrent = (license.planId || "website_basic") === plan.code;
            return (
              <div
                key={plan.code}
                className={`rounded-2xl p-6 flex flex-col justify-between border-2 transition ${isCurrent
                    ? "border-emerald-500 bg-emerald-50/20 shadow-sm ring-2 ring-emerald-500/20"
                    : plan.isPopular
                      ? "border-blue-500 bg-white shadow-sm"
                      : "border-gray-200 bg-white"
                  }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700">
                      {plan.name}
                    </span>
                    {plan.isPopular && !isCurrent && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        Popular
                      </span>
                    )}
                    {isCurrent && (
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        Current Plan
                      </span>
                    )}
                  </div>

                  <div className="mb-3">
                    <span className="text-2xl font-black text-gray-900">{plan.priceFormatted}</span>
                  </div>

                  <p className="text-xs text-gray-600 mb-5 leading-relaxed">{plan.description}</p>

                  <div className="space-y-2.5 border-t border-gray-100 pt-4">
                    <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block mb-2">
                      Features Included:
                    </span>
                    {plan.features.map((feat) => (
                      <div key={feat.key} className="flex items-start gap-2 text-xs">
                        {feat.included ? (
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 mt-0.5 ${feat.highlight ? "text-blue-600" : "text-emerald-500"
                              }`}
                          />
                        ) : (
                          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-gray-300" />
                        )}
                        <span
                          className={`${feat.included
                              ? feat.highlight
                                ? "font-bold text-blue-900"
                                : "text-gray-800 font-medium"
                              : "text-gray-400 line-through"
                            }`}
                        >
                          {feat.name}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-gray-100">
                  {isCurrent ? (
                    <button
                      onClick={handleRenewNow}
                      className="w-full py-2.5 px-4 rounded-xl bg-gray-900 text-white font-bold text-xs hover:bg-gray-800 transition cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      Renew Current Tier
                    </button>
                  ) : (
                    <a
                      href="https://app.smsinfotek.in"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-4 rounded-xl border border-gray-300 text-gray-800 font-bold text-xs hover:bg-gray-50 transition cursor-pointer flex items-center justify-center gap-1.5 text-center"
                    >
                      Upgrade on Central Hub
                      <ExternalLink className="w-3.5 h-3.5 text-gray-400" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

