import { describe, expect, it, beforeEach, afterEach } from "bun:test";
import {
  getTenantConfig,
  getTenantName,
  getTenantShortName,
  getTenantSiteUrl,
  DEFAULT_TENANT_CONFIG,
} from "../src";

describe("Tenant Configuration Engine", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("should return baseline defaults when no overrides or env vars are set", () => {
    delete process.env.TENANT_NAME;
    delete process.env.NEXT_PUBLIC_TENANT_NAME;
    delete process.env.TENANT_SHORT_NAME;
    delete process.env.NEXT_PUBLIC_TENANT_SHORT_NAME;
    delete process.env.SITE_URL;
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.PRIMARY_COLOR;
    delete process.env.NEXT_PUBLIC_PRIMARY_COLOR;

    const config = getTenantConfig();
    expect(config.id).toBe("default");
    expect(config.name).toBe("News Portal");
    expect(config.shortName).toBe("NEWS");
    expect(config.theme.primaryColor).toBe("#2563EB");
    expect(config.siteUrl).toBe("http://localhost:3000");
  });

  it("should prioritize environment variables over defaults", () => {
    process.env.NEXT_PUBLIC_TENANT_NAME = "Andhra Times";
    process.env.NEXT_PUBLIC_TENANT_SHORT_NAME = "AT";
    process.env.NEXT_PUBLIC_SITE_URL = "https://andhratimes.example.com";
    process.env.NEXT_PUBLIC_PRIMARY_COLOR = "#0055aa";

    const config = getTenantConfig();
    expect(config.name).toBe("Andhra Times");
    expect(config.shortName).toBe("AT");
    expect(config.siteUrl).toBe("https://andhratimes.example.com");
    expect(config.domain).toBe("andhratimes.example.com");
    expect(config.theme.primaryColor).toBe("#0055aa");
    expect(getTenantName(config)).toBe("Andhra Times");
    expect(getTenantShortName(config)).toBe("AT");
    expect(getTenantSiteUrl(config)).toBe("https://andhratimes.example.com");
  });

  it("should test two independent sample publications with zero configuration leakage", () => {
    // Sample Publication 1: "Andhra Patrika" (Telugu/English broadsheet, Coastal AP)
    const pub1 = getTenantConfig({
      id: "andhra-patrika",
      slug: "andhra-patrika",
      name: "Andhra Patrika",
      nameLocal: "ఆంధ్ర పత్రిక",
      shortName: "AP",
      tagline: "Voice of Andhra",
      taglineLocal: "ఆంధ్రుల దినపత్రిక",
      siteUrl: "https://andhrapatrika.in",
      domain: "andhrapatrika.in",
      theme: { primaryColor: "#1e3a8a", accentColor: "#2563eb", themeColor: "#1e3a8a" },
      assets: {
        logoLightUrl: "/logos/patrika-light.png",
        logoDarkUrl: "/logos/patrika-dark.png",
        logoHorizontalRed: "/logos/patrika-red.png",
        logoHorizontalWhite: "/logos/patrika-white.png",
        faviconUrl: "/logos/patrika-favicon.ico",
        ogImageUrl: "/logos/patrika-og.png",
      },
      locale: { defaultLocale: "te", localeRegion: "te_IN", supportedLocales: ["te", "en"] },
      districts: [
        { code: "visakhapatnam", name: "Visakhapatnam", nameLocal: "విశాఖపట్నం", slug: "visakhapatnam" },
        { code: "vijayawada", name: "Vijayawada", nameLocal: "విజయవాడ", slug: "vijayawada" },
      ],
      organization: {
        publisherName: "Patrika Media Group",
        publisherNameLocal: "పత్రిక మీడియా గ్రూప్",
        contactEmail: "editor@andhrapatrika.in",
        socialLinks: { facebook: "https://facebook.com/andhrapatrika" },
      },
    });

    // Sample Publication 2: "Deccan Chronicle Express" (English portal, Telangana/Hyderabad)
    const pub2 = getTenantConfig({
      id: "deccan-express",
      slug: "deccan-express",
      name: "Deccan Express",
      nameLocal: "డెక్కన్ ఎక్స్‌ప్రెస్",
      shortName: "DE",
      tagline: "The Pulse of Deccan",
      taglineLocal: "దక్కన్ తాజా వార్తలు",
      siteUrl: "https://deccanexpress.com",
      domain: "deccanexpress.com",
      theme: { primaryColor: "#047857", accentColor: "#059669", themeColor: "#047857" },
      assets: {
        logoLightUrl: "/deccan/logo-green.svg",
        logoDarkUrl: "/deccan/logo-white.svg",
        logoHorizontalRed: "/deccan/logo-green.svg",
        logoHorizontalWhite: "/deccan/logo-white.svg",
        faviconUrl: "/deccan/favicon.png",
        ogImageUrl: "/deccan/og.jpg",
      },
      locale: { defaultLocale: "en", localeRegion: "en_IN", supportedLocales: ["en", "te"] },
      districts: [
        { code: "hyderabad", name: "Hyderabad", nameLocal: "హైదరాబాద్", slug: "hyderabad" },
        { code: "warangal", name: "Warangal", nameLocal: "వరంగల్", slug: "warangal" },
      ],
      organization: {
        publisherName: "Deccan Digital News Network",
        publisherNameLocal: "డెక్కన్ డిజిటల్ న్యూస్",
        contactEmail: "desk@deccanexpress.com",
        socialLinks: { twitter: "https://x.com/deccanexpress" },
      },
    });

    // Verify Publication 1 integrity
    expect(pub1.name).toBe("Andhra Patrika");
    expect(pub1.shortName).toBe("AP");
    expect(pub1.theme.primaryColor).toBe("#1e3a8a");
    expect(pub1.siteUrl).toBe("https://andhrapatrika.in");
    expect(pub1.districts.length).toBe(2);
    expect(pub1.districts[0].slug).toBe("visakhapatnam");
    expect(pub1.organization.publisherName).toBe("Patrika Media Group");

    // Verify Publication 2 integrity
    expect(pub2.name).toBe("Deccan Express");
    expect(pub2.shortName).toBe("DE");
    expect(pub2.theme.primaryColor).toBe("#047857");
    expect(pub2.siteUrl).toBe("https://deccanexpress.com");
    expect(pub2.districts.length).toBe(2);
    expect(pub2.districts[0].slug).toBe("hyderabad");
    expect(pub2.organization.publisherName).toBe("Deccan Digital News Network");

    // Verify NO leakage between pub1 and pub2
    expect(pub1.name).not.toBe(pub2.name);
    expect(pub1.theme.primaryColor).not.toBe(pub2.theme.primaryColor);
    expect(pub1.siteUrl).not.toBe(pub2.siteUrl);
    expect(pub1.assets.logoLightUrl).not.toBe(pub2.assets.logoLightUrl);
    expect(pub1.districts[0].slug).not.toBe(pub2.districts[0].slug);
    expect(pub1.organization.contactEmail).not.toBe(pub2.organization.contactEmail);
  });

  it("should normalize and validate domains and URLs properly", () => {
    const custom = getTenantConfig({
      siteUrl: "http://myportal.com/",
      adminUrl: "http://admin.myportal.com///",
      domain: "HTTPS://MyPortal.com/some/path",
    });

    expect(custom.siteUrl).toBe("http://myportal.com");
    expect(custom.adminUrl).toBe("http://admin.myportal.com");
    expect(custom.domain).toBe("myportal.com");
  });
});
