import { NextRequest, NextResponse } from "next/server";
import {
  checkDistributedRateLimit,
  extractClientIp,
  RateLimitOptions,
} from "@rayalaseema/config";

export interface WebRateLimitOptions {
  maxRequests?: number;
  windowMs?: number;
  prefix?: string;
  failMode?: "fail-closed" | "fail-open";
}

/**
 * Distributed rate limiter for public web & mobile reader API endpoints.
 * Returns null if allowed, or a 429 NextResponse if rate limited.
 */
export async function rateLimit(
  req: NextRequest,
  {
    maxRequests = 10,
    windowMs = 60_000,
    prefix = "rl",
    failMode = "fail-open",
  }: WebRateLimitOptions = {}
): Promise<NextResponse | null> {
  const ip = extractClientIp(req.headers);
  const result = await checkDistributedRateLimit(ip, {
    max: maxRequests,
    windowMs,
    prefix,
    failMode,
  });

  if (!result.success) {
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      {
        status: 429,
        headers: {
          "Retry-After": String(result.retryAfterSec),
          "X-RateLimit-Limit": String(result.limit),
          "X-RateLimit-Remaining": String(result.remaining),
          "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
        },
      }
    );
  }

  return null;
}
