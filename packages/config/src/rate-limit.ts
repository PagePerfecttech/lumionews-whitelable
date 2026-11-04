export type FailMode = "fail-closed" | "fail-open";

export interface RateLimitOptions {
  /** Maximum requests allowed in the window */
  max: number;
  /** Window length in milliseconds */
  windowMs: number;
  /** Prefix/namespace to isolate buckets */
  prefix: string;
  /** Failure behavior if distributed Redis fails: fail-closed for auth/writes, fail-open for public reads */
  failMode?: FailMode;
}

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  resetAt: number; // Unix timestamp in ms
  retryAfterSec: number;
}

interface MemoryBucket {
  count: number;
  resetAt: number;
}

// In-memory fallback bucket store for local development or when Redis is not configured
const memoryStore = new Map<string, MemoryBucket>();

// Periodic cleanup of expired memory entries
let sweepTimer: any = null;
function ensureSweep() {
  if (sweepTimer) return;
  sweepTimer = setInterval(() => {
    const now = Date.now();
    memoryStore.forEach((b, key) => {
      if (b.resetAt < now) memoryStore.delete(key);
    });
  }, 60_000);
  if (typeof sweepTimer === "object" && sweepTimer && "unref" in sweepTimer) {
    sweepTimer.unref();
  }
}

/**
 * Normalizes client IP from request headers, prioritizing Cloudflare & reverse-proxy headers
 */
export function extractClientIp(headers: Headers | Record<string, string | null | undefined>): string {
  const getHeader = (name: string): string | null => {
    if (typeof (headers as Headers).get === "function") {
      return (headers as Headers).get(name);
    }
    const val = (headers as Record<string, any>)[name] || (headers as Record<string, any>)[name.toLowerCase()];
    return typeof val === "string" ? val : null;
  };

  const cfIp = getHeader("cf-connecting-ip");
  if (cfIp) return cfIp.trim();

  const realIp = getHeader("x-real-ip");
  if (realIp) return realIp.trim();

  const xff = getHeader("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) {
      return parts[0];
    }
  }

  return "127.0.0.1";
}

/**
 * Checks rate limit against Upstash Redis via REST API if configured,
 * or gracefully falls back to local memory store.
 */
export async function checkDistributedRateLimit(
  identifier: string,
  opts: RateLimitOptions,
  customFetch?: typeof fetch
): Promise<RateLimitResult> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  const failMode = opts.failMode || "fail-closed";
  const now = Date.now();
  const windowSec = Math.max(1, Math.ceil(opts.windowMs / 1000));
  const key = `rl:${opts.prefix}:${identifier}`;

  // If Upstash Redis credentials are present, use distributed HTTP REST pipeline
  if (redisUrl && redisToken) {
    const doFetch = customFetch || fetch;
    try {
      const endpoint = `${redisUrl.replace(/\/+$/, "")}/pipeline`;
      const res = await doFetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${redisToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", key],
          ["EXPIRE", key, windowSec, "NX"],
          ["PTTL", key],
        ]),
        signal: AbortSignal.timeout(2500),
      });

      if (res.ok) {
        const data = await res.json();
        // data shape: [{ result: 1 }, { result: 1 }, { result: 59990 }]
        const currentCount = Number(data[0]?.result || 1);
        let pttlMs = Number(data[2]?.result || opts.windowMs);
        if (pttlMs <= 0) pttlMs = opts.windowMs;

        const remaining = Math.max(0, opts.max - currentCount);
        const resetAt = now + pttlMs;
        const retryAfterSec = Math.max(1, Math.ceil(pttlMs / 1000));

        return {
          success: currentCount <= opts.max,
          limit: opts.max,
          remaining,
          resetAt,
          retryAfterSec,
        };
      }
    } catch (err) {
      console.warn(`[RateLimit] Redis pipeline error for ${key}:`, err);
      // Depending on endpoint sensitivity:
      if (failMode === "fail-open") {
        return {
          success: true,
          limit: opts.max,
          remaining: 1,
          resetAt: now + opts.windowMs,
          retryAfterSec: 0,
        };
      }
      // If fail-closed, fall back to in-memory limiter below so attacks are still contained
    }
  }

  // Local in-memory bucket limiter (for local dev, tests, or redis outage fallback)
  ensureSweep();
  const existing = memoryStore.get(key);

  if (!existing || existing.resetAt < now) {
    memoryStore.set(key, { count: 1, resetAt: now + opts.windowMs });
    return {
      success: true,
      limit: opts.max,
      remaining: opts.max - 1,
      resetAt: now + opts.windowMs,
      retryAfterSec: 0,
    };
  }

  existing.count += 1;
  const remaining = Math.max(0, opts.max - existing.count);
  const pttlMs = Math.max(0, existing.resetAt - now);
  const retryAfterSec = Math.max(1, Math.ceil(pttlMs / 1000));

  return {
    success: existing.count <= opts.max,
    limit: opts.max,
    remaining,
    resetAt: existing.resetAt,
    retryAfterSec,
  };
}

/**
 * Resets a rate limit bucket (used for test teardown)
 */
export function clearRateLimitMemoryStore() {
  memoryStore.clear();
}
