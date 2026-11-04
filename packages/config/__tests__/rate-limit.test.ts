import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import {
  checkDistributedRateLimit,
  extractClientIp,
  clearRateLimitMemoryStore,
} from "../src/rate-limit";

describe("Task 2: Distributed Rate Limiting & Multi-Instance Tests", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    clearRateLimitMemoryStore();
  });

  afterEach(() => {
    process.env = originalEnv;
    clearRateLimitMemoryStore();
  });

  it("should extract client IP correctly, prioritizing cf-connecting-ip and x-real-ip over x-forwarded-for", () => {
    const headers1 = new Headers({
      "cf-connecting-ip": "203.0.113.195",
      "x-real-ip": "198.51.100.42",
      "x-forwarded-for": "192.0.2.1, 198.51.100.42",
    });
    expect(extractClientIp(headers1)).toBe("203.0.113.195");

    const headers2 = new Headers({
      "x-real-ip": "198.51.100.42",
      "x-forwarded-for": "192.0.2.1",
    });
    expect(extractClientIp(headers2)).toBe("198.51.100.42");

    const headers3 = new Headers({
      "x-forwarded-for": "192.0.2.99, 10.0.0.1",
    });
    expect(extractClientIp(headers3)).toBe("192.0.2.99");
  });

  it("should enforce rate limits in memory when Upstash Redis is not configured (local dev mode)", async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;

    const opts = { max: 3, windowMs: 10_000, prefix: "test-auth" };
    const ip = "192.168.1.10";

    const r1 = await checkDistributedRateLimit(ip, opts);
    expect(r1.success).toBe(true);
    expect(r1.remaining).toBe(2);

    const r2 = await checkDistributedRateLimit(ip, opts);
    expect(r2.success).toBe(true);
    expect(r2.remaining).toBe(1);

    const r3 = await checkDistributedRateLimit(ip, opts);
    expect(r3.success).toBe(true);
    expect(r3.remaining).toBe(0);

    // 4th request must be blocked
    const r4 = await checkDistributedRateLimit(ip, opts);
    expect(r4.success).toBe(false);
    expect(r4.remaining).toBe(0);
    expect(r4.retryAfterSec).toBeGreaterThan(0);
  });

  it("should coordinate rate limits across multiple application instances using mock Upstash Redis pipeline", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://mock-redis.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "mock-token-xyz";

    // In-memory Redis simulation to test multi-instance coordination
    const redisStorage = new Map<string, { count: number; expiresAt: number }>();

    const mockUpstashFetch: typeof fetch = async (input, init) => {
      const body = JSON.parse((init?.body as string) || "[]");
      // body is [["INCR", key], ["EXPIRE", key, sec, "NX"], ["PTTL", key]]
      const key = body[0][1];
      const now = Date.now();
      const existing = redisStorage.get(key) || { count: 0, expiresAt: now + 60000 };
      existing.count += 1;
      redisStorage.set(key, existing);

      return new Response(
        JSON.stringify([
          { result: existing.count },
          { result: 1 },
          { result: Math.max(1000, existing.expiresAt - now) },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const opts = { max: 4, windowMs: 60_000, prefix: "reporter-login" };
    const ip = "49.204.10.5";

    // Simulate Instance A making 2 requests
    const a1 = await checkDistributedRateLimit(ip, opts, mockUpstashFetch);
    expect(a1.success).toBe(true);
    expect(a1.remaining).toBe(3);

    const a2 = await checkDistributedRateLimit(ip, opts, mockUpstashFetch);
    expect(a2.success).toBe(true);
    expect(a2.remaining).toBe(2);

    // Simulate Instance B making requests for the same IP (cross-instance state sharing)
    const b1 = await checkDistributedRateLimit(ip, opts, mockUpstashFetch);
    expect(b1.success).toBe(true);
    expect(b1.remaining).toBe(1);

    const b2 = await checkDistributedRateLimit(ip, opts, mockUpstashFetch);
    expect(b2.success).toBe(true);
    expect(b2.remaining).toBe(0);

    // 5th request across any instance must be rejected
    const a3 = await checkDistributedRateLimit(ip, opts, mockUpstashFetch);
    expect(a3.success).toBe(false);
    expect(a3.remaining).toBe(0);
    expect(a3.retryAfterSec).toBeGreaterThan(0);
  });

  it("should fail-open on public reads when Redis experiences network failure", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://failing-redis.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "mock-token";

    const failingFetch: typeof fetch = async () => {
      throw new Error("Redis cluster connection timeout");
    };

    const opts = { max: 10, windowMs: 60_000, prefix: "search", failMode: "fail-open" as const };
    const res = await checkDistributedRateLimit("1.2.3.4", opts, failingFetch);

    // Public search should not go down during Redis outage
    expect(res.success).toBe(true);
  });

  it("should fail-closed on sensitive auth endpoints when Redis experiences network failure", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://failing-redis.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "mock-token";

    const failingFetch: typeof fetch = async () => {
      throw new Error("Redis cluster connection timeout");
    };

    const opts = { max: 2, windowMs: 60_000, prefix: "admin-login", failMode: "fail-closed" as const };

    // Request 1 and 2 succeed in local fallback bucket
    const r1 = await checkDistributedRateLimit("5.6.7.8", opts, failingFetch);
    expect(r1.success).toBe(true);

    const r2 = await checkDistributedRateLimit("5.6.7.8", opts, failingFetch);
    expect(r2.success).toBe(true);

    // Request 3 is blocked by local fallback bucket (fail-closed security)
    const r3 = await checkDistributedRateLimit("5.6.7.8", opts, failingFetch);
    expect(r3.success).toBe(false);
  });
});

