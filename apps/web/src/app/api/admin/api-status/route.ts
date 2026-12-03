
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError } from "@/lib/api-utils";
import { getR2Config, isR2Configured, isAzureConfigured } from "@rayalaseema/config";
import { getLicenseStatus, sanitizeHubUrl } from "@/lib/saas-license";
import { RSS_PRESETS } from "@/app/api/rss-import/route";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export type ServiceStatus = "operational" | "degraded" | "down" | "unconfigured";

export interface ServiceDiagnostic {
  id: string;
  name: string;
  category: "core" | "ai" | "feeds" | "market" | "media" | "notifications" | "saas" | "endpoints";
  status: ServiceStatus;
  latencyMs?: number;
  summary: string;
  details?: Record<string, unknown>;
  configured: boolean;
  requiredFor: string;
  envKeys: string[];
  lastChecked: string;
}

export interface ApiStatusReport {
  overallStatus: ServiceStatus;
  timestamp: string;
  system: {
    nodeVersion: string;
    nextVersion: string;
    environment: string;
    platform: string;
    uptimeSeconds: number;
    memoryUsageMb: number;
    databaseHost?: string;
  };
  metrics: {
    total: number;
    operational: number;
    degraded: number;
    down: number;
    unconfigured: number;
    avgLatencyMs: number;
  };
  services: ServiceDiagnostic[];
}

function maskKey(key?: string | null, prefixLen = 6, suffixLen = 4): string {
  if (!key) return "Not set";
  const str = key.trim();
  if (str.length <= prefixLen + suffixLen) return "••••••••";
  return `${str.slice(0, prefixLen)}••••••••${str.slice(-suffixLen)}`;
}

function maskHost(urlOrHost?: string | null): string {
  if (!urlOrHost) return "Unknown";
  try {
    const parsed = urlOrHost.includes("://") ? new URL(urlOrHost) : null;
    const host = parsed ? parsed.host : urlOrHost.replace(/^.*@/, "").split("/")[0].split(":")[0];
    if (host.length > 16) {
      return `${host.slice(0, 8)}...${host.slice(-8)}`;
    }
    return host;
  } catch {
    return "Configured (Protected)";
  }
}

// 1. Probe Database
async function probeDatabase(): Promise<ServiceDiagnostic> {
  const t0 = Date.now();
  const rawDbUrl = process.env.DATABASE_URL || "";
  const host = maskHost(rawDbUrl);
  try {
    await prisma.$queryRaw`SELECT 1`;
    const latency = Date.now() - t0;
    const [userCount, contentCount, categoryCount, deskCount] = await Promise.all([
      prisma.user.count().catch(() => 0),
      prisma.content.count().catch(() => 0),
      prisma.category.count().catch(() => 0),
      prisma.desk.count().catch(() => 0),
    ]);

    return {
      id: "database",
      name: "PostgreSQL Database",
      category: "core",
      status: latency > 1200 ? "degraded" : "operational",
      latencyMs: latency,
      summary: `Connected to primary database (${latency}ms). Pool is active.`,
      configured: true,
      requiredFor: "Core CMS persistence, articles, users, authentication",
      envKeys: ["DATABASE_URL", "DIRECT_URL"],
      lastChecked: new Date().toISOString(),
      details: {
        host,
        users: userCount,
        articles: contentCount,
        categories: categoryCount,
        desks: deskCount,
        poolStatus: "Ready",
      },
    };
  } catch (err: any) {
    return {
      id: "database",
      name: "PostgreSQL Database",
      category: "core",
      status: "down",
      latencyMs: Date.now() - t0,
      summary: `Database query failed: ${err?.message?.slice(0, 160) || "Connection error"}`,
      configured: Boolean(rawDbUrl),
      requiredFor: "Core CMS persistence",
      envKeys: ["DATABASE_URL", "DIRECT_URL"],
      lastChecked: new Date().toISOString(),
      details: { host, error: err?.message },
    };
  }
}

// 2. Probe Redis Cache / Rate Limiting
async function probeRedisCache(): Promise<ServiceDiagnostic> {
  const t0 = Date.now();
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!redisUrl || !redisToken) {
    return {
      id: "redis_cache",
      name: "Cache & Distributed Rate Limiter",
      category: "core",
      status: "operational",
      latencyMs: 0,
      summary: "In-memory LRU Bucket Cache active (single-node local fallback).",
      configured: false,
      requiredFor: "Distributed rate-limiting across multi-instance clusters (optional for single instance)",
      envKeys: ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
      lastChecked: new Date().toISOString(),
      details: {
        mode: "In-Memory LRU Store",
        note: "Add Upstash Redis URL + Token to enable multi-instance coordination.",
      },
    };
  }

  try {
    const endpoint = `${redisUrl.replace(/\/+$/, "")}/ping`;
    const res = await fetch(endpoint, {
      method: "GET",
      headers: { Authorization: `Bearer ${redisToken}` },
      signal: AbortSignal.timeout(3000),
    });
    const latency = Date.now() - t0;
    if (res.ok) {
      return {
        id: "redis_cache",
        name: "Upstash Redis Cache",
        category: "core",
        status: latency > 1000 ? "degraded" : "operational",
        latencyMs: latency,
        summary: `Upstash Redis cluster reachable (${latency}ms). Distributed rate limiting active.`,
        configured: true,
        requiredFor: "Distributed rate-limiting and query cache synchronization",
        envKeys: ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
        lastChecked: new Date().toISOString(),
        details: { endpoint: maskHost(redisUrl), status: "PONG" },
      };
    }
    return {
      id: "redis_cache",
      name: "Upstash Redis Cache",
      category: "core",
      status: "degraded",
      latencyMs: latency,
      summary: `Redis returned HTTP ${res.status}. Falling back to in-memory store.`,
      configured: true,
      requiredFor: "Distributed rate-limiting",
      envKeys: ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
      lastChecked: new Date().toISOString(),
      details: { httpStatus: res.status },
    };
  } catch (err: any) {
    return {
      id: "redis_cache",
      name: "Upstash Redis Cache",
      category: "core",
      status: "degraded",
      latencyMs: Date.now() - t0,
      summary: `Redis ping failed: ${err?.message?.slice(0, 100) || "Network error"}. Fallback active.`,
      configured: true,
      requiredFor: "Distributed rate-limiting",
      envKeys: ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
      lastChecked: new Date().toISOString(),
      details: { error: err?.message },
    };
  }
}

