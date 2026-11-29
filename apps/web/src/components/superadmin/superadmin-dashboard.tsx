"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";

export interface TenantRecord {
  id: string;
  name: string;
  slug: string;
  customDomain?: string | null;
  customDomainVerified?: boolean;
  ownerName?: string | null;
  ownerEmail?: string | null;
  ownerPhone?: string | null;
  status: "ACTIVE" | "TRIAL" | "GRACE_PERIOD" | "SUSPENDED" | string;
  planId: string;
  planName: string;
  amount: number;
  validUntil?: string | null;
  articleCount?: number;
  invoiceCount?: number;
  createdAt?: string;
  features?: Record<string, boolean | undefined>;

  // Storage & API Vault Fields
  onesignalAppId?: string | null;
  onesignalApiKey?: string | null;
  googleAdsenseId?: string | null;
  googleAnalyticsId?: string | null;
  r2AccountId?: string | null;
  r2AccessKeyId?: string | null;
  r2SecretAccessKey?: string | null;
  r2BucketName?: string | null;
  r2PublicUrl?: string | null;
  aiApiKey?: string | null;
  aiProvider?: string | null;
  razorpayKeyId?: string | null;
  razorpayKeySecret?: string | null;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  amount: number;
  gstAmount: number;
  currency: string;
  status: string;
  planName: string;
  billingPeriod: string;
  paymentMethod: string;
  razorpayPaymentId?: string | null;
  createdAt: string;
}

export interface SaaSNetworkAd {
  id: string;
  name: string;
  position: string;
  imageUrl?: string | null;
  linkUrl?: string | null;
  htmlContent?: string | null;
  active: boolean;
  cpmRate?: number;
  cpcRate?: number;
  impressions: number;
  clicks: number;
  networkProvider?: string;
  createdAt?: string;
}

export interface SaaSAdsConfig {
  enabled: boolean;
  fallbackEnabled: boolean;
  revenueCurrency: string;
  defaultCpm: number;
  defaultCpc: number;
  globalAdSense: {
    enabled: boolean;
    publisherId: string;
    autoAds: boolean;
    headerSlotId?: string;
    mobileSlotId?: string;
  };
  ads: SaaSNetworkAd[];
}

export interface SaaSRevenueMetrics {
  totalImpressions: number;
  totalClicks: number;
  ctr: number;
  estimatedRevenue: number;
  currency: string;
  activeAdsCount: number;
}

export interface LeadRecord {
  id: string;
  name: string;
  organization: string;
  email: string;
  phone: string;
  website?: string | null;
  city?: string | null;
  publisherType?: string | null;
  requirements?: string | null;
  message: string;
  status: string;
  notes?: string | null;
  createdAt: string;
}

export interface PlatformMetrics {
  totalArticles: number;
  totalUsers: number;
  failedInvoices: number;
  expiringSoon: number;
  leadCount: number;
  mediaBytes: number;
}

