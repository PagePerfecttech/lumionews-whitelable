import { DEFAULT_TENANT_CONFIG, RAYALASEEMA_DISTRICTS } from "./defaults";
import type {
  TenantConfig,
  TenantDistrict,
  TenantOrganization,
  TenantOverrides,
} from "./types";

function envVal(key: string, nextPublicKey?: string): string | undefined {
  if (typeof process === "undefined" || !process.env) return undefined;
  if (nextPublicKey && process.env[nextPublicKey]) {
    return process.env[nextPublicKey]?.trim();
  }
  return process.env[key]?.trim();
}

function parseDistrictsJson(raw?: string): TenantDistrict[] | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // Malformed JSON falls back gracefully
  }
  return undefined;
}

function cleanUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  return /^https?:\/\//i.test(trimmed)
    ? trimmed.replace(/\/+$/, "")
    : `https://${trimmed.replace(/\/+$/, "")}`;
}

function cleanDomain(domain?: string): string | undefined {
  if (!domain) return undefined;
  return domain.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase();
}

/**
 * Resolves the active TenantConfig by combining:
 * 1. Default fallbacks (Rayalaseema News baseline)
 * 2. Dynamic database/site configuration overrides
 * 3. Environment variables (highest runtime priority for Vercel deployment isolation)
 */