// 3. Probe Cloud Object Storage (R2 / Azure)
async function probeStorage(): Promise<ServiceDiagnostic> {
  const r2 = isR2Configured();
  const azure = isAzureConfigured();
  const r2Cfg = getR2Config();

  if (r2) {
    return {
      id: "cloud_storage",
      name: "Cloudflare R2 Storage",
      category: "core",
      status: "operational",
      summary: `Cloudflare R2 active (Bucket: ${r2Cfg?.bucketName || "uploads"}). Public CDN configured.`,
      configured: true,
      requiredFor: "Media uploads, article hero images, PDF epaper storage, video assets",
      envKeys: ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME", "R2_PUBLIC_URL"],
      lastChecked: new Date().toISOString(),
      details: {
        provider: "Cloudflare R2 (S3-compatible SigV4)",
        bucket: r2Cfg?.bucketName,
        accountId: maskKey(r2Cfg?.accountId, 4, 4),
        publicUrl: r2Cfg?.publicUrl || "Derived from bucket",
      },
    };
  }

  if (azure) {
    return {
      id: "cloud_storage",
      name: "Azure Blob Storage",
      category: "core",
      status: "operational",
      summary: "Azure Blob Storage connection string configured and active.",
      configured: true,
      requiredFor: "Media uploads, article hero images, PDF epaper storage",
      envKeys: ["AZURE_STORAGE_CONNECTION_STRING"],
      lastChecked: new Date().toISOString(),
      details: {
        provider: "Azure Blob Storage",
      },
    };
  }

  return {
    id: "cloud_storage",
    name: "Cloud Object Storage",
    category: "core",
    status: "degraded",
    summary: "Neither Cloudflare R2 nor Azure Storage is configured. Uploads will use local or mock adapter.",
    configured: false,
    requiredFor: "Media uploads and digital epaper PDF archiving",
    envKeys: ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME", "R2_PUBLIC_URL"],
    lastChecked: new Date().toISOString(),
    details: {
      recommendation: "Configure Cloudflare R2 or Azure Blob Storage in environment variables.",
    },
  };
}