export function SuperAdminDashboard({
  initialTenants,
  initialLeads = [],
  platformMetrics,
}: {
  initialTenants: TenantRecord[];
  initialLeads?: LeadRecord[];
  platformMetrics?: PlatformMetrics;
}) {
  const [tenants, setTenants] = useState<TenantRecord[]>(initialTenants);
  const [leads, setLeads] = useState<LeadRecord[]>(initialLeads);
  const [tenantSearch, setTenantSearch] = useState("");
  const [tenantStatusFilter, setTenantStatusFilter] = useState<string>("ALL");
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [activeTab, setActiveTab] = useState<"TENANTS" | "PACKAGES" | "LEADS" | "BILLING" | "ADS" | "CLOUDFLARE" | "ONESIGNAL" | "SETTINGS" | "PROFILE">("TENANTS");

  // Super Admin Profile & Password State
  const [saProfile, setSaProfile] = useState({ name: "", email: "", phone: "" });
  const [saProfileSaving, setSaProfileSaving] = useState(false);
  const [saProfileMsg, setSaProfileMsg] = useState<string | null>(null);
  const [saPasswords, setSaPasswords] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [saPassSaving, setSaPassSaving] = useState(false);
  const [saPassMsg, setSaPassMsg] = useState<string | null>(null);

  // Edit Publisher Modal State
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editTargetTenant, setEditTargetTenant] = useState<TenantRecord | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    ownerName: "",
    ownerEmail: "",
    ownerPhone: "",
    customDomain: "",
    validUntil: "",
  });
  const [editSaving, setEditSaving] = useState(false);

  // Client Admin Password Reset Modal State
  const [clientPassModalOpen, setClientPassModalOpen] = useState(false);
  const [clientPassTenant, setClientPassTenant] = useState<TenantRecord | null>(null);
  const [clientNewPassword, setClientNewPassword] = useState("");
  const [clientForceChange, setClientForceChange] = useState(true);
  const [clientPassSaving, setClientPassSaving] = useState(false);
  const [clientPassResult, setClientPassResult] = useState<{ email: string; password: string; loginCode: string } | null>(null);
  const [clientPassError, setClientPassError] = useState<string | null>(null);

  const openClientPassModal = (t: TenantRecord) => {
    setClientPassTenant(t);
    setClientNewPassword("");
    setClientForceChange(true);
    setClientPassResult(null);
    setClientPassError(null);
    setClientPassModalOpen(true);
  };

  const handleResetClientPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientPassTenant) return;
    if (clientNewPassword.trim() && clientNewPassword.trim().length < 8) {
      setClientPassError("Password must be at least 8 characters (or leave blank to auto-generate).");
      return;
    }
    setClientPassSaving(true);
    setClientPassError(null);
    try {
      const res = await fetch("/api/superadmin/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reset-client-password",
          id: clientPassTenant.id,
          newPassword: clientNewPassword.trim() || undefined,
          forceChange: clientForceChange,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to update password");
      setClientPassResult(data.credentials);
    } catch (err: any) {
      setClientPassError(err?.message || "Failed to update client password.");
    } finally {
      setClientPassSaving(false);
    }
  };

  useEffect(() => {
    fetch("/api/superadmin/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && d.profile) {
          setSaProfile({
            name: d.profile.name || "",
            email: d.profile.email || "",
            phone: d.profile.phone || "",
          });
        }
      })
      .catch(() => {});
  }, []);

  const openEditModal = (t: TenantRecord) => {
    setEditTargetTenant(t);
    setEditForm({
      name: t.name || "",
      ownerName: t.ownerName || "",
      ownerEmail: t.ownerEmail || "",
      ownerPhone: t.ownerPhone || "",
      customDomain: t.customDomain || "",
      validUntil: t.validUntil ? t.validUntil.slice(0, 10) : "",
    });
    setEditModalOpen(true);
  };

  const handleSaveEditTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTargetTenant) return;
    setEditSaving(true);
    try {
      const res = await fetch("/api/superadmin/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update-tenant",
          id: editTargetTenant.id,
          ...editForm,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to update publisher");
      setTenants((prev) =>
        prev.map((item) =>
          item.id === editTargetTenant.id
            ? {
                ...item,
                name: editForm.name || item.name,
                ownerName: editForm.ownerName || null,
                ownerEmail: editForm.ownerEmail || null,
                ownerPhone: editForm.ownerPhone || null,
                customDomain: editForm.customDomain || null,
                validUntil: editForm.validUntil ? new Date(editForm.validUntil).toISOString() : null,
              }
            : item,
        ),
      );
      setEditModalOpen(false);
    } catch (err: any) {
      alert(err?.message || "Failed to update publisher");
    } finally {
      setEditSaving(false);
    }
  };

  const handleSaveSaProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaProfileSaving(true);
    setSaProfileMsg(null);
    try {
      const res = await fetch("/api/superadmin/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(saProfile),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Update failed");
      setSaProfileMsg("Profile updated successfully.");
    } catch (err: any) {
      setSaProfileMsg(`Error: ${err?.message}`);
    } finally {
      setSaProfileSaving(false);
    }
  };

  const handleSaveSaPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaPassMsg(null);
    if (saPasswords.newPassword.length < 8) {
      setSaPassMsg("Error: New password must be at least 8 characters.");
      return;
    }
    if (saPasswords.newPassword !== saPasswords.confirmPassword) {
      setSaPassMsg("Error: Passwords do not match.");
      return;
    }
    setSaPassSaving(true);
    try {
      const res = await fetch("/api/superadmin/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: saPasswords.currentPassword,
          newPassword: saPasswords.newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Password update failed");
      setSaPasswords({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setSaPassMsg("Password changed successfully. Use the new password on your next login.");
    } catch (err: any) {
      setSaPassMsg(`Error: ${err?.message}`);
    } finally {
      setSaPassSaving(false);
    }
  };

  // Plan & Module Override Modal State
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [planTargetTenant, setPlanTargetTenant] = useState<TenantRecord | null>(null);
  const [planDraftId, setPlanDraftId] = useState<string>("pro");
  const [planDraftFeatures, setPlanDraftFeatures] = useState<Record<string, boolean>>({});
  const [planSaving, setPlanSaving] = useState(false);

  const openPlanModal = (t: TenantRecord) => {
    setPlanTargetTenant(t);
    setPlanDraftId(t.planId || "pro");
    setPlanDraftFeatures({
      enableWebPortal: t.features?.enableWebPortal ?? true,
      enableBreakingNews: t.features?.enableBreakingNews ?? true,
      enableLiveTv: t.features?.enableLiveTv ?? true,
      enablePolls: t.features?.enablePolls ?? true,
      enableByokStorage: t.features?.enableByokStorage ?? true,
      enableEpaper: t.features?.enableEpaper ?? (t.planId === "pro" || t.planId === "bundle"),
      enableYouTubeSync: t.features?.enableYouTubeSync ?? (t.planId === "pro" || t.planId === "bundle"),
      enableMandiRates: t.features?.enableMandiRates ?? (t.planId === "pro" || t.planId === "bundle"),
      enablePreciousMetals: t.features?.enablePreciousMetals ?? (t.planId === "pro" || t.planId === "bundle"),
      enableStringers: t.features?.enableStringers ?? (t.planId === "pro" || t.planId === "bundle"),
      enableCustomDomain: t.features?.enableCustomDomain ?? (t.planId === "pro" || t.planId === "bundle"),
      enableMobileApi: t.features?.enableMobileApi ?? (t.planId === "bundle"),
    });
    setPlanModalOpen(true);
  };

  const applyPlanPreset = (nextPlanId: string) => {
    setPlanDraftId(nextPlanId);
    const isPro = nextPlanId === "pro" || nextPlanId === "bundle";
    const isBundle = nextPlanId === "bundle";
    setPlanDraftFeatures({
      enableWebPortal: true,
      enableBreakingNews: true,
      enableLiveTv: true,
      enablePolls: true,
      enableByokStorage: true,
      enableEpaper: isPro,
      enableYouTubeSync: isPro,
      enableMandiRates: isPro,
      enablePreciousMetals: isPro,
      enableStringers: isPro,
      enableCustomDomain: isPro,
      enableMobileApi: isBundle,
    });
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planTargetTenant) return;
    setPlanSaving(true);
    try {
      const res = await fetch("/api/superadmin/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update-plan",
          id: planTargetTenant.id,
          planId: planDraftId,
          features: planDraftFeatures,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to update plan");
      setTenants((prev) =>
        prev.map((item) =>
          item.id === planTargetTenant.id
            ? {
                ...item,
                planId: planDraftId,
                planName:
                  planDraftId === "bundle"
                    ? "Mobile Bundle"
                    : planDraftId === "basic"
                    ? "Basic Portal"
                    : "Pro Publisher",
                amount: planDraftId === "bundle" ? 2999 : planDraftId === "basic" ? 499 : 1499,
                features: planDraftFeatures,
              }
            : item,
        ),
      );
      setPlanModalOpen(false);
    } catch (err: any) {
      alert(err?.message || "Failed to update plan");
    } finally {
      setPlanSaving(false);
    }
  };

  // SaaS Network Ads State
  const [adsConfig, setAdsConfig] = useState<SaaSAdsConfig | null>(null);
  const [adsMetrics, setAdsMetrics] = useState<SaaSRevenueMetrics | null>(null);
  const [adsLoading, setAdsLoading] = useState(false);
  const [adModalOpen, setAdModalOpen] = useState(false);
  const [adSubmitting, setAdSubmitting] = useState(false);
  const [newAd, setNewAd] = useState({
    name: "",
    position: "LEADERBOARD",
    imageUrl: "",
    linkUrl: "",
    htmlContent: "",
    cpmRate: 25,
    cpcRate: 2,
    active: true,
    networkProvider: "SaaS Direct",
  });

  // Cloudflare Manager State
  const [cfApiToken, setCfApiToken] = useState("");
  const [cfZoneId, setCfZoneId] = useState("");
  const [cfDomainInput, setCfDomainInput] = useState("");
  const [cfLoading, setCfLoading] = useState(false);
  const [cfMessage, setCfMessage] = useState<string | null>(null);

  // OneSignal Broadcast State
  const [osAppId, setOsAppId] = useState("");
  const [osApiKey, setOsApiKey] = useState("");
  const [osTestTitle, setOsTestTitle] = useState("🔴 Breaking News Alert");
  const [osTestMessage, setOsTestMessage] = useState("Sample breaking news alert from NewsLinks Super Admin.");
  const [osSending, setOsSending] = useState(false);
  const [osResult, setOsResult] = useState<string | null>(null);

  // Modal State for New Tenant
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [newTenant, setNewTenant] = useState({
    name: "",
    slug: "",
    customDomain: "",
    ownerName: "",
    ownerEmail: "",
    ownerPhone: "",
    planId: "pro",
    amount: 1499,
  });

  // Payment Link Generator State
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [targetTenant, setTargetTenant] = useState<TenantRecord | null>(null);
  const [linkAmount, setLinkAmount] = useState<number>(1499);
  const [linkEmail, setLinkEmail] = useState("");
  const [linkGenerated, setLinkGenerated] = useState<string | null>(null);
  const [linkLoading, setLinkLoading] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  // API & Storage Vault State
  const [vaultModalOpen, setVaultModalOpen] = useState(false);
  const [vaultTenant, setVaultTenant] = useState<TenantRecord | null>(null);
  const [vaultTab, setVaultTab] = useState<"R2" | "AI" | "ONESIGNAL" | "MONETIZATION">("R2");
  const [vaultLoading, setVaultLoading] = useState(false);
  const [vaultMessage, setVaultMessage] = useState<string | null>(null);
  const [vaultForm, setVaultForm] = useState({
    r2AccountId: "",
    r2AccessKeyId: "",
    r2SecretAccessKey: "",
    r2BucketName: "",
    r2PublicUrl: "",
    aiApiKey: "",
    aiProvider: "gemini",
    onesignalAppId: "",
    onesignalApiKey: "",
    googleAdsenseId: "",
    googleAnalyticsId: "",
    razorpayKeyId: "",
    razorpayKeySecret: "",
  });

  // Fetch real tenants, invoices & ads config from backend
  useEffect(() => {
    fetch("/api/superadmin/tenants")
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.tenants && d.tenants.length > 0) {
          setTenants(d.tenants);
        }
      })
      .catch(() => null);

    fetch("/api/superadmin/billing/invoices")
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.invoices) {
          setInvoices(d.invoices);
        }
      })
      .catch(() => null);

    fetch("/api/saas/ads")
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.config) {
          setAdsConfig(d.config);
          setAdsMetrics(d.metrics);
        }
      })
      .catch(() => null);
  }, []);

  // Calculate Metrics
  const totalTenants = tenants.length;
  const activeCount = tenants.filter((t) => t.status === "ACTIVE").length;
  const totalRevenue = tenants.reduce((acc, t) => acc + (t.status === "ACTIVE" ? t.amount : 0), 0);
  const totalInvoiced = invoices.reduce((acc, inv) => acc + (inv.status === "PAID" ? inv.amount : 0), 0);

  // Handle Ads Actions
  const handleToggleAdActive = async (adId: string, currentActive: boolean) => {
    try {
      const res = await fetch("/api/saas/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_active", adId, active: !currentActive }),
      });
      const d = await res.json();
      if (d.success && d.config) {
        setAdsConfig(d.config);
        setAdsMetrics(d.metrics);
      }
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleDeleteAd = async (adId: string) => {
    if (!confirm("Remove this network sponsor ad?")) return;
    try {
      const res = await fetch("/api/saas/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_ad", adId }),
      });
      const d = await res.json();
      if (d.success && d.config) {
        setAdsConfig(d.config);
        setAdsMetrics(d.metrics);
      }
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleSaveAdsConfig = async (update: Partial<SaaSAdsConfig>) => {
    setAdsLoading(true);
    try {
      const res = await fetch("/api/saas/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_config", ...update }),
      });
      const d = await res.json();
      if (d.success && d.config) {
        setAdsConfig(d.config);
        setAdsMetrics(d.metrics);
        alert("✅ Network ads settings saved!");
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setAdsLoading(false);
    }
  };

  const handleCreateAd = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdSubmitting(true);
    try {
      const res = await fetch("/api/saas/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add_ad", ad: newAd }),
      });
      const d = await res.json();
      if (d.success && d.config) {
        setAdsConfig(d.config);
        setAdsMetrics(d.metrics);
        setAdModalOpen(false);
        setNewAd({
          name: "",
          position: "LEADERBOARD",
          imageUrl: "",
          linkUrl: "",
          htmlContent: "",
          cpmRate: 25,
          cpcRate: 2,
          active: true,
          networkProvider: "SaaS Direct",
        });
      } else {
        alert(d.error || "Failed to create ad");
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setAdSubmitting(false);
    }
  };

  // Handle Toggle Status (Freeze / Unfreeze)
  const handleToggleStatus = async (id: string) => {
    try {
      const res = await fetch("/api/superadmin/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle-status", id }),
      });
      const data = await res.json();
      if (data.success && data.tenant) {
        setTenants((prev) =>
          prev.map((t) => (t.id === id ? { ...t, status: data.tenant.status } : t))
        );
      }
    } catch (err: any) {
      console.error("[Toggle Status Error]:", err?.message);
    }
  };

  // Add Custom Domain via Cloudflare
  const handleAddCloudflareDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfDomainInput) return;
    setCfLoading(true);
    setCfMessage(null);

    try {
      const res = await fetch("/api/superadmin/cloudflare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          domain: cfDomainInput,
          apiToken: cfApiToken,
          zoneId: cfZoneId,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setCfMessage(`✅ Success! Custom domain ${cfDomainInput} registered with Cloudflare for SaaS. Point CNAME to cname.newslinks.in.`);
        setCfDomainInput("");
      } else {
        setCfMessage(`⚠️ ${data.error || "Failed to register custom domain in Cloudflare."}`);
      }
    } catch (err: any) {
      setCfMessage(`⚠️ Error: ${err.message}`);
    } finally {
      setCfLoading(false);
    }
  };

  // Send Test Push via OneSignal
  const handleSendOneSignalPush = async (e: React.FormEvent) => {
    e.preventDefault();
    setOsSending(true);
    setOsResult(null);

    try {
      const res = await fetch("/api/superadmin/onesignal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appId: osAppId,
          apiKey: osApiKey,
          title: osTestTitle,
          message: osTestMessage,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setOsResult(`✅ Push notification sent successfully! OneSignal Recipient count: ${data.recipients || 1}`);
      } else {
        setOsResult(`⚠️ ${data.error || "Failed to send OneSignal push."}`);
      }
    } catch (err: any) {
      setOsResult(`⚠️ Error: ${err.message}`);
    } finally {
      setOsSending(false);
    }
  };

  // Create New Tenant
  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateSubmitting(true);

    try {
      const res = await fetch("/api/superadmin/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newTenant),
      });

      const data = await res.json();
      if (data.success && data.tenant) {
        const refetch = await fetch("/api/superadmin/tenants").then((r) => r.json());
        if (refetch.tenants) setTenants(refetch.tenants);

        const refetchInv = await fetch("/api/superadmin/billing/invoices").then((r) => r.json());
        if (refetchInv.invoices) setInvoices(refetchInv.invoices);

        setIsCreateOpen(false);
        setNewTenant({
          name: "",
          slug: "",
          customDomain: "",
          ownerName: "",
          ownerEmail: "",
          ownerPhone: "",
          planId: "pro",
          amount: 1499,
        });
      } else {
        alert(data.error || "Failed to onboard publication");
      }
    } catch (err: any) {
      alert(`Error onboarding: ${err.message}`);
    } finally {
      setCreateSubmitting(false);
    }
  };

  // Open Payment Link Generator
  const openLinkGenerator = (t: TenantRecord) => {
    setTargetTenant(t);
    setLinkAmount(t.amount || 1499);
    setLinkEmail(t.ownerEmail || "billing@" + t.slug + ".newslinks.in");
    setLinkGenerated(null);
    setLinkError(null);
    setLinkModalOpen(true);
  };

  // Confirm Generate Razorpay Payment Link
  const handleGeneratePaymentLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetTenant) return;
    setLinkLoading(true);
    setLinkError(null);

    try {
      const res = await fetch("/api/superadmin/billing/create-payment-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantSlug: targetTenant.slug,
          customerName: targetTenant.ownerName || targetTenant.name,
          customerEmail: linkEmail,
          customerPhone: targetTenant.ownerPhone,
          amount: linkAmount,
          planName: targetTenant.planName,
        }),
      });

      const data = await res.json();
      if (data.success && data.paymentUrl) {
        setLinkGenerated(data.paymentUrl);
      } else {
        setLinkError(data.error || "Failed to create payment link in Razorpay.");
      }
    } catch (err: any) {
      setLinkError(err.message);
    } finally {
      setLinkLoading(false);
    }
  };

  // Open API & Storage Vault Modal
  const openVaultModal = (t: TenantRecord) => {
    setVaultTenant(t);
    setVaultForm({
      r2AccountId: t.r2AccountId || "",
      r2AccessKeyId: t.r2AccessKeyId || "",
      r2SecretAccessKey: t.r2SecretAccessKey || "",
      r2BucketName: t.r2BucketName || "",
      r2PublicUrl: t.r2PublicUrl || "",
      aiApiKey: t.aiApiKey || "",
      aiProvider: t.aiProvider || "gemini",
      onesignalAppId: t.onesignalAppId || "",
      onesignalApiKey: t.onesignalApiKey || "",
      googleAdsenseId: t.googleAdsenseId || "",
      googleAnalyticsId: t.googleAnalyticsId || "",
      razorpayKeyId: t.razorpayKeyId || "",
      razorpayKeySecret: t.razorpayKeySecret || "",
    });
    setVaultMessage(null);
    setVaultTab("R2");
    setVaultModalOpen(true);
  };

  // Save API & Storage Vault
  const handleSaveVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vaultTenant) return;
    setVaultLoading(true);
    setVaultMessage(null);

    try {
      const res = await fetch("/api/superadmin/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update-vault",
          id: vaultTenant.id,
          ...vaultForm,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setVaultMessage("✅ API & Storage credentials saved successfully!");
        const refetch = await fetch("/api/superadmin/tenants").then((r) => r.json());
        if (refetch.tenants) setTenants(refetch.tenants);
      } else {
        setVaultMessage(`⚠️ ${data.error || "Failed to update vault"}`);
      }
    } catch (err: any) {
      setVaultMessage(`⚠️ Error: ${err.message}`);
    } finally {
      setVaultLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans">
      {/* Top Header */}
      <header className="bg-slate-900 border-b border-slate-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-amber-500 to-rose-600 flex items-center justify-center font-black text-xl text-white shadow-lg shadow-amber-500/20">
            👑
          </div>
          <div>
            <h1 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
              NewsLinks <span className="text-amber-400">Super Admin</span>
            </h1>
            <span className="text-xs text-slate-400">Multi-Tenant Fleet, Network Ads Monetization & BYOK Vault</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-all"
          >
            ← View Frontend Landing
          </Link>
          <button
            onClick={() => setIsCreateOpen(true)}
            className="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 rounded-lg shadow-md transition-all flex items-center gap-1.5"
          >
            <span>+</span> Onboard New Publication
          </button>
          <button
            onClick={async () => {
              await fetch("/api/superadmin/auth", { method: "DELETE" });
              window.location.href = "/superadmin/login";
            }}
            className="px-3.5 py-2 text-xs font-semibold text-rose-300 hover:text-white bg-rose-950/50 hover:bg-rose-900/70 border border-rose-800/60 rounded-lg transition-all"
          >
            Sign Out
          </button>
        </div>
      </header>

      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Metric Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Publications</span>
            <div className="text-3xl font-black text-white mt-2">{totalTenants}</div>
            <span className="text-xs text-emerald-400 mt-1 block font-medium">● {activeCount} Active</span>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Monthly Recurring Revenue</span>
            <div className="text-3xl font-black text-amber-400 mt-2">₹{totalRevenue.toLocaleString("en-IN")}</div>
            <span className="text-xs text-slate-400 mt-1 block">Active SaaS Subscriptions</span>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Network Ad Revenue</span>
            <div className="text-3xl font-black text-emerald-400 mt-2">
              ₹{(adsMetrics?.estimatedRevenue || 0).toLocaleString("en-IN")}
            </div>
            <span className="text-xs text-emerald-300 mt-1 block font-medium">
              {adsMetrics?.totalImpressions || 0} Network Views
            </span>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Platform ARR &amp; Scale</span>
            <div className="text-3xl font-black text-cyan-400 mt-2">₹{(totalRevenue * 12).toLocaleString("en-IN")}</div>
            <span className="text-xs text-cyan-300 mt-1 block font-medium">
              {platformMetrics?.totalArticles ?? 0} Articles · {platformMetrics?.totalUsers ?? 0} Users · {platformMetrics?.failedInvoices ?? 0} Failed
            </span>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 mb-6 gap-2 overflow-x-auto">
          <button
            onClick={() => setActiveTab("TENANTS")}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${
              activeTab === "TENANTS"
                ? "border-amber-400 text-amber-400 bg-amber-400/5"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            📰 Publications Fleet ({tenants.length})
          </button>

          <button
            onClick={() => setActiveTab("PACKAGES")}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${
              activeTab === "PACKAGES"
                ? "border-purple-400 text-purple-400 bg-purple-400/5"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            📦 Packages &amp; Modules
          </button>

          <button
            onClick={() => setActiveTab("LEADS")}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${
              activeTab === "LEADS"
                ? "border-pink-400 text-pink-400 bg-pink-400/5"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            🎯 Leads &amp; Enquiries ({leads.length})
          </button>

          <button
            onClick={() => setActiveTab("BILLING")}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${
              activeTab === "BILLING"
                ? "border-emerald-400 text-emerald-400 bg-emerald-400/5"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            💳 Invoices & Razorpay ({invoices.length})
          </button>

          <button
            onClick={() => setActiveTab("ADS")}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${
              activeTab === "ADS"
                ? "border-rose-400 text-rose-400 bg-rose-400/5"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            📢 Network Ads & Monetization ({adsConfig?.ads?.length || 0})
          </button>

          <button
            onClick={() => setActiveTab("CLOUDFLARE")}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${
              activeTab === "CLOUDFLARE"
                ? "border-cyan-400 text-cyan-400 bg-cyan-400/5"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            🌐 Cloudflare Custom Domains ({tenants.filter((t) => t.customDomain).length})
          </button>

          <button
            onClick={() => setActiveTab("ONESIGNAL")}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${
              activeTab === "ONESIGNAL"
                ? "border-emerald-400 text-emerald-400 bg-emerald-400/5"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            🔔 Global OneSignal Broadcast
          </button>

          <button
            onClick={() => setActiveTab("SETTINGS")}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${
              activeTab === "SETTINGS"
                ? "border-amber-400 text-amber-400 bg-amber-400/5"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            ⚙️ Platform Engine Settings
          </button>

          <button
            onClick={() => setActiveTab("PROFILE")}
            className={`px-5 py-3 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${
              activeTab === "PROFILE"
                ? "border-rose-400 text-rose-400 bg-rose-400/5"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            👤 Profile &amp; Password
          </button>
        </div>

        {/* TAB 1: TENANTS LIST */}
        {activeTab === "TENANTS" && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="p-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">Active News Publications Fleet</h2>
                <span className="text-xs text-slate-400">
                  Each publication has its own isolated CMS, custom domains, R2 storage bucket, and API credentials.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={tenantSearch}
                  onChange={(e) => setTenantSearch(e.target.value)}
                  placeholder="Search name, slug, email..."
                  className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:border-amber-400 focus:outline-none"
                />
                <select
                  value={tenantStatusFilter}
                  onChange={(e) => setTenantStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  <option value="ALL">All Status</option>
                  <option value="ACTIVE">Active</option>
                  <option value="SUSPENDED">Suspended</option>
                  <option value="TRIAL">Trial</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-300">
                <thead className="bg-slate-950/70 text-slate-400 text-xs uppercase tracking-wider border-b border-slate-800 font-bold">
                  <tr>
                    <th className="py-3 px-4">Publication</th>
                    <th className="py-3 px-4">Live URLs (Slug & Domain)</th>
                    <th className="py-3 px-4">Storage & APIs</th>
                    <th className="py-3 px-4">SaaS Tier</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {tenants
                    .filter((t) => {
                      const q = tenantSearch.trim().toLowerCase();
                      const matchQ =
                        !q ||
                        t.name.toLowerCase().includes(q) ||
                        t.slug.toLowerCase().includes(q) ||
                        (t.ownerEmail || "").toLowerCase().includes(q) ||
                        (t.customDomain || "").toLowerCase().includes(q);
                      const matchS = tenantStatusFilter === "ALL" || t.status === tenantStatusFilter;
                      return matchQ && matchS;
                    })
                    .map((t) => (
                    <tr key={t.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-4 px-4">
                        <div className="font-bold text-white">{t.name}</div>
                        <div className="text-xs text-slate-400">{t.ownerEmail || "Admin"}</div>
                      </td>
                      <td className="py-4 px-4">
                        <a
                          href={`/${t.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-mono text-rose-400 hover:underline block"
                        >
                          newslinks.in/{t.slug} ↗
                        </a>
                        {t.customDomain ? (
                          <span className="inline-flex items-center gap-1 mt-1 text-[11px] font-mono text-cyan-300 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20">
                            🌐 {t.customDomain}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-500 block mt-0.5">No custom domain</span>
                        )}
                      </td>
                      <td className="py-4 px-4 text-xs">
                        <div className="flex flex-wrap gap-1">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                              t.r2BucketName
                                ? "bg-amber-500/10 text-amber-300 border-amber-500/30"
                                : "bg-slate-800 text-slate-400 border-slate-700"
                            }`}
                          >
                            R2: {t.r2BucketName ? "Custom Bucket" : "Platform Shared"}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                              t.onesignalAppId
                                ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                                : "bg-slate-800 text-slate-400 border-slate-700"
                            }`}
                          >
                            Push: {t.onesignalAppId ? "Dedicated App" : "Global Push"}
                          </span>
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <span className="font-bold text-white text-xs">{t.planName}</span>
                        <div className="text-xs text-amber-400 font-bold">₹{t.amount}/mo</div>
                      </td>
                      <td className="py-4 px-4">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                            t.status === "ACTIVE"
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                              : "bg-rose-500/10 text-rose-400 border border-rose-500/30"
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td className="py-4 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          onClick={() => openEditModal(t)}
                          className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold transition-all inline-block"
                          title="Edit Publisher Details"
                        >
                          ✏️ Edit
                        </button>
                        <button
                          onClick={() => openClientPassModal(t)}
                          className="px-2.5 py-1.5 bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 rounded-lg text-xs font-semibold transition-all inline-block"
                          title="Reset or Change Client Admin Password"
                        >
                          🔑 Password
                        </button>
                        <button
                          onClick={() => openPlanModal(t)}
                          className="px-2.5 py-1.5 bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/30 rounded-lg text-xs font-semibold transition-all inline-block"
                          title="Change Package & Toggle Tenant Modules"
                        >
                          📦 Plan
                        </button>
                        <button
                          onClick={() => openVaultModal(t)}
                          className="px-2.5 py-1.5 bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/30 rounded-lg text-xs font-semibold transition-all inline-block"
                          title="Manage Cloudflare R2 Storage & Third-Party APIs"
                        >
                          ⚙️ API & Storage
                        </button>
                        <button
                          onClick={() => openLinkGenerator(t)}
                          className="px-2.5 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 rounded-lg text-xs font-semibold transition-all inline-block"
                          title="Generate Razorpay Renewal Link"
                        >
                          ₹ Pay Link
                        </button>
                        <a
                          href={`/${t.slug}/admin`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-lg text-xs font-semibold transition-all inline-block"
                        >
                          CMS ↗
                        </a>
                        <button
                          onClick={() => handleToggleStatus(t.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                            t.status === "ACTIVE"
                              ? "bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30"
                              : "bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                          }`}
                        >
                          {t.status === "ACTIVE" ? "Freeze" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: PACKAGES & MODULE MATRIX */}
        {activeTab === "PACKAGES" && (
          <div className="space-y-6">
            <div className="grid md:grid-cols-3 gap-6">
              {[
                {
                  id: "basic",
                  name: "Basic Portal",
                  price: "₹499/mo",
                  desc: "News Portal, Breaking Ticker, Live TV, Reader Polls & BYOK Storage.",
                  modules: [
                    ["Web Portal & CMS", true],
                    ["Breaking News Ticker", true],
                    ["24x7 Live TV Player", true],
                    ["Interactive Polls", true],
                    ["Cloudflare R2 & OneSignal BYOK", true],
                    ["Digital PDF ePaper Studio", false],
                    ["YouTube Auto-Sync & Video IQ", false],
                    ["Mandi & Gold/Silver Rates", false],
                    ["Stringers & Field Reporters", false],
                    ["Consumer Mobile App API", false],
                  ],
                },
                {
                  id: "pro",
                  name: "Pro Publisher + ePaper",
                  price: "₹1,499/mo",
                  desc: "Full newsroom suite with ePaper clipper, YouTube Video IQ, Mandi, Gold/Silver & Custom Domain.",
                  modules: [
                    ["Web Portal & CMS", true],
                    ["Breaking News Ticker", true],
                    ["24x7 Live TV Player", true],
                    ["Interactive Polls", true],
                    ["Cloudflare R2 & OneSignal BYOK", true],
                    ["Digital PDF ePaper Studio", true],
                    ["YouTube Auto-Sync & Video IQ", true],
                    ["Mandi & Gold/Silver Rates", true],
                    ["Stringers & Field Reporters", true],
                    ["Consumer Mobile App API", false],
                  ],
                },
                {
                  id: "bundle",
                  name: "Mobile Bundle Suite",
                  price: "₹2,999/mo",
                  desc: "Everything in Pro plus white-label Flutter Android & iOS Mobile Apps and App Comments.",
                  modules: [
                    ["Web Portal & CMS", true],
                    ["Breaking News Ticker", true],
                    ["24x7 Live TV Player", true],
                    ["Interactive Polls", true],
                    ["Cloudflare R2 & OneSignal BYOK", true],
                    ["Digital PDF ePaper Studio", true],
                    ["YouTube Auto-Sync & Video IQ", true],
                    ["Mandi & Gold/Silver Rates", true],
                    ["Stringers & Field Reporters", true],
                    ["Consumer Mobile App API", true],
                  ],
                },
              ].map((pkg) => (
                <div key={pkg.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-lg font-black text-white">{pkg.name}</h3>
                    <span className="px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 text-xs font-bold border border-amber-500/30">
                      {pkg.price}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mb-4">{pkg.desc}</p>
                  <div className="text-xs font-bold text-slate-300 mb-2">
                    Active Tenants: {tenants.filter((t) => t.planId === pkg.id).length}
                  </div>
                  <ul className="space-y-2 border-t border-slate-800 pt-3">
                    {pkg.modules.map(([label, enabled]) => (
                      <li key={String(label)} className="flex items-center justify-between text-xs">
                        <span className={enabled ? "text-slate-200" : "text-slate-500 line-through"}>{String(label)}</span>
                        <span className={enabled ? "text-emerald-400 font-bold" : "text-slate-600"}>
                          {enabled ? "✓ Included" : "✕ Locked"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2B: LEADS & ENQUIRIES CRM */}
        {activeTab === "LEADS" && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="p-5 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white">Incoming Publisher Leads &amp; Demo Enquiries</h2>
                <span className="text-xs text-slate-400">Submitted from newslinks.in/contact</span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-950/60 border-b border-slate-800 text-xs font-bold uppercase text-slate-400">
                    <th className="py-3.5 px-4">Contact</th>
                    <th className="py-3.5 px-4">Publication &amp; City</th>
                    <th className="py-3.5 px-4">Interest</th>
                    <th className="py-3.5 px-4">Message</th>
                    <th className="py-3.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {leads.map((lead) => (
                    <tr key={lead.id} className="hover:bg-slate-800/30">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-white text-xs">{lead.name}</div>
                        <div className="text-xs text-slate-400">{lead.email}</div>
                        <div className="text-[11px] text-slate-500">{lead.phone}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-200 text-xs">{lead.organization}</div>
                        <div className="text-[11px] text-slate-400">{lead.city || "—"}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-amber-300">{lead.requirements || "General"}</td>
                      <td className="py-3.5 px-4 text-xs text-slate-300 max-w-xs truncate">{lead.message}</td>
                      <td className="py-3.5 px-4">
                        <select
                          value={lead.status}
                          onChange={async (e) => {
                            const nextStatus = e.target.value;
                            setLeads((prev) =>
                              prev.map((x) => (x.id === lead.id ? { ...x, status: nextStatus } : x)),
                            );
                            await fetch("/api/superadmin/leads", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ id: lead.id, status: nextStatus }),
                            }).catch(() => {});
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                        >
                          {["NEW", "CONTACTED", "QUALIFIED", "DEMO_SCHEDULED", "PROPOSAL_SENT", "NEGOTIATION", "CONVERTED", "REJECTED"].map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                  {leads.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-xs text-slate-500">
                        No enquiries yet. Submissions from /contact will appear here.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: BILLING & INVOICES */}
        {activeTab === "BILLING" && (
          <div className="space-y-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
              <div className="p-5 border-b border-slate-800 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-white">GST Tax Invoices & Razorpay Transactions</h2>
                  <span className="text-xs text-slate-400">
                    Compliant tax invoices with 18% GST breakdown (CGST 9% + SGST 9%) & SAC code 998314.
                  </span>
                </div>
                <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/30">
                  Razorpay Webhook Auto-Sync
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-300">
                  <thead className="bg-slate-950/70 text-slate-400 text-xs uppercase tracking-wider border-b border-slate-800 font-bold">
                    <tr>
                      <th className="py-3 px-4">Invoice #</th>
                      <th className="py-3 px-4">Publication / Tenant</th>
                      <th className="py-3 px-4">Plan & Period</th>
                      <th className="py-3 px-4">Base + GST (18%)</th>
                      <th className="py-3 px-4">Total Amount</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Invoice View</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-4 px-4 font-mono font-bold text-amber-400">
                          {inv.invoiceNumber}
                          <div className="text-[11px] font-sans text-slate-400 font-normal">
                            {new Date(inv.createdAt).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </div>
                        </td>
                        <td className="py-4 px-4">
                          <div className="font-bold text-white">{inv.tenantName}</div>
                          <div className="text-xs text-slate-400">{inv.customerEmail}</div>
                        </td>
                        <td className="py-4 px-4">
                          <div className="font-semibold text-slate-200">{inv.planName}</div>
                          <div className="text-[11px] text-slate-400">{inv.billingPeriod}</div>
                        </td>
                        <td className="py-4 px-4 text-xs font-mono">
                          <div>Base: ₹{inv.amount - inv.gstAmount}</div>
                          <div className="text-slate-400 text-[11px]">GST: ₹{inv.gstAmount}</div>
                        </td>
                        <td className="py-4 px-4">
                          <div className="text-base font-black text-emerald-400">₹{inv.amount}</div>
                          <div className="text-[11px] text-slate-400">{inv.paymentMethod}</div>
                        </td>
                        <td className="py-4 px-4">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold uppercase ${
                              inv.status === "PAID"
                                ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                                : "bg-amber-500/10 text-amber-400 border border-amber-500/30"
                            }`}
                          >
                            {inv.status}
                          </span>
                        </td>
                        <td className="py-4 px-4 text-right">
                          <Link
                            href={`/invoice/${inv.invoiceNumber}`}
                            target="_blank"
                            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold transition-all inline-block shadow-sm"
                          >
                            View Invoice ↗
                          </Link>
                        </td>
                      </tr>
                    ))}

                    {invoices.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-slate-500 text-xs">
                          No invoices generated yet. Generate a payment link or onboard a new publication.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: ADS & MONETIZATION */}
        {activeTab === "ADS" && (
          <div className="space-y-6">
            {/* Global Monetization & Fallback Settings Card */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
              <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <span>📢</span> Network Ads & Smart Fallback Monetization
                  </h2>
                  <span className="text-xs text-slate-400">
                    Monetize unsold ad inventory across all tenant websites and mobile apps automatically.
                  </span>
                </div>
                <button
                  onClick={() => setAdModalOpen(true)}
                  className="px-4 py-2 bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5"
                >
                  <span>+</span> Add Network Sponsor Ad
                </button>
              </div>

              {adsConfig && (
                <div className="grid md:grid-cols-2 gap-6 text-xs">
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-bold text-white text-sm">Smart Fallback Monetization</div>
                          <div className="text-slate-400 text-[11px]">
                            Serve Super Admin network ads when a client has not sold an ad slot.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSaveAdsConfig({ fallbackEnabled: !adsConfig.fallbackEnabled })}
                          className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-all ${
                            adsConfig.fallbackEnabled
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                              : "bg-slate-800 text-slate-400 border border-slate-700"
                          }`}
                        >
                          {adsConfig.fallbackEnabled ? "Enabled (Active)" : "Disabled"}
                        </button>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                      <div className="font-bold text-white text-sm">Default Network Pricing</div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-slate-400 uppercase text-[10px] font-bold mb-1">Default CPM (₹/1k Views)</label>
                          <input
                            type="number"
                            value={adsConfig.defaultCpm}
                            onChange={(e) => setAdsConfig({ ...adsConfig, defaultCpm: Number(e.target.value) })}
                            className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 uppercase text-[10px] font-bold mb-1">Default CPC (₹/Click)</label>
                          <input
                            type="number"
                            value={adsConfig.defaultCpc}
                            onChange={(e) => setAdsConfig({ ...adsConfig, defaultCpc: Number(e.target.value) })}
                            className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white font-bold"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={adsLoading}
                        onClick={() => handleSaveAdsConfig({ defaultCpm: adsConfig.defaultCpm, defaultCpc: adsConfig.defaultCpc })}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded font-bold text-xs"
                      >
                        Update Pricing
                      </button>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                    <div className="font-bold text-white text-sm">Platform Google AdSense Fallback</div>
                    <p className="text-slate-400 text-[11px] leading-relaxed">
                      If a publication hasn't provided their own AdSense ID, Google ads can automatically serve from your Super Admin publisher account.
                    </p>

                    <div>
                      <label className="block text-slate-400 uppercase text-[10px] font-bold mb-1">Super Admin Publisher ID</label>
                      <input
                        type="text"
                        placeholder="ca-pub-XXXXXXXXXX"
                        value={adsConfig.globalAdSense.publisherId}
                        onChange={(e) =>
                          setAdsConfig({
                            ...adsConfig,
                            globalAdSense: { ...adsConfig.globalAdSense, publisherId: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-slate-300">Auto Ads on Client Sites</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleSaveAdsConfig({
                            globalAdSense: {
                              ...adsConfig.globalAdSense,
                              autoAds: !adsConfig.globalAdSense.autoAds,
                              enabled: Boolean(adsConfig.globalAdSense.publisherId),
                            },
                          })
                        }
                        className={`px-3 py-1 rounded text-xs font-bold ${
                          adsConfig.globalAdSense.autoAds
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {adsConfig.globalAdSense.autoAds ? "ON" : "OFF"}
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={adsLoading}
                      onClick={() =>
                        handleSaveAdsConfig({
                          globalAdSense: {
                            ...adsConfig.globalAdSense,
                            enabled: Boolean(adsConfig.globalAdSense.publisherId),
                          },
                        })
                      }
                      className="w-full py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-bold text-xs"
                    >
                      Save Super Admin AdSense
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Network Sponsor Ads Table */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
              <div className="p-5 border-b border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white">Active Network Sponsor Campaigns</h3>
                  <span className="text-xs text-slate-400">
                    These sponsor ads broadcast across all publications running on newslinks.in.
                  </span>
                </div>
                <span className="text-xs font-mono text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
                  {adsConfig?.ads?.filter((a) => a.active).length || 0} Live Campaigns
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-300">
                  <thead className="bg-slate-950/70 text-slate-400 text-xs uppercase tracking-wider border-b border-slate-800 font-bold">
                    <tr>
                      <th className="py-3 px-4">Campaign Name</th>
                      <th className="py-3 px-4">Slot Position</th>
                      <th className="py-3 px-4">Rates (CPM / CPC)</th>
                      <th className="py-3 px-4">Impressions / Clicks</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {adsConfig?.ads?.map((ad) => (
                      <tr key={ad.id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-4 px-4">
                          <div className="font-bold text-white">{ad.name}</div>
                          {ad.linkUrl && (
                            <a
                              href={ad.linkUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] text-rose-400 hover:underline font-mono truncate max-w-xs block"
                            >
                              {ad.linkUrl} ↗
                            </a>
                          )}
                        </td>
                        <td className="py-4 px-4">
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-slate-800 text-cyan-300 border border-slate-700">
                            {ad.position}
                          </span>
                        </td>
                        <td className="py-4 px-4 text-xs font-mono">
                          <div>CPM: ₹{ad.cpmRate || 25}</div>
                          <div className="text-slate-400 text-[11px]">CPC: ₹{ad.cpcRate || 2}</div>
                        </td>
                        <td className="py-4 px-4 text-xs font-mono">
                          <div className="text-white font-bold">{(ad.impressions || 0).toLocaleString()} views</div>
                          <div className="text-emerald-400 text-[11px]">{(ad.clicks || 0).toLocaleString()} clicks</div>
                        </td>
                        <td className="py-4 px-4">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold uppercase ${
                              ad.active
                                ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                                : "bg-slate-800 text-slate-400 border border-slate-700"
                            }`}
                          >
                            {ad.active ? "Active" : "Paused"}
                          </span>
                        </td>
                        <td className="py-4 px-4 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => handleToggleAdActive(ad.id, ad.active)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                              ad.active
                                ? "bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30"
                                : "bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                            }`}
                          >
                            {ad.active ? "Pause" : "Activate"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAd(ad.id)}
                            className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 rounded-lg text-xs font-semibold transition-all"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}

                    {(!adsConfig?.ads || adsConfig.ads.length === 0) && (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-slate-500 text-xs">
                          No network sponsor campaigns configured. Click "+ Add Network Sponsor Ad" above.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: CLOUDFLARE FOR SAAS */}
        {activeTab === "CLOUDFLARE" && (
          <div className="grid md:grid-cols-2 gap-8">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-4">
                <span className="text-2xl">🌐</span>
                <div>
                  <h2 className="text-lg font-bold text-white">Cloudflare for SaaS Custom Hostnames</h2>
                  <span className="text-xs text-slate-400">Automate SSL for client custom domains (xyznews.in)</span>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed mb-6">
                When a client wants to use their own domain <strong className="text-white">xyznews.in</strong>, register it below. Cloudflare for SaaS will automatically issue a free SSL certificate as soon as the client adds the CNAME record:
              </p>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono space-y-1 mb-6 text-slate-300">
                <div className="text-slate-400 font-sans font-bold text-[11px] uppercase mb-1">Client DNS Record to Provide:</div>
                <div><span className="text-amber-400">Type:</span> CNAME</div>
                <div><span className="text-amber-400">Name:</span> @ (or www)</div>
                <div><span className="text-amber-400">Target:</span> cname.newslinks.in</div>
                <div><span className="text-amber-400">Proxy:</span> DNS Only (or Proxied)</div>
              </div>

              <form onSubmit={handleAddCloudflareDomain} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">Custom Domain to Add *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. xyznews.in"
                    value={cfDomainInput}
                    onChange={(e) => setCfDomainInput(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:border-cyan-400 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">Cloudflare Zone ID</label>
                    <input
                      type="text"
                      placeholder="Zone ID (optional if in .env)"
                      value={cfZoneId}
                      onChange={(e) => setCfZoneId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white text-xs focus:border-cyan-400 focus:outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">API Token</label>
                    <input
                      type="password"
                      placeholder="API Token (optional if in .env)"
                      value={cfApiToken}
                      onChange={(e) => setCfApiToken(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white text-xs focus:border-cyan-400 focus:outline-none font-mono"
                    />
                  </div>
                </div>

                {cfMessage && (
                  <div className="p-3 rounded-lg bg-slate-950 border border-cyan-500/30 text-xs text-cyan-300">
                    {cfMessage}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={cfLoading}
                  className="w-full py-3 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-sm rounded-xl transition-all shadow-md"
                >
                  {cfLoading ? "Registering with Cloudflare..." : "Register Custom Hostname with Cloudflare"}
                </button>
              </form>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
              <h3 className="text-base font-bold text-white mb-2">Registered Custom Domains Status</h3>
              <p className="text-xs text-slate-400 mb-4">Domains currently mapped to the NewsLinks single-project platform.</p>

              <div className="space-y-3">
                {tenants.filter((t) => t.customDomain).map((t) => (
                  <div key={t.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-white text-sm">{t.customDomain}</div>
                      <div className="text-xs text-slate-400">Tenant: {t.name} (newslinks.in/{t.slug})</div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase border ${
                        t.customDomainVerified
                          ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                          : "bg-amber-500/10 text-amber-400 border-amber-500/30"
                      }`}
                    >
                      {t.customDomainVerified ? "Verified SSL" : "Pending DNS"}
                    </span>
                  </div>
                ))}

                {tenants.filter((t) => t.customDomain).length === 0 && (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No custom domains registered yet. Enter a domain on the left to add one.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: ONESIGNAL PUSH NOTIFICATIONS */}
        {activeTab === "ONESIGNAL" && (
          <div className="grid md:grid-cols-2 gap-8">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-4">
                <span className="text-2xl">🔔</span>
                <div>
                  <h2 className="text-lg font-bold text-white">Global OneSignal Broadcast</h2>
                  <span className="text-xs text-slate-400">Send platform-wide breaking alerts to mobile & web readers</span>
                </div>
              </div>

              <form onSubmit={handleSendOneSignalPush} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 uppercase mb-1">OneSignal App ID *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. b2f7f966-..."
                      value={osAppId}
                      onChange={(e) => setOsAppId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white text-xs font-mono focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-300 uppercase mb-1">REST API Key</label>
                    <input
                      type="password"
                      placeholder="os_v2_app_..."
                      value={osApiKey}
                      onChange={(e) => setOsApiKey(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white text-xs font-mono focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Push Title *</label>
                  <input
                    type="text"
                    required
                    value={osTestTitle}
                    onChange={(e) => setOsTestTitle(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Push Message / Body *</label>
                  <textarea
                    rows={3}
                    required
                    value={osTestMessage}
                    onChange={(e) => setOsTestMessage(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                {osResult && (
                  <div className="p-3 rounded-lg bg-slate-950 border border-emerald-500/30 text-xs text-emerald-300">
                    {osResult}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={osSending}
                  className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-sm rounded-xl transition-all shadow-md"
                >
                  {osSending ? "Broadcasting Push..." : "🚀 Send Live Push Notification"}
                </button>
              </form>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
              <h3 className="text-base font-bold text-white mb-2">Tenant Push Notification Channels</h3>
              <p className="text-xs text-slate-400 mb-4">Each news publisher can either use their own OneSignal App ID or the platform fallback.</p>

              <div className="space-y-3">
                {tenants.map((t) => (
                  <div key={t.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-white text-sm">{t.name}</div>
                      <div className="text-xs text-slate-400">newslinks.in/{t.slug}</div>
                    </div>
                    <span className="text-xs font-mono text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded border border-emerald-500/20">
                      {t.onesignalAppId ? "Dedicated App ID" : "Platform Shared"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: SETTINGS */}
        {activeTab === "SETTINGS" && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-2xl">
            <h3 className="text-lg font-bold text-white mb-2">Platform Engine Configuration</h3>
            <p className="text-xs text-slate-400 mb-6">Manage global defaults for the single-project multi-tenant engine.</p>

            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-slate-400 block font-bold mb-1">MAIN PLATFORM DOMAIN</span>
                <span className="text-white font-mono text-sm">newslinks.in</span>
              </div>
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-slate-400 block font-bold mb-1">CLOUDFLARE FALLBACK CNAME</span>
                <span className="text-white font-mono text-sm">cname.newslinks.in</span>
              </div>
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-slate-400 block font-bold mb-1">DEPLOYMENT TARGET (aaPanel VPS)</span>
                <span className="text-emerald-400 font-mono text-sm">Node.js Single Instance · Port 3000 (Option 2)</span>
              </div>
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-slate-400 block font-bold mb-1">SUPER ADMIN URL</span>
                <span className="text-amber-400 font-mono text-sm">https://newslinks.in/superadmin</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* MODAL 1: ADD NETWORK SPONSOR AD */}
      {adModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-lg w-full shadow-2xl">
            <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <span>📢</span> Add Network Sponsor Campaign
              </h3>
              <button
                type="button"
                onClick={() => setAdModalOpen(false)}
                className="text-slate-400 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateAd} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-bold uppercase mb-1">Campaign / Sponsor Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. State Govt Welfare Scheme 2026"
                  value={newAd.name}
                  onChange={(e) => setNewAd({ ...newAd, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold uppercase mb-1">Slot Position *</label>
                <select
                  value={newAd.position}
                  onChange={(e) => setNewAd({ ...newAd, position: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                >
                  <option value="LEADERBOARD">Leaderboard Banner (728x90)</option>
                  <option value="MOBILE_ANCHOR">Mobile Sticky Anchor (320x50 - High CTR)</option>
                  <option value="BANNER_MID">Below Slider / Mid Banner (970x250)</option>
                  <option value="SIDEBAR_SQUARE">Sidebar Square (300x250)</option>
                  <option value="IN_FEED">In-Feed Native Ad (Between News Articles)</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-bold uppercase mb-1">Banner Image URL *</label>
                <input
                  type="text"
                  required
                  placeholder="https://... image banner"
                  value={newAd.imageUrl}
                  onChange={(e) => setNewAd({ ...newAd, imageUrl: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold uppercase mb-1">Destination Target Link *</label>
                <input
                  type="text"
                  required
                  placeholder="https://sponsor.com?ref=newslinks"
                  value={newAd.linkUrl}
                  onChange={(e) => setNewAd({ ...newAd, linkUrl: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold uppercase mb-1">CPM Rate (₹ / 1k Views)</label>
                  <input
                    type="number"
                    value={newAd.cpmRate}
                    onChange={(e) => setNewAd({ ...newAd, cpmRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-bold uppercase mb-1">CPC Rate (₹ / Click)</label>
                  <input
                    type="number"
                    value={newAd.cpcRate}
                    onChange={(e) => setNewAd({ ...newAd, cpcRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adSubmitting}
                  className="px-5 py-2 bg-gradient-to-r from-rose-600 to-amber-600 text-white font-bold rounded-lg shadow-md"
                >
                  {adSubmitting ? "Launching..." : "Launch Network Campaign"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: API & STORAGE VAULT */}
      {vaultModalOpen && vaultTenant && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-2xl w-full shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span>⚙️</span> API & Storage Vault — <span className="text-amber-400">{vaultTenant.name}</span>
                </h3>
                <span className="text-xs text-slate-400">Configure dedicated Cloudflare R2 bucket & third-party keys for this client.</span>
              </div>
              <button
                onClick={() => setVaultModalOpen(false)}
                className="text-slate-400 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {/* Vault Tabs */}
            <div className="flex border-b border-slate-800 mb-5 gap-2">
              <button
                type="button"
                onClick={() => setVaultTab("R2")}
                className={`px-3 py-2 text-xs font-bold border-b-2 transition-all ${
                  vaultTab === "R2"
                    ? "border-amber-400 text-amber-400 bg-amber-400/5"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                ☁️ Cloudflare R2 Storage
              </button>
              <button
                type="button"
                onClick={() => setVaultTab("AI")}
                className={`px-3 py-2 text-xs font-bold border-b-2 transition-all ${
                  vaultTab === "AI"
                    ? "border-purple-400 text-purple-400 bg-purple-400/5"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                🤖 AI News Summarizer
              </button>
              <button
                type="button"
                onClick={() => setVaultTab("ONESIGNAL")}
                className={`px-3 py-2 text-xs font-bold border-b-2 transition-all ${
                  vaultTab === "ONESIGNAL"
                    ? "border-emerald-400 text-emerald-400 bg-emerald-400/5"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                🔔 OneSignal Push
              </button>
              <button
                type="button"
                onClick={() => setVaultTab("MONETIZATION")}
                className={`px-3 py-2 text-xs font-bold border-b-2 transition-all ${
                  vaultTab === "MONETIZATION"
                    ? "border-cyan-400 text-cyan-400 bg-cyan-400/5"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                💰 Monetization & Analytics
              </button>
            </div>

            <form onSubmit={handleSaveVault} className="space-y-4 text-xs">
              {/* TAB R2 */}
              {vaultTab === "R2" && (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-slate-300 text-[11px] leading-relaxed">
                    💡 <strong className="text-amber-300">BYO Cloudflare R2 Storage:</strong> If you leave these fields blank, this publication will automatically use the Super Admin platform R2 bucket isolated under folder <code className="text-white bg-slate-950 px-1 py-0.5 rounded font-mono">uploads/{vaultTenant.slug}/</code>.
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-400 font-bold uppercase mb-1">R2 Bucket Name</label>
                      <input
                        type="text"
                        placeholder="e.g. acps-media-bucket"
                        value={vaultForm.r2BucketName}
                        onChange={(e) => setVaultForm({ ...vaultForm, r2BucketName: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 font-bold uppercase mb-1">Cloudflare Account ID</label>
                      <input
                        type="text"
                        placeholder="e.g. 8b9f023..."
                        value={vaultForm.r2AccountId}
                        onChange={(e) => setVaultForm({ ...vaultForm, r2AccountId: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-400 font-bold uppercase mb-1">R2 Access Key ID</label>
                      <input
                        type="text"
                        placeholder="e.g. 6c34..."
                        value={vaultForm.r2AccessKeyId}
                        onChange={(e) => setVaultForm({ ...vaultForm, r2AccessKeyId: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 font-bold uppercase mb-1">R2 Secret Access Key</label>
                      <input
                        type="password"
                        placeholder="Secret key (hidden)"
                        value={vaultForm.r2SecretAccessKey}
                        onChange={(e) => setVaultForm({ ...vaultForm, r2SecretAccessKey: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-400 font-bold uppercase mb-1">R2 Public CDN Domain</label>
                    <input
                      type="text"
                      placeholder="e.g. https://media.xyznews.in (or R2.dev public URL)"
                      value={vaultForm.r2PublicUrl}
                      onChange={(e) => setVaultForm({ ...vaultForm, r2PublicUrl: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono text-xs"
                    />
                  </div>
                </div>
              )}

              {/* TAB AI */}
              {vaultTab === "AI" && (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 text-slate-300 text-[11px] leading-relaxed">
                    🤖 <strong className="text-purple-300">Dedicated AI Quota:</strong> Provides 7–9 line short news summaries, speech-to-text, and auto-categorization. Leave blank to use the Super Admin server Gemini API key.
                  </div>

                  <div>
                    <label className="block text-slate-400 font-bold uppercase mb-1">AI Engine Provider</label>
                    <select
                      value={vaultForm.aiProvider}
                      onChange={(e) => setVaultForm({ ...vaultForm, aiProvider: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white text-xs"
                    >
                      <option value="gemini">Google Gemini API (Gemini 2.0 / 1.5 Flash)</option>
                      <option value="openai">OpenAI (GPT-4o Mini)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-400 font-bold uppercase mb-1">Custom AI API Key</label>
                    <input
                      type="password"
                      placeholder="AIzaSy... or sk-..."
                      value={vaultForm.aiApiKey}
                      onChange={(e) => setVaultForm({ ...vaultForm, aiApiKey: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono text-xs"
                    />
                  </div>
                </div>
              )}

              {/* TAB ONESIGNAL */}
              {vaultTab === "ONESIGNAL" && (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-slate-300 text-[11px] leading-relaxed">
                    🔔 <strong className="text-emerald-300">Dedicated App Alerts:</strong> Deliver push alerts exclusively to this news brand's mobile app and website readers.
                  </div>

                  <div>
                    <label className="block text-slate-400 font-bold uppercase mb-1">OneSignal App ID</label>
                    <input
                      type="text"
                      placeholder="e.g. b2f7f966-2e2e-4b17-..."
                      value={vaultForm.onesignalAppId}
                      onChange={(e) => setVaultForm({ ...vaultForm, onesignalAppId: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 font-bold uppercase mb-1">OneSignal REST API Key</label>
                    <input
                      type="password"
                      placeholder="os_v2_app_..."
                      value={vaultForm.onesignalApiKey}
                      onChange={(e) => setVaultForm({ ...vaultForm, onesignalApiKey: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono text-xs"
                    />
                  </div>
                </div>
              )}

              {/* TAB MONETIZATION */}
              {vaultTab === "MONETIZATION" && (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-slate-300 text-[11px] leading-relaxed">
                    💰 <strong className="text-cyan-300">Client Revenue Direct Payout:</strong> AdSense and Razorpay payments collected on their website/ePaper go directly to the client's bank account.
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-400 font-bold uppercase mb-1">Google AdSense ID</label>
                      <input
                        type="text"
                        placeholder="ca-pub-1234567890"
                        value={vaultForm.googleAdsenseId}
                        onChange={(e) => setVaultForm({ ...vaultForm, googleAdsenseId: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 font-bold uppercase mb-1">Google Analytics (GA4)</label>
                      <input
                        type="text"
                        placeholder="G-XXXXXXXXXX"
                        value={vaultForm.googleAnalyticsId}
                        onChange={(e) => setVaultForm({ ...vaultForm, googleAnalyticsId: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-400 font-bold uppercase mb-1">Client Razorpay Key ID</label>
                      <input
                        type="text"
                        placeholder="rzp_live_..."
                        value={vaultForm.razorpayKeyId}
                        onChange={(e) => setVaultForm({ ...vaultForm, razorpayKeyId: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 font-bold uppercase mb-1">Client Razorpay Key Secret</label>
                      <input
                        type="password"
                        placeholder="Secret key"
                        value={vaultForm.razorpayKeySecret}
                        onChange={(e) => setVaultForm({ ...vaultForm, razorpayKeySecret: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {vaultMessage && (
                <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white">
                  {vaultMessage}
                </div>
              )}

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setVaultModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={vaultLoading}
                  className="px-5 py-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold rounded-lg shadow-md transition-all"
                >
                  {vaultLoading ? "Saving..." : "Save API & Storage Credentials"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: CREATE TENANT */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-lg w-full shadow-2xl">
            <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white">Onboard New News Publication</h3>
              <button
                onClick={() => setIsCreateOpen(false)}
                className="text-slate-400 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateTenant} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-bold uppercase mb-1">Publication Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Kadapa Daily News"
                  value={newTenant.name}
                  onChange={(e) => setNewTenant({ ...newTenant, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold uppercase mb-1">
                  Path Slug * (newslinks.in/&lt;slug&gt;)
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. kadapa-news"
                  value={newTenant.slug}
                  onChange={(e) =>
                    setNewTenant({
                      ...newTenant,
                      slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold uppercase mb-1">Custom Domain (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. kadapanews.com"
                  value={newTenant.customDomain}
                  onChange={(e) => setNewTenant({ ...newTenant, customDomain: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold uppercase mb-1">Owner Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Editor-in-Chief"
                    value={newTenant.ownerName}
                    onChange={(e) => setNewTenant({ ...newTenant, ownerName: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-bold uppercase mb-1">Owner Email</label>
                  <input
                    type="email"
                    placeholder="editor@domain.com"
                    value={newTenant.ownerEmail}
                    onChange={(e) => setNewTenant({ ...newTenant, ownerEmail: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-bold uppercase mb-1">SaaS Subscription Tier</label>
                <select
                  value={newTenant.planId}
                  onChange={(e) => {
                    const planId = e.target.value;
                    const amount = planId === "bundle" ? 2999 : planId === "pro" ? 1499 : 499;
                    setNewTenant({ ...newTenant, planId, amount });
                  }}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                >
                  <option value="basic">Basic Portal (₹499/mo)</option>
                  <option value="pro">Pro Publisher (₹1,499/mo - Recommended)</option>
                  <option value="bundle">Mobile Bundle (₹2,999/mo - Portal + Flutter App)</option>
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createSubmitting}
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-500 font-bold text-white rounded-lg shadow-md"
                >
                  {createSubmitting ? "Onboarding..." : "Confirm & Launch Publication"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: RAZORPAY PAYMENT LINK GENERATOR */}
      {linkModalOpen && targetTenant && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-md w-full shadow-2xl">
            <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">💳</span>
                <h3 className="text-base font-bold text-white">Generate Razorpay Payment Link</h3>
              </div>
              <button
                onClick={() => setLinkModalOpen(false)}
                className="text-slate-400 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleGeneratePaymentLink} className="space-y-4 text-xs">
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <div className="text-slate-400">Publication:</div>
                <div className="text-white font-bold text-sm">{targetTenant.name}</div>
                <div className="text-slate-500 text-[11px] font-mono">newslinks.in/{targetTenant.slug}</div>
              </div>

              <div>
                <label className="block text-slate-300 font-bold uppercase mb-1">Billing Amount (INR) *</label>
                <input
                  type="number"
                  required
                  value={linkAmount}
                  onChange={(e) => setLinkAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white font-bold text-sm"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold uppercase mb-1">Customer / Owner Email *</label>
                <input
                  type="email"
                  required
                  value={linkEmail}
                  onChange={(e) => setLinkEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                />
              </div>

              {linkError && (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
                  {linkError}
                </div>
              )}

              {linkGenerated && (
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 space-y-2">
                  <div className="font-bold flex items-center gap-1.5 text-white">
                    <span>✅</span> Payment Link Generated:
                  </div>
                  <input
                    type="text"
                    readOnly
                    value={linkGenerated}
                    className="w-full px-3 py-2 bg-slate-950 border border-emerald-500/30 rounded-lg text-emerald-300 font-mono text-[11px]"
                  />
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(linkGenerated);
                        alert("Copied payment link to clipboard!");
                      }}
                      className="flex-1 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-bold text-center text-xs"
                    >
                      Copy Link
                    </button>
                    <a
                      href={linkGenerated}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded font-bold text-center text-xs"
                    >
                      Open Link ↗
                    </a>
                  </div>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLinkModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={linkLoading}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 font-bold text-white rounded-lg shadow-md"
                >
                  {linkLoading ? "Generating..." : "Generate Payment Link"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MANAGE PLAN & MODULES MODAL */}
      {planModalOpen && planTargetTenant && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg p-6 shadow-2xl">
            <h3 className="text-lg font-black text-white mb-1">
              Manage Plan &amp; Modules — {planTargetTenant.name}
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Switch subscription package or override individual CMS modules for <span className="font-mono text-amber-400">/{planTargetTenant.slug}</span>.
            </p>

            <form onSubmit={handleSavePlan} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">Subscription Package</label>
                <select
                  value={planDraftId}
                  onChange={(e) => applyPlanPreset(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm"
                >
                  <option value="basic">Basic Portal (₹499/mo)</option>
                  <option value="pro">Pro Publisher + ePaper (₹1,499/mo)</option>
                  <option value="bundle">Mobile Bundle Suite (₹2,999/mo)</option>
                </select>
              </div>

              <div>
                <div className="text-xs font-bold text-slate-300 uppercase mb-2">Module Overrides</div>
                <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                  {[
                    ["enableWebPortal", "Web Portal & CMS"],
                    ["enableBreakingNews", "Breaking Ticker"],
                    ["enableLiveTv", "24x7 Live TV"],
                    ["enablePolls", "Reader Polls"],
                    ["enableByokStorage", "BYOK R2 & Keys"],
                    ["enableEpaper", "Digital ePaper"],
                    ["enableYouTubeSync", "YouTube & Trending"],
                    ["enableMandiRates", "Mandi Rates"],
                    ["enablePreciousMetals", "Gold & Silver"],
                    ["enableStringers", "Stringer Reporters"],
                    ["enableCustomDomain", "Custom Domain"],
                    ["enableMobileApi", "Mobile App API"],
                  ].map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 p-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 cursor-pointer hover:border-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(planDraftFeatures[key])}
                        onChange={(e) =>
                          setPlanDraftFeatures((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                        className="accent-purple-500"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPlanModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={planSaving}
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-500 font-bold text-white rounded-lg text-sm shadow-md"
                >
                  {planSaving ? "Saving..." : "Save Plan & Modules"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB: SUPER ADMIN PROFILE & PASSWORD */}
      {activeTab === "PROFILE" && (
        <div className="max-w-7xl mx-auto px-6 pb-12 grid md:grid-cols-2 gap-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
            <h2 className="text-base font-bold text-white mb-1">Super Admin Profile</h2>
            <p className="text-xs text-slate-400 mb-4">Update your platform administrator name, login email, and phone.</p>
            <form onSubmit={handleSaveSaProfile} className="space-y-4">
              {saProfileMsg && (
                <div className={`p-3 rounded-xl text-xs ${saProfileMsg.startsWith("Error") ? "bg-rose-500/10 border border-rose-500/30 text-rose-300" : "bg-emerald-500/10 border border-emerald-500/30 text-emerald-300"}`}>
                  {saProfileMsg}
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={saProfile.name}
                  onChange={(e) => setSaProfile({ ...saProfile, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Login Email</label>
                <input
                  type="email"
                  required
                  value={saProfile.email}
                  onChange={(e) => setSaProfile({ ...saProfile, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Phone</label>
                <input
                  type="text"
                  value={saProfile.phone}
                  onChange={(e) => setSaProfile({ ...saProfile, phone: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={saProfileSaving}
                className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm rounded-xl"
              >
                {saProfileSaving ? "Saving..." : "Save Profile"}
              </button>
            </form>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
            <h2 className="text-base font-bold text-white mb-1">Change Super Admin Password</h2>
            <p className="text-xs text-slate-400 mb-4">Rotate your master console password. Minimum 8 characters.</p>
            <form onSubmit={handleSaveSaPassword} className="space-y-4">
              {saPassMsg && (
                <div className={`p-3 rounded-xl text-xs ${saPassMsg.startsWith("Error") ? "bg-rose-500/10 border border-rose-500/30 text-rose-300" : "bg-emerald-500/10 border border-emerald-500/30 text-emerald-300"}`}>
                  {saPassMsg}
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Current Password</label>
                <input
                  type="password"
                  required
                  value={saPasswords.currentPassword}
                  onChange={(e) => setSaPasswords({ ...saPasswords, currentPassword: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1">New Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={saPasswords.newPassword}
                  onChange={(e) => setSaPasswords({ ...saPasswords, newPassword: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Confirm New Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={saPasswords.confirmPassword}
                  onChange={(e) => setSaPasswords({ ...saPasswords, confirmPassword: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={saPassSaving}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm rounded-xl"
              >
                {saPassSaving ? "Updating..." : "Update Password"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* EDIT PUBLISHER MODAL */}
      {editModalOpen && editTargetTenant && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg p-6 shadow-2xl">
            <h3 className="text-lg font-black text-white mb-1">
              Edit Publisher — {editTargetTenant.name}
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Slug: <span className="font-mono text-amber-400">/{editTargetTenant.slug}</span>
            </p>
            <form onSubmit={handleSaveEditTenant} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Publication Name</label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Owner Name</label>
                  <input
                    type="text"
                    value={editForm.ownerName}
                    onChange={(e) => setEditForm({ ...editForm, ownerName: e.target.value })}
                    className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Owner Phone</label>
                  <input
                    type="text"
                    value={editForm.ownerPhone}
                    onChange={(e) => setEditForm({ ...editForm, ownerPhone: e.target.value })}
                    className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Owner Email</label>
                <input
                  type="email"
                  value={editForm.ownerEmail}
                  onChange={(e) => setEditForm({ ...editForm, ownerEmail: e.target.value })}
                  className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Custom Domain</label>
                  <input
                    type="text"
                    value={editForm.customDomain}
                    onChange={(e) => setEditForm({ ...editForm, customDomain: e.target.value })}
                    placeholder="news.domain.in"
                    className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Valid Until</label>
                  <input
                    type="date"
                    value={editForm.validUntil}
                    onChange={(e) => setEditForm({ ...editForm, validUntil: e.target.value })}
                    className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm"
                  />
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-400 font-bold text-slate-950 rounded-lg text-sm"
                >
                  {editSaving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CLIENT ADMIN PASSWORD RESET MODAL */}
      {clientPassModalOpen && clientPassTenant && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <h3 className="text-lg font-black text-white mb-1">
              Change Client Password — {clientPassTenant.name}
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Portal: <span className="font-mono text-amber-400">/{clientPassTenant.slug}/admin/login</span>
            </p>

            {clientPassResult ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-emerald-950/50 border border-emerald-500/40 space-y-2 text-xs font-mono">
                  <div className="text-emerald-300 font-bold font-sans text-sm">Client Password Updated!</div>
                  <div><span className="text-slate-400">Email:</span> <strong className="text-white">{clientPassResult.email}</strong></div>
                  <div><span className="text-slate-400">New Password:</span> <strong className="text-amber-300">{clientPassResult.password}</strong></div>
                  {clientPassResult.loginCode && (
                    <div><span className="text-slate-400">Login Code:</span> <strong className="text-white">{clientPassResult.loginCode}</strong></div>
                  )}
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setClientPassModalOpen(false)}
                    className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-lg text-sm"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleResetClientPassword} className="space-y-4">
                {clientPassError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                    {clientPassError}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1">
                    New Password (leave blank to auto-generate)
                  </label>
                  <input
                    type="text"
                    value={clientNewPassword}
                    onChange={(e) => setClientNewPassword(e.target.value)}
                    placeholder="Min 8 chars or leave blank"
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm font-mono"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={clientForceChange}
                    onChange={(e) => setClientForceChange(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <span>Force client to change password on next login</span>
                </label>
                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setClientPassModalOpen(false)}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={clientPassSaving}
                    className="px-5 py-2 bg-amber-500 hover:bg-amber-400 font-bold text-slate-950 rounded-lg text-sm"
                  >
                    {clientPassSaving ? "Updating..." : "Set Client Password"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
