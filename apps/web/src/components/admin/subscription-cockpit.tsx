"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Globe,
  Minus,
  Receipt,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import type { LicenseInfo } from "@/lib/saas-license";

function normalizePlanCode(planId?: string | null): "basic" | "pro" | "bundle" {
  const raw = (planId || "pro").toLowerCase().trim();
  if (raw === "basic" || raw === "website_basic") return "basic";
  if (raw === "bundle" || raw === "web_app_bundle") return "bundle";
  return "pro";
}

export interface CockpitInvoiceRecord {
  id: string;
  invoiceNumber: string;
  amount: number;
  gstAmount: number;
  currency: string;
  status: string;
  planName: string;
  billingPeriod: string;
  paymentMethod?: string | null;
  razorpayPaymentId?: string | null;
  createdAt: string;
}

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
  initialInvoices?: CockpitInvoiceRecord[];
  initialCustomDomain?: string | null;
  initialCustomDomainVerified?: boolean;
  tenantSlug?: string | null;
  razorpayConfigured?: boolean;
}

const STATUS_META: Record<string, { label: string; dotColor: string; textColor: string }> = {
  ACTIVE: { label: "Verified · Active", dotColor: "bg-[#16a34a]", textColor: "text-[#15803d]" },
  TRIAL: { label: "Verified · Trial", dotColor: "bg-[#16a34a]", textColor: "text-[#15803d]" },
  GRACE_PERIOD: { label: "Grace period (Action required)", dotColor: "bg-[#d97706]", textColor: "text-[#b45309]" },
  PAST_DUE: { label: "Past due", dotColor: "bg-[#d97706]", textColor: "text-[#b45309]" },
  SUSPENDED: { label: "Suspended", dotColor: "bg-[#dc2626]", textColor: "text-[#b91c1c]" },
  EXPIRED: { label: "Expired", dotColor: "bg-[#dc2626]", textColor: "text-[#b91c1c]" },
  CANCELLED: { label: "Cancelled", dotColor: "bg-[#dc2626]", textColor: "text-[#b91c1c]" },
  UNLINKED: { label: "Unlinked", dotColor: "bg-[#6e6d68]", textColor: "text-[#525250]" },
  UNLICENSED: { label: "Unlicensed", dotColor: "bg-[#6e6d68]", textColor: "text-[#525250]" },
};

const LOCKED_MODULE_MESSAGES: Record<string, { title: string; body: string }> = {
  epaper: {
    title: "Digital ePaper requires Pro Publisher + ePaper",
    body: "Upgrade to Pro Publisher (₹1,499 / mo) to enable daily PDF uploads, smart article clipping, and edition archives.",
  },
  mandi: {
    title: "Mandi market rates require Pro Publisher",
    body: "Upgrade to Pro Publisher (₹1,499 / mo) to unlock automated regional commodity pricing tables.",
  },
  "precious-metals": {
    title: "Bullion rates require Pro Publisher",
    body: "Upgrade to Pro Publisher (₹1,499 / mo) to unlock automated 22K/24K Gold & Silver rate tickers.",
  },
  youtube: {
    title: "YouTube Video-IQ requires Pro Publisher",
    body: "Upgrade to Pro Publisher (₹1,499 / mo) to import channels and generate AI short stories from videos.",
  },
  mobile: {
    title: "Mobile apps API requires Mobile Bundle Suite",
    body: "Upgrade to Mobile Bundle Suite (₹2,999 / mo) to unlock native Android/iOS feeds, app comments, and push APIs.",
  },
  subscription: {
    title: "Subscription renewal required to unlock CMS tools",
    body: "Complete Razorpay payment verification below to reactivate your newsroom immediately.",
  },
};