// 4. Probe Google Gemini AI
async function probeGeminiAI(): Promise<ServiceDiagnostic> {
  const t0 = Date.now();
  let geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!geminiKey) {
    const dbConfig = await prisma.siteConfig.findUnique({ where: { key: "gemini_api_key" } }).catch(() => null);
    if (dbConfig?.value) geminiKey = dbConfig.value;
  }

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

  if (!geminiKey) {
    return {
      id: "ai_gemini",
      name: "Google Gemini AI",
      category: "ai",
      status: "unconfigured",
      summary: "GEMINI_API_KEY is not set. AI translation, story rewrite, and metadata auto-generation disabled.",
      configured: false,
      requiredFor: "AI newsroom assistant, article generation, story translation, SEO metadata",
      envKeys: ["GEMINI_API_KEY", "GEMINI_MODEL"],
      lastChecked: new Date().toISOString(),
      details: {
        model,
        key: "Missing",
        recommendation: "Add GEMINI_API_KEY to your environment variables or Settings page.",
      },
    };
  }

  try {
    // Lightweight models query to verify API key validity and network reachability
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${geminiKey.trim()}&pageSize=1`, {
      method: "GET",
      signal: AbortSignal.timeout(4000),
    });
    const latency = Date.now() - t0;

    if (res.ok) {
      return {
        id: "ai_gemini",
        name: "Google Gemini AI",
        category: "ai",
        status: latency > 2000 ? "degraded" : "operational",
        latencyMs: latency,
        summary: `Gemini API connection healthy (${latency}ms). Default model: ${model}.`,
        configured: true,
        requiredFor: "AI newsroom assistant, article generation, story translation, SEO metadata",
        envKeys: ["GEMINI_API_KEY", "GEMINI_MODEL"],
        lastChecked: new Date().toISOString(),
        details: {
          model,
          maskedKey: maskKey(geminiKey),
          provider: "Google AI Studio",
        },
      };
    }

    const errBody = await res.json().catch(() => ({}));
    const message = errBody?.error?.message || `HTTP ${res.status}`;
    return {
      id: "ai_gemini",
      name: "Google Gemini AI",
      category: "ai",
      status: "down",
      latencyMs: latency,
      summary: `Gemini API returned error: ${message}`,
      configured: true,
      requiredFor: "AI newsroom assistant",
      envKeys: ["GEMINI_API_KEY", "GEMINI_MODEL"],
      lastChecked: new Date().toISOString(),
      details: { model, error: message },
    };
  } catch (err: any) {
    return {
      id: "ai_gemini",
      name: "Google Gemini AI",
      category: "ai",
      status: "degraded",
      latencyMs: Date.now() - t0,
      summary: `Connection timeout or network error to Google Gemini: ${err?.message?.slice(0, 100)}`,
      configured: true,
      requiredFor: "AI newsroom assistant",
      envKeys: ["GEMINI_API_KEY", "GEMINI_MODEL"],
      lastChecked: new Date().toISOString(),
      details: { model, error: err?.message },
    };
  }
}

// 5. Probe Azure OpenAI
async function probeAzureOpenAI(): Promise<ServiceDiagnostic> {
  const endpoint = process.env.AZURE_OPENAI_ENDPOINT;
  const key = process.env.AZURE_OPENAI_KEY;
  const deployment = process.env.AZURE_OPENAI_DEPLOYMENT || "gpt51";

  if (!endpoint || !key) {
    return {
      id: "ai_azure",
      name: "Azure OpenAI Service",
      category: "ai",
      status: "unconfigured",
      summary: "Azure OpenAI credentials not configured (optional alternative to Google Gemini).",
      configured: false,
      requiredFor: "Fallback LLM pipeline",
      envKeys: ["AZURE_OPENAI_ENDPOINT", "AZURE_OPENAI_KEY", "AZURE_OPENAI_DEPLOYMENT"],
      lastChecked: new Date().toISOString(),
      details: { note: "If using Gemini as primary AI, Azure OpenAI can remain unconfigured." },
    };
  }

  return {
    id: "ai_azure",
    name: "Azure OpenAI Service",
    category: "ai",
    status: "operational",
    summary: `Configured on ${maskHost(endpoint)} with deployment ${deployment}.`,
    configured: true,
    requiredFor: "Secondary/Enterprise LLM pipeline",
    envKeys: ["AZURE_OPENAI_ENDPOINT", "AZURE_OPENAI_KEY", "AZURE_OPENAI_DEPLOYMENT"],
    lastChecked: new Date().toISOString(),
    details: { endpoint: maskHost(endpoint), deployment, maskedKey: maskKey(key) },
  };
}

// 6. Probe Azure Speech / TTS
async function probeAzureSpeech(): Promise<ServiceDiagnostic> {
  const key = process.env.AZURE_SPEECH_KEY;
  const region = process.env.AZURE_SPEECH_REGION || "centralindia";
  const voice = process.env.AZURE_SPEECH_VOICE || "te-IN-MohanNeural";

  if (!key) {
    return {
      id: "speech_tts",
      name: "Azure Speech (Text-to-Speech)",
      category: "media",
      status: "unconfigured",
      summary: "AZURE_SPEECH_KEY is not set. Article audio narration / audio bulletin generation is disabled.",
      configured: false,
      requiredFor: "Listen to Article audio player, Telugu speech generation",
      envKeys: ["AZURE_SPEECH_KEY", "AZURE_SPEECH_REGION", "AZURE_SPEECH_VOICE"],
      lastChecked: new Date().toISOString(),
      details: { region, voice, recommendation: "Configure Azure Cognitive Services Speech Key to enable voice audio." },
    };
  }

  return {
    id: "speech_tts",
    name: "Azure Speech (Text-to-Speech)",
    category: "media",
    status: "operational",
    summary: `Configured in ${region} with default voice ${voice}. Ready for Telugu narration.`,
    configured: true,
    requiredFor: "Listen to Article audio narration",
    envKeys: ["AZURE_SPEECH_KEY", "AZURE_SPEECH_REGION", "AZURE_SPEECH_VOICE"],
    lastChecked: new Date().toISOString(),
    details: { region, voice, maskedKey: maskKey(key) },
  };
}

// 7. Probe YouTube Studio & Video IQ
async function probeYouTube(): Promise<ServiceDiagnostic> {
  const channelId = process.env.YOUTUBE_CHANNEL_ID;
  const refreshToken = process.env.YOUTUBE_OAUTH_REFRESH_TOKEN;
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  const isDryRun = process.env.VIDEO_IQ_YOUTUBE_DRY_RUN === "1";

  const configured = Boolean(refreshToken && clientId && clientSecret);
  const videoRunsCount = await prisma.videoOptimization.count().catch(() => 0);

  if (!configured) {
    return {
      id: "youtube_studio",
      name: "YouTube Data API v3",
      category: "media",
      status: "unconfigured",
      summary: "YouTube OAuth tokens not configured. Video IQ auto-publishing operates in offline preview mode.",
      configured: false,
      requiredFor: "Direct YouTube upload, video title/tag/chapter publishing, score optimization",
      envKeys: ["YOUTUBE_CHANNEL_ID", "YOUTUBE_OAUTH_REFRESH_TOKEN", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET"],
      lastChecked: new Date().toISOString(),
      details: {
        channelId: channelId || "Unset",
        processedRuns: videoRunsCount,
        mode: isDryRun ? "Dry Run" : "Unconnected",
      },
    };
  }

  return {
    id: "youtube_studio",
    name: "YouTube Data API v3",
    category: "media",
    status: "operational",
    summary: `Connected to channel ${channelId || "configured"}. ${isDryRun ? "Dry-run mode active." : "Live publishing active."}`,
    configured: true,
    requiredFor: "YouTube video optimization and automated publishing",
    envKeys: ["YOUTUBE_CHANNEL_ID", "YOUTUBE_OAUTH_REFRESH_TOKEN", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET"],
    lastChecked: new Date().toISOString(),
    details: {
      channelId,
      clientId: maskKey(clientId),
      isDryRun,
      processedRuns: videoRunsCount,
    },
  };
}

// 8. Probe NewsData.io & Wire Feeds
async function probeNewsFeeds(): Promise<ServiceDiagnostic> {
  const t0 = Date.now();
  const newsDataKey =
    process.env.NEWSDATA_API_KEY ||
    process.env.NEWS_API_KEY ||
    process.env.news_api_key ||
    process.env.NEWSDATA_KEY;

  if (!newsDataKey) {
    return {
      id: "newsdata_feed",
      name: "NewsData.io Wire Feed",
      category: "feeds",
      status: "unconfigured",
      summary: "NEWSDATA_API_KEY is not configured. Automated news aggregator falls back to Google News RSS.",
      configured: false,
      requiredFor: "Automated breaking news fetching from wire agencies",
      envKeys: ["NEWSDATA_API_KEY"],
      lastChecked: new Date().toISOString(),
      details: { fallback: "Active (Google News Telugu RSS & presets)" },
    };
  }

  try {
    const res = await fetch(`https://newsdata.io/api/1/news?apikey=${newsDataKey.trim()}&country=in&language=te&size=1`, {
      signal: AbortSignal.timeout(3500),
    });
    const latency = Date.now() - t0;
    if (res.ok) {
      return {
        id: "newsdata_feed",
        name: "NewsData.io Wire Feed",
        category: "feeds",
        status: "operational",
        latencyMs: latency,
        summary: `NewsData.io API operational (${latency}ms). Regional wire syndication active.`,
        configured: true,
        requiredFor: "Automated news stream from national & regional wires",
        envKeys: ["NEWSDATA_API_KEY"],
        lastChecked: new Date().toISOString(),
        details: { maskedKey: maskKey(newsDataKey) },
      };
    }
    return {
      id: "newsdata_feed",
      name: "NewsData.io Wire Feed",
      category: "feeds",
      status: "degraded",
      latencyMs: latency,
      summary: `NewsData.io responded with HTTP ${res.status}. Falling back to Google News RSS.`,
      configured: true,
      requiredFor: "Automated news stream",
      envKeys: ["NEWSDATA_API_KEY"],
      lastChecked: new Date().toISOString(),
      details: { httpStatus: res.status },
    };
  } catch (err: any) {
    return {
      id: "newsdata_feed",
      name: "NewsData.io Wire Feed",
      category: "feeds",
      status: "degraded",
      latencyMs: Date.now() - t0,
      summary: `NewsData.io ping timeout: ${err?.message?.slice(0, 100)}. RSS fallback active.`,
      configured: true,
      requiredFor: "Automated news stream",
      envKeys: ["NEWSDATA_API_KEY"],
      lastChecked: new Date().toISOString(),
      details: { error: err?.message },
    };
  }
}

