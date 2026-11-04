import { NextRequest, NextResponse } from "next/server";
import {
  checkDistributedRateLimit,
  extractClientIp,
  RateLimitOptions,
} from "@rayalaseema/config";

export type { RateLimitOptions };

/**
 * Checks distributed Upstash Redis rate limiter (or in-memory fallback)
 * and returns a 429 NextResponse if blocked, or null if allowed.
 */
export async function checkRateLimit(
  req: NextRequest,
  opts: RateLimitOptions
): Promise<NextResponse | null> {
  const ip = extractClientIp(req.headers);
  const result = await checkDistributedRateLimit(ip, opts);

  if (!result.success) {
    return NextResponse.json(
      { error: "Too many requests. Please wait and try again." },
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
