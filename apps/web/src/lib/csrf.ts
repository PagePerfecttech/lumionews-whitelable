// CSRF protection via explicit trusted Origin / Referer validation.
//
// Security principles:
// 1. Browsers automatically attach Origin on cross-origin POST/PUT/PATCH/DELETE.
// 2. We validate that BOTH the Origin/Referer AND the target Host match an explicit
//    set of configured trusted origins (prevents arbitrary Host header injection).
// 3. Mutating requests with session cookies MUST prove origin authenticity.
// 4. Pure Bearer-token requests (e.g. mobile app) carrying NO cookies bypass CSRF
//    because they do not carry ambient credentials; they are authenticated
//    independently at the route handler level via cryptographic token checks.

import { NextRequest, NextResponse } from "next/server";
import { getTenantConfig } from "@rayalaseema/config";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const EXEMPT_PATH_PREFIXES = [
  "/api/auth/", // NextAuth handles its own CSRF token internally
  "/api/reporter-app/",
  "/api/setup",
  "/api/webhooks/", // Payment/provider webhooks verified via HMAC signatures
  "/api/cron/", // Scheduled jobs authenticated via CRON_SECRET Bearer token
  "/api/saas/sync", // Hub sync webhook verified via HMAC signature
];

const PLATFORM_TRUSTED_HOSTS = [
  "newslinks.in",
  "www.newslinks.in",
  "newslink.in",
  "www.newslink.in",
  "rayalaseemanews.com",
  "www.rayalaseemanews.com",
  "admin.rayalaseemanews.com",
  "epaper.rayalaseemanews.com",
];

export interface CsrfOptions {
  /** Explicit override for the expected host (e.g., in unit tests). */
  expectedHost?: string;
  /** Additional trusted hosts to accept. */
  additionalTrustedHosts?: string[];
}

/**
 * Derives the whitelist of trusted hostnames from configuration and environment.
 */
function getTrustedHosts(opts: CsrfOptions = {}): Set<string> {
  const hosts = new Set<string>();

  for (const h of PLATFORM_TRUSTED_HOSTS) {
    hosts.add(h);
  }

  // Environmental URLs
  const envUrls = [
    process.env.ADMIN_URL,
    process.env.SITE_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.NEXTAUTH_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
  ];

  for (const u of envUrls) {
    if (u) {
      try {
        hosts.add(new URL(u).host.toLowerCase());
      } catch {
        hosts.add(u.replace(/^https?:\/\//, "").split("/")[0].toLowerCase());
      }
    }
  }

  // Tenant configured host & domain
  try {
    const tenant = getTenantConfig();
    if (tenant.domain) hosts.add(tenant.domain.toLowerCase().trim());
    if (tenant.siteUrl) {
      try {
        hosts.add(new URL(tenant.siteUrl).host.toLowerCase());
      } catch {
        hosts.add(tenant.siteUrl.replace(/^https?:\/\//, "").split("/")[0].toLowerCase());
      }
    }
  } catch {}

  // Comma-separated list of allowed origins / hosts
  if (process.env.TRUSTED_ORIGINS) {
    for (const origin of process.env.TRUSTED_ORIGINS.split(",")) {
      try {
        hosts.add(new URL(origin.trim()).host.toLowerCase());
      } catch {
        hosts.add(origin.trim().toLowerCase());
      }
    }
  }

  if (opts.expectedHost) {
    hosts.add(opts.expectedHost.toLowerCase().trim());
  }

  if (opts.additionalTrustedHosts) {
    for (const h of opts.additionalTrustedHosts) {
      hosts.add(h.toLowerCase().trim());
    }
  }

  return hosts;
}

/**
 * Checks whether a hostname belongs to the trusted whitelist or is a safe local dev host.
 */
function isTrustedHost(host: string, trustedHosts: Set<string>): boolean {
  const normalized = host.toLowerCase().trim();
  if (trustedHosts.has(normalized)) return true;

  // Strip port for domain matching
  const domainOnly = normalized.split(":")[0];
  if (trustedHosts.has(domainOnly)) return true;

  // Local development / testing hosts
  if (domainOnly === "localhost" || domainOnly === "127.0.0.1") {
    return true;
  }

  return false;
}

/**
 * Validate the Origin (or Referer as fallback) header on a mutating request.
 * Returns null when the request is safe to proceed, or a 403 NextResponse when blocked.
 */
export function validateCsrf(req: NextRequest, opts: CsrfOptions = {}): NextResponse | null {
  // Read-only methods always pass per HTTP idempotency semantics.
  if (!MUTATING_METHODS.has(req.method)) return null;

  const { pathname } = new URL(req.url);
  if (EXEMPT_PATH_PREFIXES.some((p) => pathname.startsWith(p))) return null;

  // Skip when there is no cookie auth - bearer-token requests bypass
  // automatically because they do not carry the ambient session cookie that makes
  // CSRF possible. The bearer token itself is authenticated downstream.
  const cookieHeader = req.headers.get("cookie") || "";
  const hasSession =
    cookieHeader.includes("authjs.session-token") ||
    cookieHeader.includes("__Secure-authjs.session-token") ||
    cookieHeader.includes("next-auth.session-token") ||
    cookieHeader.includes("__Secure-next-auth.session-token") ||
    cookieHeader.includes("superadmin-token");
  if (!hasSession) return null;

  const trustedHosts = getTrustedHosts(opts);
  const rawHost = req.headers.get("host") || "";
  const hostToVerify = opts.expectedHost || rawHost;

  if (!hostToVerify) {
    return forbid("Missing Host header");
  }

  // Security: do NOT blindly trust arbitrary Host headers from incoming requests
  if (!isTrustedHost(hostToVerify, trustedHosts)) {
    return forbid(`Untrusted Host header: ${hostToVerify}`);
  }

  const originHeader = req.headers.get("origin");
  if (originHeader) {
    let originHost: string;
    try {
      originHost = new URL(originHeader).host;
    } catch {
      return forbid("Malformed Origin header");
    }

    if (!isTrustedHost(originHost, trustedHosts)) {
      return forbid(`Untrusted Origin: ${originHost}`);
    }

    if (originHost !== hostToVerify) {
      return forbid(`Origin ${originHost} does not match host ${hostToVerify}`);
    }

    return null;
  }

  // Fallback to Referer
  const refererHeader = req.headers.get("referer");
  if (refererHeader) {
    let refererHost: string;
    try {
      refererHost = new URL(refererHeader).host;
    } catch {
      return forbid("Malformed Referer header");
    }

    if (!isTrustedHost(refererHost, trustedHosts)) {
      return forbid(`Untrusted Referer: ${refererHost}`);
    }

    if (refererHost !== hostToVerify) {
      return forbid(`Referer ${refererHost} does not match host ${hostToVerify}`);
    }

    return null;
  }

  // Cookie present without Origin or Referer is rejected
  return forbid("Missing Origin and Referer headers on cookie-authenticated request");
}

function forbid(reason: string): NextResponse {
  const body =
    process.env.NODE_ENV === "production"
      ? { error: "Forbidden" }
      : { error: "Forbidden", reason };
  return NextResponse.json(body, { status: 403 });
}