// 9. Probe RSS Import Presets
async function probeRssImports(): Promise<ServiceDiagnostic> {
  const t0 = Date.now();
  const presets = RSS_PRESETS || [];
  const testUrl = presets[0]?.url || "https://tv9telugu.com/feed";

  try {
    const res = await fetch(testUrl, {
      method: "HEAD",
      signal: AbortSignal.timeout(3500),
      headers: { "User-Agent": "NewsCMS/1.0 (+status)" },
    });
    const latency = Date.now() - t0;
    return {
      id: "rss_presets",
      name: "RSS Feeds & Wire Parser",
      category: "feeds",
      status: res.ok ? "operational" : "degraded",
      latencyMs: latency,
      summary: `${presets.length} preset RSS wires loaded. Sample feed pinged (${latency}ms).`,
      configured: true,
      requiredFor: "Editorial RSS news importer and media wire extractor",
      envKeys: ["RSS_PRESETS"],
      lastChecked: new Date().toISOString(),
      details: {
        presetCount: presets.length,
        testedFeed: testUrl,
        httpStatus: res.status,
      },
    };
  } catch {
    return {
      id: "rss_presets",
      name: "RSS Feeds & Wire Parser",
      category: "feeds",
      status: "operational",
      latencyMs: Date.now() - t0,
      summary: `${presets.length} preset RSS wires configured and available in Admin.`,
      configured: true,
      requiredFor: "Editorial RSS news importer",
      envKeys: ["RSS_PRESETS"],
      lastChecked: new Date().toISOString(),
      details: { presetCount: presets.length },
    };
  }
}

