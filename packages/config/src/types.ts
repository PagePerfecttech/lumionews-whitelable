export interface TenantDistrict {
  code: string;
  name: string;
  nameLocal: string;
  slug: string;
  lat?: number;
  lng?: number;
}

export interface TenantTheme {
  primaryColor: string;
  accentColor: string;
  themeColor: string;
}

export interface TenantAssets {
  logoLightUrl: string;
  logoDarkUrl: string;
  logoHorizontalRed: string;
  logoHorizontalWhite: string;
  faviconUrl: string;
  ogImageUrl: string;
}

export interface TenantLocale {
  defaultLocale: string;
  localeRegion: string;
  supportedLocales: string[];
}

export interface TenantAddress {
  streetAddress?: string;
  locality?: string;
  region?: string;
  postalCode?: string;
  country?: string;
}

export interface TenantSocialLinks {
  facebook?: string;
  twitter?: string;
  youtube?: string;
  instagram?: string;
  threads?: string;
  linkedin?: string;
  whatsappChannel?: string;
}

export interface TenantOrganization {
  legalName?: string;
  publisherName: string;
  publisherNameLocal: string;
  foundingDate?: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: TenantAddress;
  socialLinks: TenantSocialLinks;
  disambiguatingDescription?: string;
}

export interface TenantFeatureFlags {
  enableEpaper: boolean;
  enableLiveTv: boolean;
  enableMandiRates: boolean;
  enablePreciousMetals: boolean;
  enablePolls: boolean;
  enableYouTubeSync: boolean;
  enableStringers: boolean;
}

export interface TenantConfig {
  id: string;
  slug: string;
  name: string;
  nameLocal: string;
  shortName: string;
  tagline: string;
  taglineLocal: string;
  description: string;
  descriptionLocal: string;
  keywords: string[];
  domain: string;
  siteUrl: string;
  adminUrl: string;
  theme: TenantTheme;
  assets: TenantAssets;
  locale: TenantLocale;
  districts: TenantDistrict[];
  organization: TenantOrganization;
  features: TenantFeatureFlags;
}

export interface TenantOverrides {
  id?: string;
  slug?: string;
  name?: string;
  nameLocal?: string;
  shortName?: string;
  tagline?: string;
  taglineLocal?: string;
  description?: string;
  descriptionLocal?: string;
  keywords?: string[];
  domain?: string;
  siteUrl?: string;
  adminUrl?: string;
  theme?: Partial<TenantTheme>;
  assets?: Partial<TenantAssets>;
  locale?: Partial<TenantLocale>;
  districts?: TenantDistrict[];
  organization?: Partial<TenantOrganization>;
  features?: Partial<TenantFeatureFlags>;
}

