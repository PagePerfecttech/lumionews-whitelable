"use client";

import { useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  CreditCard,
  Minus,
  RefreshCw,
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

const STATUS_META: Record<string, { label: string; dotColor: string; textColor: string }> = {
  ACTIVE: { label: "Active", dotColor: "bg-[#16a34a]", textColor: "text-[#15803d]" },
  TRIAL: { label: "Trial", dotColor: "bg-[#16a34a]", textColor: "text-[#15803d]" },
  GRACE_PERIOD: { label: "Grace period", dotColor: "bg-[#d97706]", textColor: "text-[#b45309]" },
  PAST_DUE: { label: "Past due", dotColor: "bg-[#d97706]", textColor: "text-[#b45309]" },
  SUSPENDED: { label: "Suspended", dotColor: "bg-[#dc2626]", textColor: "text-[#b91c1c]" },
  EXPIRED: { label: "Expired", dotColor: "bg-[#dc2626]", textColor: "text-[#b91c1c]" },
  CANCELLED: { label: "Cancelled", dotColor: "bg-[#dc2626]", textColor: "text-[#b91c1c]" },
  UNLINKED: { label: "Unlinked", dotColor: "bg-[#6e6d68]", textColor: "text-[#525250]" },
  UNLICENSED: { label: "Unlicensed", dotColor: "bg-[#6e6d68]", textColor: "text-[#525250]" },
};

const LOCKED_MODULE_MESSAGES: Record<string, { title: string; body: string }> = {
  epaper: {
    title: "Digital ePaper requires Website Pro + ePaper",
    body: "Upgrade from ₹599 / mo to enable PDF uploads, interactive page cropping, and edition archives.",
  },
  mobile: {
    title: "Mobile app feed requires Newsroom Suite",
    body: "Upgrade from ₹999 / mo to unlock mobile API feeds, reader comments, and push notifications.",
  },
};

function formatInr(amountPaise?: number | null): string {
  const rupees = Math.round((amountPaise || 49900) / 100);
  return `₹${rupees.toLocaleString("en-IN")}`;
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

  const validUntilDate = license.validUntil ? new Date(license.validUntil) : null;
  const msRemaining = validUntilDate ? validUntilDate.getTime() - Date.now() : null;
  const daysRemaining = msRemaining !== null ? Math.ceil(msRemaining / (1000 * 60 * 60 * 24)) : null;

  const isExpired = daysRemaining !== null && daysRemaining <= 0;
  const isExpiringSoon = daysRemaining !== null && daysRemaining > 0 && daysRemaining <= 7;
  const isGracePeriod = license.status === "GRACE_PERIOD";

  const statusMeta = STATUS_META[license.status] ?? {
    label: license.status || "Active",
    dotColor: "bg-[#6e6d68]",
    textColor: "text-[#525250]",
  };

  const features = license.features || {};

  const featureList = [
    {
      key: "webPortal",
      title: "News portal and CMS",
      description: "Responsive reader site, article editor, media library, and desk management.",
      enabled: true,
      category: "Core",
    },
    {
      key: "enableBreakingNews",
      title: "Breaking news ticker",
      description: "Live alert bar pinned across desktop and mobile navigation headers.",
      enabled: true,
      category: "Core",
    },
    {
      key: "enableLiveTv",
      title: "24x7 live TV player",
      description: "Embedded YouTube broadcast player for continuous live stream playback.",
      enabled: features.enableLiveTv !== false,
      category: "Broadcast",
    },
    {
      key: "enableYouTubeSync",
      title: "YouTube sync and Video IQ",
      description: "Scheduled channel imports and editorial story generation from video uploads.",
      enabled: features.enableYouTubeSync !== false,
      category: "Broadcast",
    },
    {
      key: "enableMandiRates",
      title: "Mandi market rates",
      description: "Daily agricultural commodity price tables for regional markets.",
      enabled: features.enableMandiRates !== false,
      category: "Local data",
    },
    {
      key: "enablePreciousMetals",
      title: "Gold and silver rates",
      description: "Daily 22K, 24K gold and silver bullion rates displayed in utility tickers.",
      enabled: features.enablePreciousMetals !== false,
      category: "Local data",
    },
    {
      key: "enablePolls",
      title: "Reader polls",
      description: "Opinion voting widgets with response tallies and duplicate vote checks.",
      enabled: features.enablePolls !== false,
      category: "Engagement",
    },
    {
      key: "enableEpaper",
      title: "Digital ePaper edition",
      description: "PDF edition uploads, hotspot article cropping, archive calendar, and ad slots.",
      enabled: Boolean(features.enableEpaper),
      category: "Print",
      requiredPlan: "Website Pro · ₹599 / mo",
    },
    {
      key: "enableMobileApi",
      title: "Mobile apps API",
      description: "REST feeds, reader authentication, native comment sync, and push delivery.",
      enabled: Boolean(features.enableMobileApi),
      category: "Mobile",
      requiredPlan: "Newsroom Suite · ₹999 / mo",
    },
  ];

  const enabledCount = featureList.filter((f) => f.enabled).length;

  const handleRenewNow = async () => {
    setIsRenewing(true);
    setErrorMessage(null);
    try {
      if (license.paymentUrl && license.paymentUrl.startsWith("http")) {
        window.open(license.paymentUrl, "_blank", "noopener,noreferrer");
        setIsRenewing(false);
        return;
      }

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

  const handleSyncStatus = async () => {
    setIsSyncing(true);
    setSyncMessage(null);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/admin/subscription?sync=true");
      const data = await res.json();
      if (data.success && data.license) {
        setLicense(data.license);
        setSyncMessage("License synced with the central billing hub");
        setTimeout(() => setSyncMessage(null), 4000);
      } else {
        setErrorMessage(data.error || "Could not sync license — central hub unreachable");
      }
    } catch (err: any) {
      setErrorMessage(err?.message || "Network error during sync");
    } finally {
      setIsSyncing(false);
    }
  };

  const lockedNotice = lockedFeature ? LOCKED_MODULE_MESSAGES[lockedFeature] : null;
  const portalUrl = license.paymentUrl || `${license.hubUrl || "https://app.smsinfotek.in"}/billing`;

  return (
    <div className="space-y-8 text-[#171717]">
      {/* Page Header */}
      <header className="flex flex-col gap-4 border-b border-[#171717]/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-[28px] font-medium leading-[1.15] text-[#171717]">
            Subscription and billing
          </h1>
          <p className="text-sm text-[#525250]">
            Publication license, renewal schedule, and module entitlements
          </p>
        </div>

        <button
          type="button"
          onClick={handleSyncStatus}
          disabled={isSyncing}
          className="inline-flex h-9 items-center gap-2 self-start rounded-[8px] border border-[#171717]/[0.12] bg-white px-4 text-sm font-medium text-[#171717] transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#f2f1ed] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#171717]/30 focus-visible:ring-offset-2 disabled:opacity-50 sm:self-auto"
        >
          <RefreshCw className={`h-4 w-4 text-[#6e6d68] ${isSyncing ? "animate-spin" : ""}`} strokeWidth={1.5} />
          <span>{isSyncing ? "Syncing" : "Sync license"}</span>
        </button>
      </header>

      {/* Contextual Notices */}
      {lockedFeature && (
        <div className="flex items-start gap-3 rounded-[12px] border border-[#b45309]/25 bg-[#faf6ed] p-4">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#b45309]" strokeWidth={1.5} />
          <div className="space-y-1">
            <p className="text-sm font-medium text-[#171717]">
              {lockedNotice?.title || `Module unavailable on current plan: ${lockedFeature}`}
            </p>
            <p className="text-sm text-[#525250]">
              {lockedNotice?.body ||
                `The ${lockedFeature} module is outside your current tier. Select a higher plan below to unlock it.`}
            </p>
          </div>
        </div>
      )}

      {syncMessage && (
        <div className="flex items-center gap-2 rounded-[10px] border border-[#16a34a]/25 bg-[#f2f9f4] px-4 py-3 text-sm text-[#15803d]">
          <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span>{syncMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="flex flex-col justify-between gap-3 rounded-[12px] border border-[#dc2626]/25 bg-[#fef5f5] p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-sm text-[#b91c1c]">
            <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            <span>{errorMessage}</span>
          </div>
          <a
            href={portalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-[8px] bg-[#171717] px-4 text-xs font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#2c2c2a] active:scale-[0.98]"
          >
            <span>Open billing portal</span>
            <ArrowUpRight className="h-4 w-4 text-white/80" strokeWidth={1.5} />
          </a>
        </div>
      )}

      {/* Moment: Press-License Ledger Card */}
      <section className="overflow-hidden rounded-[14px] border border-[#171717]/[0.08] border-t-2 border-t-[#c81818] bg-white">
        <div className="grid grid-cols-1 lg:grid-cols-3">
          {/* Left 2fr: Publication Plan & License Ledger */}
          <div className="flex flex-col justify-between p-6 lg:col-span-2">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-xl font-medium text-[#171717]">
                  {license.planName || "Website Basic"}
                </h2>
                <span className={`inline-flex items-center gap-2 text-xs font-medium ${statusMeta.textColor}`}>
                  <span className={`h-2 w-2 rounded-full ${statusMeta.dotColor}`} aria-hidden="true" />
                  <span>{statusMeta.label}</span>
                </span>
              </div>
              <p className="text-sm text-[#525250]">
                Publication edition license connected to central billing
              </p>
            </div>

            <dl className="mt-8 grid grid-cols-2 gap-6 border-t border-[#171717]/[0.08] pt-6 sm:grid-cols-4">
              <div className="space-y-1">
                <dt className="text-xs text-[#6e6d68]">License key</dt>
                <dd className="font-mono text-xs tabular-nums text-[#171717]">{maskedKey}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-[#6e6d68]">Billing cycle</dt>
                <dd className="text-sm font-medium text-[#171717]">Monthly</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-[#6e6d68]">Valid until</dt>
                <dd className="text-sm font-medium tabular-nums text-[#171717]">
                  {validUntilDate
                    ? validUntilDate.toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })
                    : "Active"}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-[#6e6d68]">Renewal window</dt>
                <dd
                  className={`text-sm font-medium tabular-nums ${
                    isExpired
                      ? "text-[#dc2626]"
                      : isExpiringSoon || isGracePeriod
                        ? "text-[#b45309]"
                        : "text-[#171717]"
                  }`}
                >
                  {daysRemaining !== null ? `${daysRemaining} days left` : "Managed"}
                </dd>
              </div>
            </dl>
          </div>

          {/* Right 1fr: Rate & Payment Control */}
          <div className="flex flex-col justify-between gap-6 border-t border-[#171717]/[0.08] bg-[#f7f6f2]/60 p-6 lg:border-l lg:border-t-0">
            <div className="space-y-2">
              <span className="block text-xs text-[#6e6d68]">Current rate</span>
              <div className="flex items-baseline gap-1">
                <span className="text-[32px] font-medium leading-none tabular-nums text-[#171717]">
                  {formatInr(license.amount)}
                </span>
                <span className="text-sm text-[#6e6d68]">/ mo</span>
              </div>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={handleRenewNow}
                disabled={isRenewing}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[8px] bg-[#171717] px-4 text-sm font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#2c2c2a] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#171717]/30 focus-visible:ring-offset-2 disabled:opacity-50"
              >
                <CreditCard className="h-4 w-4 text-white/80" strokeWidth={1.5} />
                <span>{isRenewing ? "Opening checkout" : "Renew plan"}</span>
              </button>

              <a
                href={portalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 w-full items-center justify-center gap-1 text-xs font-medium text-[#525250] transition-colors duration-150 hover:text-[#171717]"
              >
                <span>Manage in billing portal</span>
                <ArrowUpRight className="h-4 w-4 text-[#6e6d68]" strokeWidth={1.5} />
              </a>
            </div>
          </div>
        </div>

        {/* Grace Period Renewal Notice */}
        {isGracePeriod && (
          <div className="flex flex-col justify-between gap-4 border-t border-[#b45309]/20 bg-[#faf6ed] px-6 py-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <p className="text-sm font-medium text-[#171717]">
                Renewal payment overdue — grace period active
              </p>
              <p className="text-xs text-[#525250]">
                Complete renewal payment to avoid CMS access interruption.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRenewNow}
              className="inline-flex h-9 shrink-0 items-center justify-center rounded-[8px] bg-[#b45309] px-4 text-xs font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#92400e] active:scale-[0.98]"
            >
              Pay with Razorpay
            </button>
          </div>
        )}
      </section>

      {/* Module Entitlements Ledger */}
      <section className="overflow-hidden rounded-[14px] border border-[#171717]/[0.08] bg-white">
        <div className="flex flex-col justify-between gap-2 border-b border-[#171717]/[0.08] px-6 py-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-medium text-[#171717]">Plan capabilities</h2>
            <p className="text-xs text-[#6e6d68]">
              Modules active on your publication license
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-[#525250]">
            {enabledCount} of {featureList.length} enabled
          </span>
        </div>

        <div className="divide-y divide-[#171717]/[0.06]">
          {featureList.map((item) => (
            <div
              key={item.key}
              className="grid grid-cols-1 items-center gap-3 px-6 py-4 sm:grid-cols-12 sm:gap-4"
            >
              <div className="sm:col-span-6">
                <p className="text-sm font-medium text-[#171717]">{item.title}</p>
                <p className="text-xs text-[#525250]">{item.description}</p>
              </div>

              <div className="sm:col-span-2">
                <span className="text-xs text-[#6e6d68]">{item.category}</span>
              </div>

              <div className="flex items-center gap-2 sm:col-span-2">
                {item.enabled ? (
                  <>
                    <Check className="h-4 w-4 shrink-0 text-[#16a34a]" strokeWidth={1.5} />
                    <span className="text-xs font-medium text-[#171717]">Included</span>
                  </>
                ) : (
                  <>
                    <Minus className="h-4 w-4 shrink-0 text-[#6e6d68]" strokeWidth={1.5} />
                    <span className="text-xs text-[#6e6d68]">Not included</span>
                  </>
                )}
              </div>

              <div className="sm:col-span-2 sm:text-right">
                {!item.enabled && item.requiredPlan ? (
                  <button
                    type="button"
                    onClick={handleRenewNow}
                    className="text-xs font-medium text-[#c81818] transition-colors duration-150 hover:text-[#991b1b] focus-visible:outline-none focus-visible:underline"
                  >
                    Upgrade
                  </button>
                ) : (
                  <span className="font-mono text-xs text-[#6e6d68]">Active</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Subscription Tiers Rate Sheet */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-medium text-[#171717]">Available plans</h2>
          <p className="text-xs text-[#6e6d68]">
            Compare monthly editions and switch tiers through the central billing hub
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {availablePlans.map((plan) => {
            const isCurrent = (license.planId || "website_basic") === plan.code;

            return (
              <div
                key={plan.code}
                className={`flex flex-col justify-between rounded-[14px] border p-6 ${
                  isCurrent
                    ? "border-[#171717] bg-[#f2f1ed]"
                    : "border-[#171717]/[0.08] bg-white"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-medium text-[#171717]">{plan.name}</h3>
                    {isCurrent && (
                      <span className="rounded-[6px] border border-[#171717]/[0.12] bg-white px-2 py-1 font-mono text-xs text-[#171717]">
                        Current
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-[28px] font-medium leading-none tabular-nums text-[#171717]">
                      {formatInr(plan.amount)}
                    </span>
                    <span className="text-xs text-[#6e6d68]">/ mo</span>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-[#525250]">{plan.description}</p>

                  <div className="mt-6 space-y-3 border-t border-[#171717]/[0.08] pt-4">
                    <p className="text-xs font-medium text-[#6e6d68]">Included modules</p>
                    <ul className="space-y-2">
                      {plan.features.map((feat) => (
                        <li key={feat.key} className="flex items-start gap-2 text-xs">
                          {feat.included ? (
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#525250]" strokeWidth={1.5} />
                          ) : (
                            <Minus className="mt-0.5 h-4 w-4 shrink-0 text-[#a1a1aa]" strokeWidth={1.5} />
                          )}
                          <span className={feat.included ? "text-[#171717]" : "text-[#6e6d68]"}>
                            {feat.name}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-6 border-t border-[#171717]/[0.08] pt-4">
                  {isCurrent ? (
                    <button
                      type="button"
                      onClick={handleRenewNow}
                      disabled={isRenewing}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[8px] bg-[#171717] px-4 text-xs font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#2c2c2a] active:scale-[0.98] disabled:opacity-50"
                    >
                      <CreditCard className="h-4 w-4 text-white/80" strokeWidth={1.5} />
                      <span>Renew current plan</span>
                    </button>
                  ) : (
                    <a
                      href={portalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[8px] border border-[#171717]/[0.12] bg-white px-4 text-xs font-medium text-[#171717] transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#f2f1ed] active:scale-[0.98]"
                    >
                      <span>Switch in billing portal</span>
                      <ArrowUpRight className="h-4 w-4 text-[#6e6d68]" strokeWidth={1.5} />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