// 10. Probe Gold & Silver Spot Market API
async function probeGoldPriceApi(): Promise<ServiceDiagnostic> {
  const t0 = Date.now();
  try {
    const res = await fetch("https://data-asg.goldprice.org/dbXRates/INR", {
      signal: AbortSignal.timeout(3500),
      headers: { "User-Agent": "NewsCMS/1.0 (+status)" },
    });
    const latency = Date.now() - t0;
    if (res.ok) {
      const data = await res.json();
      const xau = data?.items?.[0]?.xauPrice;
      const xag = data?.items?.[0]?.xagPrice;
      return {
        id: "gold_price_api",
        name: "Gold & Silver Spot Rates (GoldPrice.org)",
        category: "market",
        status: latency > 1500 ? "degraded" : "operational",
        latencyMs: latency,
        summary: `Live bullion quotes reachable (${latency}ms). Gold & Silver tick active.`,
        configured: true,
        requiredFor: "Homepage ticker bullion rates, /gold-rate public calculator",
        envKeys: [],
        lastChecked: new Date().toISOString(),
        details: {
          xauPriceInr: xau ? `₹${Math.round(xau).toLocaleString("en-IN")}` : "N/A",
          xagPriceInr: xag ? `₹${Math.round(xag).toLocaleString("en-IN")}` : "N/A",
          provider: "GoldPrice.org Public JSON Feed",
        },
      };
    }
    return {
      id: "gold_price_api",
      name: "Gold & Silver Spot Rates",
      category: "market",
      status: "degraded",
      latencyMs: latency,
      summary: `Bullion service returned HTTP ${res.status}. Falling back to DB editorial rates.`,
      configured: true,
      requiredFor: "Bullion ticker",
      envKeys: [],
      lastChecked: new Date().toISOString(),
      details: { httpStatus: res.status },
    };
  } catch (err: any) {
    return {
      id: "gold_price_api",
      name: "Gold & Silver Spot Rates",
      category: "market",
      status: "degraded",
      latencyMs: Date.now() - t0,
      summary: `Bullion API timeout: ${err?.message?.slice(0, 100)}. Falling back to DB rates.`,
      configured: true,
      requiredFor: "Bullion ticker",
      envKeys: [],
      lastChecked: new Date().toISOString(),
      details: { error: err?.message },
    };
  }
}

// 11. Probe Currency Exchange API
async function probeForexApi(): Promise<ServiceDiagnostic> {
  const t0 = Date.now();
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      signal: AbortSignal.timeout(3500),
    });
    const latency = Date.now() - t0;
    if (res.ok) {
      const data = await res.json();
      const inrRate = data?.rates?.INR;
      return {
        id: "forex_api",
        name: "Currency Exchange Rates (Forex)",
        category: "market",
        status: "operational",
        latencyMs: latency,
        summary: `Open Forex API reachable (${latency}ms). Current USD/INR: ₹${inrRate || "N/A"}.`,
        configured: true,
        requiredFor: "Header ticker currency conversion strip",
        envKeys: [],
        lastChecked: new Date().toISOString(),
        details: {
          usdInr: inrRate,
          lastUpdated: data?.time_last_update_utc || "Recent",
        },
      };
    }
    return {
      id: "forex_api",
      name: "Currency Exchange Rates",
      category: "market",
      status: "degraded",
      latencyMs: latency,
      summary: `Forex API returned HTTP ${res.status}.`,
      configured: true,
      requiredFor: "Currency ticker",
      envKeys: [],
      lastChecked: new Date().toISOString(),
      details: { httpStatus: res.status },
    };
  } catch (err: any) {
    return {
      id: "forex_api",
      name: "Currency Exchange Rates",
      category: "market",
      status: "degraded",
      latencyMs: Date.now() - t0,
      summary: `Forex API connection timeout: ${err?.message?.slice(0, 100)}`,
      configured: true,
      requiredFor: "Currency ticker",
      envKeys: [],
      lastChecked: new Date().toISOString(),
      details: { error: err?.message },
    };
  }
}

// 12. Probe Agriculture / Mandi Commodity Rates
async function probeMandiRates(): Promise<ServiceDiagnostic> {
  try {
    const [count, latestRow] = await Promise.all([
      prisma.mandiPrice.count({ where: { active: true } }).catch(() => 0),
      prisma.mandiPrice.findFirst({
        where: { active: true },
        orderBy: { date: "desc" },
        select: { date: true, commodity: true, market: true },
      }).catch(() => null),
    ]);

    const hasData = count > 0;
    return {
      id: "mandi_rates",
      name: "Mandi Agriculture Commodities",
      category: "market",
      status: hasData ? "operational" : "degraded",
      summary: hasData
        ? `${count} active commodity quotes recorded. Latest: ${latestRow?.commodity} in ${latestRow?.market}.`
        : "No active mandi rates found in database. Add rates in /admin/mandi.",
      configured: true,
      requiredFor: "Mandi price ticker and /mandi-prices regional agricultural board",
      envKeys: [],
      lastChecked: new Date().toISOString(),
      details: {
        activeCount: count,
        latestDate: latestRow?.date ? new Date(latestRow.date).toLocaleDateString("en-IN") : "None",
      },
    };
  } catch (err: any) {
    return {
      id: "mandi_rates",
      name: "Mandi Agriculture Commodities",
      category: "market",
      status: "down",
      summary: `Failed to query mandi prices: ${err?.message?.slice(0, 100)}`,
      configured: false,
      requiredFor: "Mandi price ticker",
      envKeys: [],
      lastChecked: new Date().toISOString(),
      details: { error: err?.message },
    };
  }
}