function formatInrPaise(amountPaise?: number | null): string {
  const rupees = Math.round((amountPaise || 49900) / 100);
  return `₹${rupees.toLocaleString("en-IN")}`;
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if ((window as any).Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src*="checkout.razorpay.com"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(true), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function SubscriptionCockpit({
  license: initialLicense,
  availablePlans,
  lockedFeature,
  maskedKey,
  initialInvoices = [],
  initialCustomDomain = null,
  initialCustomDomainVerified = false,
  tenantSlug = null,
  razorpayConfigured = false,
}: SubscriptionCockpitProps) {
  const [license, setLicense] = useState<LicenseInfo>(initialLicense);
  const [invoices, setInvoices] = useState<CockpitInvoiceRecord[]>(initialInvoices);
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">("monthly");
  const [checkoutPlanId, setCheckoutPlanId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [domainInput, setDomainInput] = useState(initialCustomDomain || "");
  const [domainVerified, setDomainVerified] = useState(initialCustomDomainVerified);
  const [verifyingDomain, setVerifyingDomain] = useState(false);
  const [domainResult, setDomainResult] = useState<{ ok: boolean; message: string } | null>(null);

  const refreshState = async (showNotice = true) => {
    setIsRefreshing(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/admin/subscription?refresh=true", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.license) {
        setLicense(data.license);
        if (Array.isArray(data.invoices)) setInvoices(data.invoices);
        if (data.license.customDomain !== undefined && data.license.customDomain !== null) {
          setDomainInput(data.license.customDomain);
          setDomainVerified(Boolean(data.license.customDomainVerified));
        }
        if (showNotice) {
          setStatusMessage("Subscription & invoice verification synced with PostgreSQL.");
          setTimeout(() => setStatusMessage(null), 4000);
        }
      } else {
        setErrorMessage(data.error || "Failed to refresh subscription state.");
      }
    } catch (err: any) {
      setErrorMessage(err?.message || "Network error during subscription verification.");
    } finally {
      setIsRefreshing(false);
    }
  };

  // Auto-verify Razorpay Payment Link callbacks (?razorpay_payment_link_id=plink_...)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const paymentLinkId = params.get("razorpay_payment_link_id");
    const paymentId = params.get("razorpay_payment_id");
    const referenceId = params.get("razorpay_payment_link_reference_id") || "";
    const status = params.get("razorpay_payment_link_status") || "";
    const signature = params.get("razorpay_signature") || "";

    if (!paymentLinkId) return;

    const verifyCallback = async () => {
      setIsRefreshing(true);
      try {
        const res = await fetch("/api/admin/subscription/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            razorpay_payment_link_id: paymentLinkId,
            razorpay_payment_id: paymentId,
            razorpay_payment_link_reference_id: referenceId,
            razorpay_payment_link_status: status,
            razorpay_signature: signature,
            planId: params.get("verify_plan") || undefined,
            billingCycle: params.get("cycle") || undefined,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) {
          if (data.license) setLicense(data.license);
          setStatusMessage(data.message || `Payment verified (Invoice ${data.invoiceNumber}).`);
          await refreshState(false);
        } else {
          setErrorMessage(data.error || "Could not verify Razorpay payment link.");
        }
      } catch (err: any) {
        setErrorMessage(err?.message || "Payment verification error.");
      } finally {
        setIsRefreshing(false);
        window.history.replaceState({}, "", window.location.pathname);
      }
    };

    verifyCallback();
  }, []);

  const handleCheckout = async (targetPlanId?: string) => {
    const planCode = normalizePlanCode(targetPlanId || license.planId);
    setCheckoutPlanId(planCode);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const res = await fetch("/api/admin/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: planCode,
          billingCycle,
          mode: "checkout",
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success) {
        setErrorMessage(
          data.error || "Payment checkout unavailable. Please ensure Razorpay keys are configured or contact support@newslinks.in.",
        );
        return;
      }

      if (data.mode === "link" && data.paymentUrl) {
        window.open(data.paymentUrl, "_blank", "noopener,noreferrer");
        setStatusMessage("Razorpay payment link opened. After completing payment, click Verify Status to refresh immediately.");
        return;
      }

      if (data.mode === "checkout" && data.orderId && data.keyId) {
        const sdkLoaded = await loadRazorpayCheckoutScript();
        if (!sdkLoaded || !(window as any).Razorpay) {
          // Retry with hosted payment link fallback if browser blocked checkout.js
          const linkRes = await fetch("/api/admin/subscription", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ planId: planCode, billingCycle, mode: "link" }),
          });
          const linkData = await linkRes.json().catch(() => ({}));
          if (linkRes.ok && linkData.paymentUrl) {
            window.open(linkData.paymentUrl, "_blank", "noopener,noreferrer");
            return;
          }
          setErrorMessage("Could not load Razorpay Checkout script.");
          return;
        }

        const rzp = new (window as any).Razorpay({
          key: data.keyId,
          amount: data.amountPaise,
          currency: data.currency || "INR",
          name: "NewsLinks.in",
          description: `${data.planName} (${billingCycle === "annual" ? "Annual" : "Monthly"})`,
          order_id: data.orderId,
          prefill: data.customer || {},
          theme: { color: "#C41E3A" },
          handler: async (response: {
            razorpay_payment_id: string;
            razorpay_order_id: string;
            razorpay_signature: string;
          }) => {
            setIsRefreshing(true);
            try {
              const verifyRes = await fetch("/api/admin/subscription/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  ...response,
                  planId: planCode,
                  billingCycle,
                }),
              });
              const verifyData = await verifyRes.json().catch(() => ({}));
              if (verifyRes.ok && verifyData.success) {
                if (verifyData.license) setLicense(verifyData.license);
                setStatusMessage(verifyData.message || `Payment verified! Invoice ${verifyData.invoiceNumber} generated.`);
                await refreshState(false);
              } else {
                setErrorMessage(verifyData.error || "Payment verification failed.");
              }
            } finally {
              setIsRefreshing(false);
            }
          },
        });
        rzp.on("payment.failed", (evt: any) => {
          setErrorMessage(evt?.error?.description || "Payment was declined or cancelled.");
        });
        rzp.open();
      }
    } catch (err: any) {
      setErrorMessage(err?.message || "Failed to initialize payment checkout.");
    } finally {
      setCheckoutPlanId(null);
    }
  };

  const handleVerifyDomain = async () => {
    setVerifyingDomain(true);
    setDomainResult(null);
    try {
      const res = await fetch("/api/admin/domain-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: domainInput }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setDomainInput(data.domain || domainInput);
        setDomainVerified(Boolean(data.verified));
        setDomainResult({ ok: Boolean(data.verified), message: data.message });
      } else {
        setDomainResult({ ok: false, message: data.error || "Domain verification failed." });
      }
    } catch (err: any) {
      setDomainResult({ ok: false, message: err?.message || "Network error during DNS check." });
    } finally {
      setVerifyingDomain(false);
    }
  };

  const validUntilDate = license.validUntil ? new Date(license.validUntil) : null;
  const msRemaining = validUntilDate ? validUntilDate.getTime() - Date.now() : null;
  const daysRemaining = msRemaining !== null ? Math.ceil(msRemaining / (1000 * 60 * 60 * 24)) : null;

  const isExpired = (daysRemaining !== null && daysRemaining <= 0) || license.status === "EXPIRED";
  const isExpiringSoon = daysRemaining !== null && daysRemaining > 0 && daysRemaining <= 7;
  const isGracePeriod = license.status === "GRACE_PERIOD";

  const statusMeta = STATUS_META[license.status] ?? {
    label: license.status || "Active",
    dotColor: "bg-[#6e6d68]",
    textColor: "text-[#525250]",
  };

  const currentPlanCode = normalizePlanCode(license.planId);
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
      description: "Embedded broadcast player for continuous live stream playback.",
      enabled: features.enableLiveTv !== false,
      category: "Broadcast",
    },
    {
      key: "enableYouTubeSync",
      title: "YouTube sync and Video IQ",
      description: "Scheduled channel imports and editorial story generation from video uploads.",
      enabled: Boolean(features.enableYouTubeSync),
      category: "Broadcast",
      targetPlan: "pro",
      requiredPlan: "Pro Publisher · ₹1,499 / mo",
    },
    {
      key: "enableMandiRates",
      title: "Mandi market rates",
      description: "Daily agricultural commodity price tables for regional markets.",
      enabled: Boolean(features.enableMandiRates),
      category: "Local data",
      targetPlan: "pro",
      requiredPlan: "Pro Publisher · ₹1,499 / mo",
    },
    {
      key: "enablePreciousMetals",
      title: "Gold and silver rates",
      description: "Daily 22K, 24K gold and silver bullion rates displayed in utility tickers.",
      enabled: Boolean(features.enablePreciousMetals),
      category: "Local data",
      targetPlan: "pro",
      requiredPlan: "Pro Publisher · ₹1,499 / mo",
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
      targetPlan: "pro",
      requiredPlan: "Pro Publisher · ₹1,499 / mo",
    },
    {
      key: "enableMobileApi",
      title: "Mobile apps API",
      description: "REST feeds, reader authentication, native comment sync, and push delivery.",
      enabled: Boolean(features.enableMobileApi),
      category: "Mobile",
      targetPlan: "bundle",
      requiredPlan: "Mobile Bundle · ₹2,999 / mo",
    },
  ];

  const enabledCount = featureList.filter((f) => f.enabled).length;
  const lockedNotice = lockedFeature ? LOCKED_MODULE_MESSAGES[lockedFeature] : null;

  return (
    <div className="space-y-8 text-[#171717]">
      {/* Page Header */}
      <header className="flex flex-col gap-4 border-b border-[#171717]/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-[28px] font-medium leading-[1.15] text-[#171717]">
            Subscription, billing &amp; verification
          </h1>
          <p className="text-sm text-[#525250]">
            Real-time plan verification, instant Razorpay checkout, GST invoices, and custom domain DNS checks
          </p>
        </div>

        <button
          type="button"
          onClick={() => refreshState(true)}
          disabled={isRefreshing}
          className="inline-flex h-9 items-center gap-2 self-start rounded-[8px] border border-[#171717]/[0.12] bg-white px-4 text-sm font-medium text-[#171717] transition-colors hover:bg-[#f2f1ed] disabled:opacity-50 sm:self-auto"
        >
          <RefreshCw className={`h-4 w-4 text-[#6e6d68] ${isRefreshing ? "animate-spin" : ""}`} strokeWidth={1.5} />
          <span>{isRefreshing ? "Verifying..." : "Verify status"}</span>
        </button>
      </header>

      {/* Contextual Notices */}
      {lockedFeature && (
        <div className="flex items-start gap-3 rounded-[12px] border border-[#b45309]/25 bg-[#faf6ed] p-4">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#b45309]" strokeWidth={1.5} />
          <div className="space-y-1">
            <p className="text-sm font-medium text-[#171717]">
              {lockedNotice?.title || `Module unavailable on current tier: ${lockedFeature}`}
            </p>
            <p className="text-sm text-[#525250]">
              {lockedNotice?.body || `Select the required NewsLinks tier below to unlock ${lockedFeature}.`}
            </p>
          </div>
        </div>
      )}

      {statusMessage && (
        <div className="flex items-center gap-2 rounded-[10px] border border-[#16a34a]/25 bg-[#f2f9f4] px-4 py-3 text-sm text-[#15803d]">
          <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-center gap-2 rounded-[12px] border border-[#dc2626]/25 bg-[#fef5f5] p-4 text-sm text-[#b91c1c]">
          <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Active Subscription Ledger Card */}
      <section className="overflow-hidden rounded-[14px] border border-[#171717]/[0.08] border-t-2 border-t-[#c81818] bg-white">
        <div className="grid grid-cols-1 lg:grid-cols-3">
          <div className="flex flex-col justify-between p-6 lg:col-span-2">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-xl font-medium text-[#171717]">
                  {license.planName || "Pro Publisher"}
                </h2>
                <span className={`inline-flex items-center gap-2 text-xs font-medium ${statusMeta.textColor}`}>
                  <span className={`h-2 w-2 rounded-full ${statusMeta.dotColor}`} aria-hidden="true" />
                  <span>{statusMeta.label}</span>
                </span>
              </div>
              <p className="text-sm text-[#525250]">
                Publication edition verified directly against NewsLinks SaaS ledger
              </p>
            </div>

            <dl className="mt-8 grid grid-cols-2 gap-6 border-t border-[#171717]/[0.08] pt-6 sm:grid-cols-4">
              <div className="space-y-1">
                <dt className="text-xs text-[#6e6d68]">Tenant License ID</dt>
                <dd className="font-mono text-xs tabular-nums text-[#171717]">{maskedKey}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-[#6e6d68]">Billing cycle</dt>
                <dd className="text-sm font-medium text-[#171717] capitalize">{billingCycle}</dd>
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
                  {daysRemaining !== null
                    ? daysRemaining > 0
                      ? `${daysRemaining} days left`
                      : "Renewal due"
                    : "Managed"}
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex flex-col justify-between gap-6 border-t border-[#171717]/[0.08] bg-[#f7f6f2]/60 p-6 lg:border-l lg:border-t-0">
            <div className="space-y-2">
              <span className="block text-xs text-[#6e6d68]">Current tier rate</span>
              <div className="flex items-baseline gap-1">
                <span className="text-[32px] font-medium leading-none tabular-nums text-[#171717]">
                  {formatInrPaise(license.amount)}
                </span>
                <span className="text-sm text-[#6e6d68]">/ mo</span>
              </div>
              <p className="text-[11px] text-[#6e6d68]">18% GST included · Instant verification</p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => handleCheckout(currentPlanCode)}
                disabled={checkoutPlanId !== null || isRefreshing}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[8px] bg-[#171717] px-4 text-sm font-medium text-white transition-colors hover:bg-[#2c2c2a] disabled:opacity-50"
              >
                <CreditCard className="h-4 w-4 text-white/80" strokeWidth={1.5} />
                <span>
                  {checkoutPlanId === currentPlanCode
                    ? "Opening Razorpay..."
                    : isExpired || isGracePeriod
                      ? "Pay & reactivate now"
                      : "Renew with Razorpay"}
                </span>
              </button>

              {!razorpayConfigured && (
                <p className="text-center text-[11px] text-[#b45309]">
                  Online Razorpay keys pending platform configuration
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Custom Domain & DNS Verification Card */}
      <section className="overflow-hidden rounded-[14px] border border-[#171717]/[0.08] bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Globe className="h-5 w-5 text-[#525250]" strokeWidth={1.5} />
            <div>
              <h2 className="text-base font-medium text-[#171717]">Custom domain &amp; DNS verification</h2>
              <p className="text-xs text-[#6e6d68]">
                Point a CNAME record to <code className="font-mono text-[#171717]">cname.newslinks.in</code> (or A record to <code className="font-mono text-[#171717]">77.216.135.72</code>), then verify below.
              </p>
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
              domainVerified
                ? "bg-[#f2f9f4] text-[#15803d] border border-[#16a34a]/25"
                : "bg-[#faf6ed] text-[#b45309] border border-[#b45309]/25"
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {domainVerified ? "DNS Verified" : "Pending Verification"}
          </span>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={domainInput}
            onChange={(e) => setDomainInput(e.target.value)}
            placeholder={tenantSlug ? `e.g. news.${tenantSlug}.in` : "e.g. yournews.in"}
            className="flex-1 rounded-[8px] border border-[#171717]/[0.15] px-3.5 py-2 font-mono text-sm focus:border-[#171717] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleVerifyDomain}
            disabled={verifyingDomain || !domainInput.trim()}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-[8px] border border-[#171717]/[0.15] bg-[#171717] px-5 text-xs font-medium text-white hover:bg-[#2c2c2a] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${verifyingDomain ? "animate-spin" : ""}`} />
            {verifyingDomain ? "Checking DNS..." : "Verify Domain DNS"}
          </button>
        </div>

        {domainResult && (
          <div
            className={`rounded-[8px] border px-3.5 py-2.5 text-xs ${
              domainResult.ok
                ? "border-[#16a34a]/25 bg-[#f2f9f4] text-[#15803d]"
                : "border-[#b45309]/25 bg-[#faf6ed] text-[#b45309]"
            }`}
          >
            {domainResult.message}
          </div>
        )}
      </section>

      {/* Subscription Tiers Rate Sheet with Monthly / Annual Toggle */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-medium text-[#171717]">Available plans &amp; upgrades</h2>
            <p className="text-xs text-[#6e6d68]">
              Upgrade or switch plan tiers anytime — features unlock automatically after Razorpay verification
            </p>
          </div>
          <div className="inline-flex rounded-[10px] border border-[#171717]/[0.12] bg-white p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setBillingCycle("monthly")}
              className={`rounded-[7px] px-3 py-1.5 transition-colors ${
                billingCycle === "monthly" ? "bg-[#171717] text-white" : "text-[#525250] hover:text-[#171717]"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle("annual")}
              className={`rounded-[7px] px-3 py-1.5 transition-colors ${
                billingCycle === "annual" ? "bg-[#171717] text-white" : "text-[#525250] hover:text-[#171717]"
              }`}
            >
              Annual (2 Months Free)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {availablePlans.map((plan) => {
            const isCurrent = currentPlanCode === plan.code;
            const displayAmount = billingCycle === "annual" ? plan.amount * 10 : plan.amount;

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
                      {formatInrPaise(displayAmount)}
                    </span>
                    <span className="text-xs text-[#6e6d68]">
                      / {billingCycle === "annual" ? "yr" : "mo"}
                    </span>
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
                  <button
                    type="button"
                    onClick={() => handleCheckout(plan.code)}
                    disabled={checkoutPlanId !== null || isRefreshing}
                    className={`inline-flex h-10 w-full items-center justify-center gap-2 rounded-[8px] px-4 text-xs font-medium transition-colors disabled:opacity-50 ${
                      isCurrent
                        ? "bg-[#171717] text-white hover:bg-[#2c2c2a]"
                        : "border border-[#171717]/[0.12] bg-white text-[#171717] hover:bg-[#f2f1ed]"
                    }`}
                  >
                    <CreditCard className="h-4 w-4 opacity-80" strokeWidth={1.5} />
                    <span>
                      {checkoutPlanId === plan.code
                        ? "Preparing Checkout..."
                        : isCurrent
                          ? `Renew ${plan.name}`
                          : `Switch to ${plan.name}`}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Module Entitlements Ledger */}
      <section className="overflow-hidden rounded-[14px] border border-[#171717]/[0.08] bg-white">
        <div className="flex flex-col justify-between gap-2 border-b border-[#171717]/[0.08] px-6 py-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-medium text-[#171717]">Plan capabilities</h2>
            <p className="text-xs text-[#6e6d68]">Modules active on your verified tenant plan</p>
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
                    <span className="text-xs text-[#6e6d68]">Locked</span>
                  </>
                )}
              </div>
              <div className="sm:col-span-2 sm:text-right">
                {!item.enabled && item.requiredPlan ? (
                  <button
                    type="button"
                    onClick={() => handleCheckout(item.targetPlan)}
                    className="text-xs font-medium text-[#c81818] hover:underline"
                  >
                    Upgrade ({item.requiredPlan.split("·")[0].trim()})
                  </button>
                ) : (
                  <span className="font-mono text-xs text-[#6e6d68]">Active</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* GST Invoices & Payment Verification Ledger */}
      <section className="overflow-hidden rounded-[14px] border border-[#171717]/[0.08] bg-white">
        <div className="flex items-center justify-between border-b border-[#171717]/[0.08] px-6 py-4">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-[#525250]" strokeWidth={1.5} />
            <div>
              <h2 className="text-base font-medium text-[#171717]">GST invoices &amp; payment history</h2>
              <p className="text-xs text-[#6e6d68]">Verified transactions and tax invoices for your publication</p>
            </div>
          </div>
          <span className="font-mono text-xs text-[#525250]">{invoices.length} records</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#f7f6f2] text-[#6e6d68]">
              <tr>
                <th className="px-6 py-3 font-medium">Invoice #</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Plan &amp; Period</th>
                <th className="px-4 py-3 font-medium">Amount (incl. GST)</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-6 py-3 text-right font-medium">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#171717]/[0.06]">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-[#f7f6f2]/50">
                  <td className="px-6 py-3.5 font-mono font-medium text-[#171717]">{inv.invoiceNumber}</td>
                  <td className="px-4 py-3.5 text-[#525250]">
                    {new Date(inv.createdAt).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-medium text-[#171717]">{inv.planName}</div>
                    <div className="text-[11px] text-[#6e6d68]">{inv.billingPeriod}</div>
                  </td>
                  <td className="px-4 py-3.5 font-mono font-medium text-[#171717]">
                    ₹{inv.amount.toLocaleString("en-IN")}
                    <span className="ml-1 text-[10px] font-normal text-[#6e6d68]">(GST ₹{inv.gstAmount})</span>
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        inv.status === "PAID"
                          ? "bg-[#f2f9f4] text-[#15803d]"
                          : inv.status === "FAILED"
                            ? "bg-[#fef5f5] text-[#b91c1c]"
                            : "bg-[#faf6ed] text-[#b45309]"
                      }`}
                    >
                      {inv.status}
                    </span>
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <Link
                      href={`/invoice/${inv.id}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 font-medium text-[#171717] hover:underline"
                    >
                      <span>View</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </td>
                </tr>
              ))}
              {invoices.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-xs text-[#6e6d68]">
                    No invoices recorded yet. Paid Razorpay renewals automatically generate GST invoices here.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