export function getTenantConfig(overrides?: TenantOverrides): TenantConfig {
  const envDistricts = parseDistrictsJson(
    envVal("TENANT_DISTRICTS_JSON", "NEXT_PUBLIC_DISTRICTS_JSON")
  );

  const rawSiteUrl =
    overrides?.siteUrl ||
    envVal("SITE_URL", "NEXT_PUBLIC_SITE_URL") ||
    envVal("NEXT_PUBLIC_APP_URL") ||
    (typeof process !== "undefined" && process.env?.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined) ||
    (typeof process !== "undefined" && process.env?.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : undefined) ||
    DEFAULT_TENANT_CONFIG.siteUrl ||
    "http://localhost:3000";
  const siteUrl = cleanUrl(rawSiteUrl) || "http://localhost:3000";

  const rawAdminUrl =
    overrides?.adminUrl ||
    envVal("ADMIN_URL", "NEXT_PUBLIC_ADMIN_URL") ||
    envVal("NEXTAUTH_URL") ||
    DEFAULT_TENANT_CONFIG.adminUrl;
  const adminUrl = cleanUrl(rawAdminUrl) || DEFAULT_TENANT_CONFIG.adminUrl;

  const rawDomain =
    overrides?.domain ||
    envVal("TENANT_DOMAIN", "NEXT_PUBLIC_TENANT_DOMAIN") ||
    (typeof process !== "undefined" && process.env?.VERCEL_PROJECT_PRODUCTION_URL
      ? process.env.VERCEL_PROJECT_PRODUCTION_URL
      : undefined) ||
    (typeof process !== "undefined" && process.env?.VERCEL_URL
      ? process.env.VERCEL_URL
      : undefined) ||
    siteUrl;
  const domain = cleanDomain(rawDomain) || DEFAULT_TENANT_CONFIG.domain;

  const name =
    overrides?.name ||
    envVal("TENANT_NAME", "NEXT_PUBLIC_TENANT_NAME") ||
    DEFAULT_TENANT_CONFIG.name;

  const nameLocal =
    overrides?.nameLocal ||
    envVal("TENANT_NAME_LOCAL", "NEXT_PUBLIC_TENANT_NAME_LOCAL") ||
    DEFAULT_TENANT_CONFIG.nameLocal;

  const shortName =
    overrides?.shortName ||
    envVal("TENANT_SHORT_NAME", "NEXT_PUBLIC_TENANT_SHORT_NAME") ||
    DEFAULT_TENANT_CONFIG.shortName;

  const slug =
    overrides?.slug ||
    envVal("TENANT_SLUG", "NEXT_PUBLIC_TENANT_SLUG") ||
    DEFAULT_TENANT_CONFIG.slug;

  const id =
    overrides?.id ||
    envVal("TENANT_ID", "NEXT_PUBLIC_TENANT_ID") ||
    DEFAULT_TENANT_CONFIG.id;

  const tagline =
    envVal("TENANT_TAGLINE", "NEXT_PUBLIC_TENANT_TAGLINE") ||
    overrides?.tagline ||
    DEFAULT_TENANT_CONFIG.tagline;

  const taglineLocal =
    envVal("TENANT_TAGLINE_LOCAL", "NEXT_PUBLIC_TENANT_TAGLINE_LOCAL") ||
    overrides?.taglineLocal ||
    DEFAULT_TENANT_CONFIG.taglineLocal;

  const description =
    envVal("TENANT_DESCRIPTION", "NEXT_PUBLIC_TENANT_DESCRIPTION") ||
    overrides?.description ||
    DEFAULT_TENANT_CONFIG.description;

  const descriptionLocal =
    envVal("TENANT_DESCRIPTION_LOCAL", "NEXT_PUBLIC_TENANT_DESCRIPTION_LOCAL") ||
    overrides?.descriptionLocal ||
    DEFAULT_TENANT_CONFIG.descriptionLocal;

  const themeColor =
    overrides?.theme?.themeColor ||
    envVal("TENANT_THEME_COLOR", "NEXT_PUBLIC_THEME_COLOR") ||
    DEFAULT_TENANT_CONFIG.theme.themeColor;

  const primaryColor =
    overrides?.theme?.primaryColor ||
    envVal("TENANT_PRIMARY_COLOR", "NEXT_PUBLIC_PRIMARY_COLOR") ||
    DEFAULT_TENANT_CONFIG.theme.primaryColor;

  const accentColor =
    overrides?.theme?.accentColor ||
    envVal("TENANT_ACCENT_COLOR", "NEXT_PUBLIC_ACCENT_COLOR") ||
    DEFAULT_TENANT_CONFIG.theme.accentColor;

  const logoLightUrl =
    overrides?.assets?.logoLightUrl ||
    envVal("TENANT_LOGO_LIGHT_URL", "NEXT_PUBLIC_LOGO_LIGHT_URL") ||
    DEFAULT_TENANT_CONFIG.assets.logoLightUrl;

  const logoDarkUrl =
    overrides?.assets?.logoDarkUrl ||
    envVal("TENANT_LOGO_DARK_URL", "NEXT_PUBLIC_LOGO_DARK_URL") ||
    DEFAULT_TENANT_CONFIG.assets.logoDarkUrl;

  const faviconUrl =
    overrides?.assets?.faviconUrl ||
    envVal("TENANT_FAVICON_URL", "NEXT_PUBLIC_FAVICON_URL") ||
    DEFAULT_TENANT_CONFIG.assets.faviconUrl;

  const ogImageUrl =
    overrides?.assets?.ogImageUrl ||
    envVal("TENANT_OG_IMAGE_URL", "NEXT_PUBLIC_OG_IMAGE_URL") ||
    DEFAULT_TENANT_CONFIG.assets.ogImageUrl;

  const defaultLocale =
    overrides?.locale?.defaultLocale ||
    envVal("TENANT_DEFAULT_LOCALE", "NEXT_PUBLIC_DEFAULT_LOCALE") ||
    DEFAULT_TENANT_CONFIG.locale.defaultLocale;

  const localeRegion =
    overrides?.locale?.localeRegion ||
    envVal("TENANT_LOCALE_REGION", "NEXT_PUBLIC_LOCALE_REGION") ||
    DEFAULT_TENANT_CONFIG.locale.localeRegion;

  const publisherName =
    overrides?.organization?.publisherName ||
    envVal("TENANT_PUBLISHER_NAME", "NEXT_PUBLIC_PUBLISHER_NAME") ||
    name;

  const publisherNameLocal =
    overrides?.organization?.publisherNameLocal ||
    envVal("TENANT_PUBLISHER_NAME_LOCAL", "NEXT_PUBLIC_PUBLISHER_NAME_LOCAL") ||
    nameLocal;

  const contactEmail =
    overrides?.organization?.contactEmail ||
    envVal("TENANT_CONTACT_EMAIL", "NEXT_PUBLIC_CONTACT_EMAIL") ||
    DEFAULT_TENANT_CONFIG.organization.contactEmail;

  const contactPhone =
    envVal("TENANT_CONTACT_PHONE", "NEXT_PUBLIC_CONTACT_PHONE") ||
    overrides?.organization?.contactPhone ||
    DEFAULT_TENANT_CONFIG.organization.contactPhone;

  return {
    id,
    slug,
    name,
    nameLocal,
    shortName,
    tagline,
    taglineLocal,
    description,
    descriptionLocal,
    keywords: overrides?.keywords || DEFAULT_TENANT_CONFIG.keywords,
    domain,
    siteUrl,
    adminUrl,
    theme: {
      primaryColor,
      accentColor,
      themeColor,
    },
    assets: {
      logoLightUrl,
      logoDarkUrl,
      logoHorizontalRed: overrides?.assets?.logoHorizontalRed || logoLightUrl,
      logoHorizontalWhite: overrides?.assets?.logoHorizontalWhite || logoDarkUrl,
      faviconUrl,
      ogImageUrl,
    },
    locale: {
      defaultLocale,
      localeRegion,
      supportedLocales:
        overrides?.locale?.supportedLocales || DEFAULT_TENANT_CONFIG.locale.supportedLocales,
    },
    districts:
      envDistricts || overrides?.districts || DEFAULT_TENANT_CONFIG.districts,
    organization: {
      publisherName,
      publisherNameLocal,
      foundingDate:
        overrides?.organization?.foundingDate ||
        DEFAULT_TENANT_CONFIG.organization.foundingDate,
      contactEmail,
      contactPhone,
      address: {
        ...DEFAULT_TENANT_CONFIG.organization.address,
        ...overrides?.organization?.address,
      },
      socialLinks: {
        ...DEFAULT_TENANT_CONFIG.organization.socialLinks,
        ...overrides?.organization?.socialLinks,
      },
      disambiguatingDescription:
        overrides?.organization?.disambiguatingDescription ||
        DEFAULT_TENANT_CONFIG.organization.disambiguatingDescription,
    },
    features: {
      ...DEFAULT_TENANT_CONFIG.features,
      ...overrides?.features,
    },
  };
}

export function getTenantName(cfg?: TenantConfig): string {
  return (cfg || getTenantConfig()).name;
}

export function getTenantShortName(cfg?: TenantConfig): string {
  return (cfg || getTenantConfig()).shortName;
}

export function getTenantSiteUrl(cfg?: TenantConfig): string {
  return (cfg || getTenantConfig()).siteUrl;
}

export function getTenantAdminUrl(cfg?: TenantConfig): string {
  return (cfg || getTenantConfig()).adminUrl;
}

export function getTenantTheme(cfg?: TenantConfig) {
  return (cfg || getTenantConfig()).theme;
}

export function getTenantDistricts(cfg?: TenantConfig): TenantDistrict[] {
  return (cfg || getTenantConfig()).districts;
}

export function getTenantOrganization(cfg?: TenantConfig): TenantOrganization {
  return (cfg || getTenantConfig()).organization;
}