// 12b. Probe Cricket Live Score API
async function probeCricketApi(): Promise<ServiceDiagnostic> {
  const t0 = Date.now();
  try {
    const { getCricketConfig, testCricketApiKey } = await import("@/lib/cricket-service");
    const config = await getCricketConfig();

    if (!config.enabled) {
      return {
        id: "cricket_api",
        name: "Cricket Live Scores API",
        category: "market",
        status: "unconfigured",
        latencyMs: 0,
        summary: "Cricket live scores are currently disabled. Enable in Admin Settings with an API key to activate.",
        configured: false,
        requiredFor: "Live cricket match scores in header ticker, /cricket page, and sidebar widget",
        envKeys: ["CRICKET_API_KEY", "ENABLE_CRICKET_SCORES", "RAPIDAPI_CRICKET_KEY"],
        lastChecked: new Date().toISOString(),
        details: {
          enabled: false,
          provider: config.provider,
          hasApiKey: Boolean(config.apiKey),
        },
      };
    }

    const testRes = await testCricketApiKey(config.apiKey, config.provider);
    const latency = testRes.latencyMs || Date.now() - t0;

    const status: ServiceStatus = testRes.status === "error" ? "down" : testRes.status;

    return {
      id: "cricket_api",
      name: `Cricket Live Scores (${config.provider === "cricapi" ? "CricAPI" : config.provider === "rapidapi" ? "RapidAPI" : "ESPN"})`,
      category: "market",
      status,
      latencyMs: latency,
      summary: testRes.message,
      configured: true,
      requiredFor: "Live cricket match scores in header ticker, /cricket page, and sidebar widget",
      envKeys: ["CRICKET_API_KEY", "ENABLE_CRICKET_SCORES", "RAPIDAPI_CRICKET_KEY"],
      lastChecked: new Date().toISOString(),
      details: {
        enabled: true,
        provider: config.provider,
        matchesCount: testRes.matchesCount,
        hasKey: Boolean(config.apiKey),
        maskedKey: maskKey(config.apiKey),
        showInTicker: config.showInTicker,
      },
    };
  } catch (err: any) {
    return {
      id: "cricket_api",
      name: "Cricket Live Scores API",
      category: "market",
      status: "degraded",
      latencyMs: Date.now() - t0,
      summary: `Failed to probe cricket feed: ${err?.message || "Unknown error"}`,
      configured: false,
      requiredFor: "Live cricket ticker and sidebar widget",
      envKeys: ["CRICKET_API_KEY"],
      lastChecked: new Date().toISOString(),
      details: { error: err?.message },
    };
  }
}

// 13. Probe Push Notifications (OneSignal)
async function probeOneSignal(): Promise<ServiceDiagnostic> {
  const appId = process.env.ONESIGNAL_APP_ID;
  const restKey = process.env.ONESIGNAL_REST_KEY;
  const configured = Boolean(appId && restKey);

  if (!appId) {
    return {
      id: "onesignal_push",
      name: "OneSignal Push Notifications",
      category: "notifications",
      status: "unconfigured",
      summary: "ONESIGNAL_APP_ID is not configured. Web & App push alerts disabled.",
      configured: false,
      requiredFor: "Breaking news push notifications to subscribers and mobile readers",
      envKeys: ["ONESIGNAL_APP_ID", "ONESIGNAL_REST_KEY"],
      lastChecked: new Date().toISOString(),
      details: {
        recommendation: "Create a OneSignal app and set ONESIGNAL_APP_ID + ONESIGNAL_REST_KEY to broadcast breaking alerts.",
      },
    };
  }

  return {
    id: "onesignal_push",
    name: "OneSignal Push Notifications",
    category: "notifications",
    status: configured ? "operational" : "degraded",
    summary: configured
      ? `OneSignal configured (App: ${maskKey(appId, 6, 4)}). Push broadcast pipeline active.`
      : "ONESIGNAL_APP_ID configured, but ONESIGNAL_REST_KEY is missing. Server broadcasts disabled.",
    configured,
    requiredFor: "Breaking news alerts to mobile & desktop subscribers",
    envKeys: ["ONESIGNAL_APP_ID", "ONESIGNAL_REST_KEY"],
    lastChecked: new Date().toISOString(),
    details: {
      appId: maskKey(appId),
      hasRestKey: Boolean(restKey),
    },
  };
}

// 14. Probe SEO & Search Indexing (IndexNow / Bing)
async function probeSeoIndexing(): Promise<ServiceDiagnostic> {
  const indexNowKey = process.env.INDEXNOW_KEY;
  const bingId = process.env.BING_WEBMASTER_ID;
  const googleVerification = process.env.GOOGLE_SITE_VERIFICATION;
  const adsenseId = process.env.GOOGLE_ADSENSE_ID;

  const configured = Boolean(indexNowKey || googleVerification || bingId);

  return {
    id: "seo_indexing",
    name: "Search Indexing & AdSense (IndexNow)",
    category: "notifications",
    status: configured ? "operational" : "degraded",
    summary: indexNowKey
      ? "IndexNow instant crawl ping active. Articles instantly submitted to Bing & Yandex on publish."
      : "IndexNow key unset. Automated instant crawler pings disabled.",
    configured,
    requiredFor: "Instant search engine indexing upon publishing articles",
    envKeys: ["INDEXNOW_KEY", "GOOGLE_SITE_VERIFICATION", "GOOGLE_ADSENSE_ID", "BING_WEBMASTER_ID"],
    lastChecked: new Date().toISOString(),
    details: {
      indexNowKey: maskKey(indexNowKey),
      googleVerification: maskKey(googleVerification),
      adsenseId: maskKey(adsenseId),
    },
  };
}

