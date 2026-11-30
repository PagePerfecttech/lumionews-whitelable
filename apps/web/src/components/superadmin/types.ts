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
  totalReporters?: number;
  failedInvoices: number;
  expiringSoon: number;
  leadCount: number;
  mediaBytes: number;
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

export interface HealthSnapshot {
  dbConnected: boolean;
  dbLatencyMs: number;
  dbSizeBytes: number | null;
  integrations: {
    razorpayConfigured: boolean;
    razorpayWebhookConfigured: boolean;
    r2Configured: boolean;
    onesignalConfigured: boolean;
    cloudflareConfigured: boolean;
    geminiConfigured: boolean;
    resendConfigured: boolean;
  };
  security: {
    nextAuthSecretConfigured: boolean;
    encryptionKeyConfigured: boolean;
    cronSecretConfigured: boolean;
    superAdminPasswordConfigured: boolean;
  };
}

export interface AuditLogItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  tenantId?: string | null;
  details?: string | null;
  actorName: string;
  actorEmail: string;
  createdAt: string;
}

export type SuperAdminSection =
  | "overview"
  | "publishers"
  | "syndicate"
  | "packages"
  | "subscriptions"
  | "billing"
  | "leads"
  | "ads"
  | "domains"
  | "storage"
  | "onesignal"
  | "integrations"
  | "health"
  | "security"
  | "audit"
  | "settings"
  | "profile";