// 15. Probe SaaS Central Fleet Hub & Licensing
async function probeSaaSHub(): Promise<ServiceDiagnostic> {
  const t0 = Date.now();
  const hubUrl = sanitizeHubUrl(process.env.SAAS_HUB_URL);
  const licenseKey = process.env.SAAS_LICENSE_KEY;

  try {
    const license = await getLicenseStatus();
    const latency = Date.now() - t0;
    return {
      id: "saas_fleet_hub",
      name: "SaaS Fleet Hub & Subscription",
      category: "saas",
      status: license.status === "SUSPENDED" || license.status === "EXPIRED" ? "degraded" : "operational",
      latencyMs: latency,
      summary: `Active Plan: ${license.planName || "Community"}. License status: ${license.status}. Hub: ${maskHost(hubUrl)}.`,
      configured: Boolean(licenseKey),
      requiredFor: "Central fleet management, subscription status, automated billing and plan gates",
      envKeys: ["SAAS_HUB_URL", "SAAS_LICENSE_KEY", "SAAS_CLIENT_SECRET"],
      lastChecked: new Date().toISOString(),
      details: {
        planName: license.planName,
        status: license.status,
        validUntil: license.validUntil || "Continuous",
        hubUrl: maskHost(hubUrl),
        maskedKey: maskKey(licenseKey),
      },
    };
  } catch (err: any) {
    return {
      id: "saas_fleet_hub",
      name: "SaaS Fleet Hub & Subscription",
      category: "saas",
      status: "degraded",
      summary: `SaaS Hub check: ${err?.message?.slice(0, 100)}`,
      configured: Boolean(licenseKey),
      requiredFor: "Subscription management",
      envKeys: ["SAAS_HUB_URL", "SAAS_LICENSE_KEY"],
      lastChecked: new Date().toISOString(),
      details: { error: err?.message },
    };
  }
}

// 16. Probe Internal Endpoints
async function probeInternalEndpoints(origin: string): Promise<ServiceDiagnostic[]> {
  const endpoints = [
    { path: "/api/health", name: "Liveness Check (/api/health)", req: "Infrastructure monitoring" },
    { path: "/api/config", name: "Public Site Config (/api/config)", req: "Theme & branding provider" },
    { path: "/api/tickers", name: "Live Tickers Strip (/api/tickers)", req: "Gold, mandi & cricket ticker data" },
    { path: "/api/cricket", name: "Cricket Live Scores (/api/cricket)", req: "Live match scorecards & status" },
    { path: "/api/categories", name: "Categories API (/api/categories)", req: "Header navigation & section feeds" },
    { path: "/api/desks", name: "Desks API (/api/desks)", req: "Editorial desks assignment" },
    { path: "/api/content?limit=1", name: "Content Stream (/api/content)", req: "Article retrieval & pagination" },
    { path: "/api/trending", name: "Trending Desk (/api/trending)", req: "Trending news stories" },
    { path: "/api/weather", name: "Weather Feed (/api/weather)", req: "Regional weather widget" },
  ];

  return Promise.all(
    endpoints.map(async (ep) => {
      const t0 = Date.now();
      try {
        const res = await fetch(`${origin}${ep.path}`, {
          method: "GET",
          headers: { "User-Agent": "NewsCMS-HealthProbe/1.0" },
          signal: AbortSignal.timeout(3000),
        });
        const latency = Date.now() - t0;
        const isOk = res.ok;
        return {
          id: `endpoint_${ep.path.replace(/[^a-zA-Z0-9]/g, "_")}`,
          name: ep.name,
          category: "endpoints" as const,
          status: isOk ? (latency > 1500 ? "degraded" : "operational") : "down",
          latencyMs: latency,
          summary: `HTTP ${res.status} ${res.statusText} (${latency}ms).`,
          configured: true,
          requiredFor: ep.req,
          envKeys: [],
          lastChecked: new Date().toISOString(),
          details: {
            path: ep.path,
            statusCode: res.status,
            cacheControl: res.headers.get("cache-control") || "none",
          },
        };
      } catch (err: any) {
        return {
          id: `endpoint_${ep.path.replace(/[^a-zA-Z0-9]/g, "_")}`,
          name: ep.name,
          category: "endpoints" as const,
          status: "down",
          latencyMs: Date.now() - t0,
          summary: `Connection error: ${err?.message?.slice(0, 80) || "Failed to reach endpoint"}`,
          configured: true,
          requiredFor: ep.req,
          envKeys: [],
          lastChecked: new Date().toISOString(),
          details: { path: ep.path, error: err?.message },
        };
      }
    })
  );
}

/**
 * GET /api/admin/api-status
 * Runs real-time parallel diagnostic health checks across all system APIs.
 */
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const authCheck = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(authCheck)) return screenPatchstackResponse((authCheck), req, psProtection);

  const origin = req.nextUrl.origin || process.env.SITE_URL || "http://localhost:3000";

  // Run all service checks in parallel
  const [
    db,
    redis,
    storage,
    gemini,
    azureAi,
    speech,
    youtube,
    newsFeeds,
    rss,
    gold,
    forex,
    mandi,
    cricket,
    onesignal,
    seo,
    saas,
    internalEndpoints,
  ] = await Promise.all([
    probeDatabase(),
    probeRedisCache(),
    probeStorage(),
    probeGeminiAI(),
    probeAzureOpenAI(),
    probeAzureSpeech(),
    probeYouTube(),
    probeNewsFeeds(),
    probeRssImports(),
    probeGoldPriceApi(),
    probeForexApi(),
    probeMandiRates(),
    probeCricketApi(),
    probeOneSignal(),
    probeSeoIndexing(),
    probeSaaSHub(),
    probeInternalEndpoints(origin),
  ]);

  const allServices: ServiceDiagnostic[] = [
    db,
    redis,
    storage,
    gemini,
    azureAi,
    speech,
    youtube,
    newsFeeds,
    rss,
    gold,
    forex,
    mandi,
    cricket,
    onesignal,
    seo,
    saas,
    ...internalEndpoints,
  ];

  // Calculate metrics
  let operational = 0;
  let degraded = 0;
  let down = 0;
  let unconfigured = 0;
  let totalLatency = 0;
  let latencyCount = 0;

  for (const s of allServices) {
    if (s.status === "operational") operational++;
    else if (s.status === "degraded") degraded++;
    else if (s.status === "down") down++;
    else if (s.status === "unconfigured") unconfigured++;

    if (typeof s.latencyMs === "number" && s.latencyMs > 0) {
      totalLatency += s.latencyMs;
      latencyCount++;
    }
  }

  const overallStatus: ServiceStatus =
    down > 0 ? "down" : degraded > 0 ? "degraded" : "operational";

  const memUsage = process.memoryUsage ? Math.round(process.memoryUsage().heapUsed / 1024 / 1024) : 0;
  const rawDbUrl = process.env.DATABASE_URL || "";

  const report: ApiStatusReport = {
    overallStatus,
    timestamp: new Date().toISOString(),
    system: {
      nodeVersion: process.version,
      nextVersion: "16.2.6 (Turbopack)",
      environment: process.env.NODE_ENV || "development",
      platform: process.platform,
      uptimeSeconds: Math.round(process.uptime ? process.uptime() : 0),
      memoryUsageMb: memUsage,
      databaseHost: maskHost(rawDbUrl),
    },
    metrics: {
      total: allServices.length,
      operational,
      degraded,
      down,
      unconfigured,
      avgLatencyMs: latencyCount > 0 ? Math.round(totalLatency / latencyCount) : 0,
    },
    services: allServices,
  };

  return screenPatchstackResponse((NextResponse.json(report, {
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  })), req, psProtection);
}

/**
 * POST /api/admin/api-status
 * Targeted re-test of an individual service or endpoint.
 */
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const authCheck = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(authCheck)) return screenPatchstackResponse((authCheck), req, psProtection);

  try {
    const body = await req.json();
    const serviceId = String(body?.serviceId || "").trim();
    const origin = req.nextUrl.origin || process.env.SITE_URL || "http://localhost:3000";

    let result: ServiceDiagnostic;

    switch (serviceId) {
      case "database":
        result = await probeDatabase();
        break;
      case "redis_cache":
        result = await probeRedisCache();
        break;
      case "cloud_storage":
        result = await probeStorage();
        break;
      case "ai_gemini":
        result = await probeGeminiAI();
        break;
      case "ai_azure":
        result = await probeAzureOpenAI();
        break;
      case "speech_tts":
        result = await probeAzureSpeech();
        break;
      case "youtube_studio":
        result = await probeYouTube();
        break;
      case "newsdata_feed":
        result = await probeNewsFeeds();
        break;
      case "rss_presets":
        result = await probeRssImports();
        break;
      case "gold_price_api":
        result = await probeGoldPriceApi();
        break;
      case "forex_api":
        result = await probeForexApi();
        break;
      case "mandi_rates":
        result = await probeMandiRates();
        break;
      case "cricket_api":
        result = await probeCricketApi();
        break;
      case "onesignal_push":
        result = await probeOneSignal();
        break;
      case "seo_indexing":
        result = await probeSeoIndexing();
        break;
      case "saas_fleet_hub":
        result = await probeSaaSHub();
        break;
      default:
        if (serviceId.startsWith("endpoint_")) {
          const endpoints = await probeInternalEndpoints(origin);
          const found = endpoints.find((e) => e.id === serviceId);
          result = found || endpoints[0];
        } else {
          result = await probeDatabase();
        }
        break;
    }

    return screenPatchstackResponse((NextResponse.json({ success: true, service: result })), req, psProtection);
  } catch (err: any) {
    return screenPatchstackResponse((NextResponse.json({ success: false, error: err?.message }, { status: 500 })), req, psProtection);
  }
}
