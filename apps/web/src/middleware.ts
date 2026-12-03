import { NextResponse, type NextRequest } from "next/server";
import { getPatchstackProtection } from "./patchstack.next";
import { validateCsrf } from "@/lib/csrf";
import { getExternalOrigin } from "@/lib/request-origin";
import { resolveTenantSlug } from "@/lib/tenant-resolver";
import { SUPERADMIN_COOKIE_NAME, verifySuperAdminToken } from "@/lib/superadmin-auth";

// Admin-managed URL redirects (DB-backed). On each page request we look up the
// path in the redirect map and 308/307 to the target. The map is fetched from
// /api/redirects and cached in the edge isolate for 60s, so this adds at most
// ~one DB read per minute (not per request) and never blocks a page on error.

type RedirectMap = Record<string, { to: string; status: number }>;

const redirectCache = new Map<string, { map: RedirectMap; ts: number }>();
const tenantStatusCache = new Map<string, { status: string | null; effectiveStatus: string | null; exists: boolean; ts: number }>();
const domainCache = new Map<string, { slug: string | null; status: string | null; effectiveStatus: string | null; ts: number }>();

const SESSION_COOKIE_RE = /^(?:__Secure-)?(?:authjs|next-auth)\.session-token(?:\.\d+)?$/;

function hasAuthSessionCookie(req: NextRequest): boolean {
  if (
    req.cookies.has("authjs.session-token") ||
    req.cookies.has("__Secure-authjs.session-token") ||
    req.cookies.has("next-auth.session-token") ||
    req.cookies.has("__Secure-next-auth.session-token")
  ) {
    return true;
  }
  return Array.from(req.cookies.getAll()).some((c) => SESSION_COOKIE_RE.test(c.name));
}

const PLATFORM_HOSTS = new Set([
  "newslinks.in",
  "www.newslinks.in",
  "newslink.in",
  "www.newslink.in",
]);

function stripSpoofedTenantHeaders(headers: Headers): Headers {
  const sanitized = new Headers(headers);
  sanitized.delete("x-tenant-slug");
  sanitized.delete("x-tenant-custom-domain");
  sanitized.delete("x-is-platform-landing");
  return sanitized;
}

function getInternalBase(origin: string): string {
  if (process.env.INTERNAL_ORIGIN) return process.env.INTERNAL_ORIGIN;
  if (process.env.NODE_ENV === "production" && !process.env.VERCEL) {
    return `http://127.0.0.1:${process.env.PORT || "3000"}`;
  }
  return origin;
}

async function resolveCustomDomain(
  origin: string,
  host: string,
): Promise<{ slug: string | null; status: string | null; effectiveStatus: string | null }> {
  const cleanHost = host.toLowerCase().split(":")[0].replace(/^www\./, "");
  const cached = domainCache.get(cleanHost);
  if (cached && Date.now() - cached.ts < 60_000) {
    return { slug: cached.slug, status: cached.status, effectiveStatus: cached.effectiveStatus };
  }
  try {
    const base = getInternalBase(origin);
    const res = await fetch(`${base}/api/saas/domain-resolve?host=${encodeURIComponent(cleanHost)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    const data = res.ok
      ? ((await res.json()) as { slug?: string | null; status?: string | null; effectiveStatus?: string | null })
      : {};
    const entry = {
      slug: data.slug ?? null,
      status: data.status ?? null,
      effectiveStatus: data.effectiveStatus ?? data.status ?? null,
      ts: Date.now(),
    };
    domainCache.set(cleanHost, entry);
    return { slug: entry.slug, status: entry.status, effectiveStatus: entry.effectiveStatus };
  } catch {
    return {
      slug: cached?.slug ?? null,
      status: cached?.status ?? null,
      effectiveStatus: cached?.effectiveStatus ?? null,
    };
  }
}

async function getTenantStatus(
  origin: string,
  slug: string,
): Promise<{ status: string | null; effectiveStatus: string | null; exists: boolean }> {
  const cached = tenantStatusCache.get(slug);
  if (cached && Date.now() - cached.ts < 30_000) {
    return { status: cached.status, effectiveStatus: cached.effectiveStatus, exists: cached.exists };
  }
  try {
    const base = getInternalBase(origin);
    const res = await fetch(`${base}/api/saas/tenant-status?slug=${encodeURIComponent(slug)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    const data = res.ok
      ? ((await res.json()) as { status?: string | null; effectiveStatus?: string | null; exists?: boolean })
      : {};
    const status = data.status ?? null;
    const effectiveStatus = data.effectiveStatus ?? status;
    const exists = Boolean(data.exists ?? status !== null);
    tenantStatusCache.set(slug, { status, effectiveStatus, exists, ts: Date.now() });
    return { status, effectiveStatus, exists };
  } catch {
    return {
      status: cached?.status ?? null,
      effectiveStatus: cached?.effectiveStatus ?? null,
      exists: cached?.exists ?? true,
    };
  }
}

async function getRedirectMap(origin: string, tenantSlug?: string | null): Promise<RedirectMap> {
  const cacheKey = tenantSlug ? tenantSlug.toLowerCase() : "__platform__";
  const cached = redirectCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 60_000) return cached.map;
  try {
    const base = getInternalBase(origin);
    const qs = tenantSlug ? `?tenant=${encodeURIComponent(tenantSlug)}` : "";
    const res = await fetch(`${base}/api/redirects${qs}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    const map = res.ok ? ((await res.json()) as RedirectMap) : {};
    redirectCache.set(cacheKey, { map, ts: Date.now() });
    return map;
  } catch {
    return cached?.map ?? {};
  }
}

// Clean paths the epaper.* subdomain serves at its root, mapped to the real
// /epaper routes inside apps/web. Add new epaper sub-pages here when created.
//   "/"           -> /epaper            (viewer home)
//   "/search"     -> /epaper/search
//   "/corrections"-> /epaper/corrections
const EPAPER_CLEAN = new Set(["/", "/search", "/corrections"]);

export async function middleware(req: NextRequest) {
  // #region patchstack-next
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && (await psProtection.fetchGuard()(req));
  if (psBlocked) return psBlocked;
  // #endregion

  const url = req.nextUrl;
  const { pathname, origin } = url;
  const externalOrigin = getExternalOrigin(req);
  const host = (req.headers.get("host") || "").toLowerCase();
  const isEpaperHost = host.startsWith("epaper.");
  // Permanent (308) in prod for SEO; temporary (307) in dev so browsers don't
  // hard-cache the redirect while you're wiring the subdomain up locally.
  const perma = process.env.NODE_ENV === "production";

  // Strip client-supplied tenant headers immediately to prevent header spoofing.
  const sanitizedHeaders = stripSpoofedTenantHeaders(req.headers);

  const isSuperAdminPath = pathname === "/superadmin" || pathname.startsWith("/superadmin");
  const cleanHost = host.split(":")[0];
  const isPlatformHost =
    PLATFORM_HOSTS.has(cleanHost) || cleanHost === "localhost" || cleanHost === "127.0.0.1";

  // ---- 0. SAAS PLATFORM MODE ---------------------------------------------
  // Legacy standalone instances only enforce SAAS_LICENSE_KEY when explicitly opted in.
  // In multi-tenant NewsLinks mode, per-tenant status/expiry verification applies below.
  const singleTenantLicenseMode = process.env.SAAS_SINGLE_TENANT_LICENSE_MODE === "true";
  const hasLicenseKey = !singleTenantLicenseMode || Boolean(process.env.SAAS_LICENSE_KEY?.trim());
  const isUnlicensedPath = pathname === "/unlicensed";
  const isSyncWebhook = pathname === "/api/saas/sync";
  const isAuthOrSetupApi =
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/setup") ||
    pathname.startsWith("/api/saas");
  const isAdminOrSetupPath =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/setup") ||
    pathname.startsWith("/install") ||
    isSuperAdminPath;

  // ---- 0a. SUPERADMIN AUTH GATE -----------------------------------------
  if (isSuperAdminPath) {
    const requestHeaders = new Headers(sanitizedHeaders);
    requestHeaders.set("x-pathname", pathname);
    if (pathname === "/superadmin/login") {
      return NextResponse.next({ request: { headers: requestHeaders } });
    }
    const token = req.cookies.get(SUPERADMIN_COOKIE_NAME)?.value;
    const isValid = await verifySuperAdminToken(token);
    if (!isValid) {
      return NextResponse.redirect(new URL("/superadmin/login", externalOrigin));
    }
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  if (pathname.startsWith("/api/superadmin") && pathname !== "/api/superadmin/auth") {
    const csrfBlocked = validateCsrf(req);
    if (csrfBlocked) return csrfBlocked;
    const token = req.cookies.get(SUPERADMIN_COOKIE_NAME)?.value;
    const isValid = await verifySuperAdminToken(token);
    if (!isValid) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.next({ request: { headers: sanitizedHeaders } });
  }

  // Resolve tenant context cleanly for API routes while preventing fetch recursion on /api/saas/* & /api/redirects.
  if (pathname.startsWith("/api/")) {
    if (pathname.startsWith("/api/saas/") || pathname === "/api/redirects" || pathname === "/api/health") {
      const saasCsrfBlocked = validateCsrf(req);
      if (saasCsrfBlocked) return saasCsrfBlocked;
      return NextResponse.next({ request: { headers: sanitizedHeaders } });
    }
    const apiHeaders = new Headers(sanitizedHeaders);
    const resolvedApi = resolveTenantSlug(host, "/");
    let apiTenantSlug = resolvedApi.tenantSlug;
    let apiCustomDomain = resolvedApi.isCustomDomain;
    let apiTenantStatus: string | null = null;

    if (!apiTenantSlug && apiCustomDomain) {
      const dynamicDomain = await resolveCustomDomain(origin, host);
      if (dynamicDomain.slug) {
        apiTenantSlug = dynamicDomain.slug;
        apiTenantStatus = dynamicDomain.effectiveStatus ?? dynamicDomain.status;
      }
    }

    const csrfBlocked = validateCsrf(req, {
      additionalTrustedHosts: apiCustomDomain && apiTenantSlug ? [host] : undefined,
    });
    if (csrfBlocked) return csrfBlocked;

    if (!apiTenantSlug && !apiCustomDomain) {
      const referer = req.headers.get("referer");
      if (referer) {
        try {
          const refUrl = new URL(referer);
          if (refUrl.host.toLowerCase() === host) {
            const refResolved = resolveTenantSlug(host, refUrl.pathname);
            if (refResolved.tenantSlug) {
              const meta = await getTenantStatus(origin, refResolved.tenantSlug);
              if (meta.exists) {
                apiTenantSlug = refResolved.tenantSlug;
                apiTenantStatus = meta.effectiveStatus ?? meta.status;
              }
            }
          }
        } catch {
          // Ignore malformed referer
        }
      }
    } else if (apiTenantSlug && !apiTenantStatus) {
      const meta = await getTenantStatus(origin, apiTenantSlug);
      if (meta.exists) {
        apiTenantStatus = meta.effectiveStatus ?? meta.status;
      }
    }

    if (apiTenantStatus === "SUSPENDED" && !pathname.startsWith("/api/admin/subscription")) {
      return NextResponse.json(
        { success: false, error: "This publication portal is currently suspended." },
        { status: 403 },
      );
    }

    if (apiTenantSlug) {
      apiHeaders.set("x-tenant-slug", apiTenantSlug);
    }
    if (apiCustomDomain) {
      apiHeaders.set("x-tenant-custom-domain", host);
    }
    return NextResponse.next({ request: { headers: apiHeaders } });
  }

  // On the main SaaS platform domain (newslinks.in), allow the landing page without license lock
  if (PLATFORM_HOSTS.has(cleanHost) && pathname === "/") {
    const requestHeaders = new Headers(sanitizedHeaders);
    requestHeaders.set("x-is-platform-landing", "true");
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // ---- DYNAMIC MULTI-TENANT RESOLUTION ------------------------------------
  const resolved = resolveTenantSlug(host, pathname);
  let tenantSlug = resolved.tenantSlug;
  const isCustomDomain = resolved.isCustomDomain;

  if (!tenantSlug && isCustomDomain) {
    const dynamicDomain = await resolveCustomDomain(origin, host);
    if (dynamicDomain.slug) {
      tenantSlug = dynamicDomain.slug;
      const eff = dynamicDomain.effectiveStatus ?? dynamicDomain.status;
      if (eff === "SUSPENDED" && pathname !== "/suspended") {
        return NextResponse.rewrite(new URL("/suspended", origin));
      }
    }
  }

  if (tenantSlug) {
    const isPathBasedTenant =
      !isCustomDomain && (pathname === `/${tenantSlug}` || pathname.startsWith(`/${tenantSlug}/`));

    // Enforce tenant existence & suspension across both public portal and tenant admin
    if (pathname !== "/suspended" && !pathname.startsWith("/api/saas/")) {
      const tenantMeta = await getTenantStatus(origin, tenantSlug);
      if (isPathBasedTenant && !tenantMeta.exists) {
        tenantSlug = null;
      } else if ((tenantMeta.effectiveStatus ?? tenantMeta.status) === "SUSPENDED") {
        return NextResponse.rewrite(new URL("/suspended", origin));
      }
    }
  }

  const requestHeaders = new Headers(sanitizedHeaders);
  let effectivePath = pathname;
  let tenantPrefix = "";
  let isPathRewrite = false;

  if (tenantSlug) {
    requestHeaders.set("x-tenant-slug", tenantSlug);
    if (isCustomDomain) {
      requestHeaders.set("x-tenant-custom-domain", host);
    } else if (pathname === `/${tenantSlug}` || pathname.startsWith(`/${tenantSlug}/`)) {
      effectivePath = pathname.slice(`/${tenantSlug}`.length) || "/";
      tenantPrefix = `/${tenantSlug}`;
      isPathRewrite = true;
    }
  }
  requestHeaders.set("x-pathname", effectivePath);

  if (!hasLicenseKey) {
    if (!isUnlicensedPath && !isSyncWebhook && !isAuthOrSetupApi && !isAdminOrSetupPath) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json(
          {
            success: false,
            error: "UNLICENSED: SAAS_LICENSE_KEY is not configured in environment variables.",
            code: "ERR_MISSING_LICENSE_KEY",
            hubUrl: process.env.SAAS_HUB_URL || "https://app.smsinfotek.in",
          },
          { status: 403 }
        );
      }
      return NextResponse.redirect(new URL("/unlicensed", externalOrigin));
    }
  }

  // ---- legacy /content/* redirects to /admin/content/* -----------------
  if (effectivePath === "/content" || effectivePath.startsWith("/content/")) {
    const target = tenantPrefix + effectivePath.replace(/^\/content/, "/admin/content");
    return NextResponse.redirect(new URL(target + url.search, externalOrigin), 307);
  }

  // ---- legacy /page-builder/* redirects to /admin/page-builder/* -------
  if (
    (effectivePath === "/page-builder" || effectivePath.startsWith("/page-builder/")) &&
    !effectivePath.startsWith("/page-builder/preview")
  ) {
    const target = tenantPrefix + effectivePath.replace(/^\/page-builder/, "/admin/page-builder");
    return NextResponse.redirect(new URL(target + url.search, externalOrigin), 307);
  }

  // ---- admin route perimeter security ------------------------------------
  if (
    effectivePath === "/admin/login" ||
    effectivePath === "/admin/logout" ||
    effectivePath === "/admin/setup" ||
    effectivePath === "/setup" ||
    effectivePath === "/install" ||
    effectivePath === "/admin/suspended" ||
    effectivePath === "/suspended"
  ) {
    return isPathRewrite
      ? NextResponse.rewrite(new URL(effectivePath + url.search, origin), { request: { headers: requestHeaders } })
      : NextResponse.next({ request: { headers: requestHeaders } });
  }

  if (effectivePath === "/admin" || effectivePath.startsWith("/admin/")) {
    if (!hasAuthSessionCookie(req)) {
      const loginPath = tenantPrefix ? `${tenantPrefix}/admin/login` : "/admin/login";
      return NextResponse.redirect(new URL(loginPath, externalOrigin));
    }

    return isPathRewrite
      ? NextResponse.rewrite(new URL(effectivePath + url.search, origin), { request: { headers: requestHeaders } })
      : NextResponse.next({ request: { headers: requestHeaders } });
  }

  // ---- www -> apex: one canonical host -------------------------------------
  if (host.startsWith("www.")) {
    const proto = req.headers.get("x-forwarded-proto") || url.protocol.replace(":", "");
    return NextResponse.redirect(
      `${proto}://${host.slice(4)}${pathname}${url.search}`,
      perma ? 308 : 307,
    );
  }

  // ---- epaper.* subdomain: serve the /epaper subtree at the root ----------
  if (isEpaperHost) {
    if (pathname === "/epaper" || pathname.startsWith("/epaper/")) {
      const to = url.clone();
      to.pathname = pathname.slice("/epaper".length) || "/";
      return NextResponse.redirect(to, perma ? 308 : 307);
    }
    if (EPAPER_CLEAN.has(pathname)) {
      const to = url.clone();
      to.pathname = pathname === "/" ? "/epaper" : `/epaper${pathname}`;
      return NextResponse.rewrite(to, { request: { headers: requestHeaders } });
    }
    const mainHost = host.replace(/^epaper\./, "");
    const proto = req.headers.get("x-forwarded-proto") || url.protocol.replace(":", "");
    return NextResponse.redirect(`${proto}://${mainHost}${pathname}${url.search}`, perma ? 308 : 307);
  }

  // ---- main domain: send /epaper(/...) to the subdomain (canonical) -------
  if (!isPathRewrite && (pathname === "/epaper" || pathname.startsWith("/epaper/"))) {
    const base = process.env.NEXT_PUBLIC_EPAPER_URL;
    if (base) {
      const target = new URL(pathname.slice("/epaper".length) || "/", base);
      target.search = url.search;
      return NextResponse.redirect(target, perma ? 308 : 307);
    }
  }

  // ---- legacy URL formats --------------------------------------------------
  if (effectivePath.startsWith("/article/")) {
    const slug = effectivePath.slice("/article/".length);
    if (slug) {
      const target = `${tenantPrefix}/telugu-news/${slug}`;
      return NextResponse.redirect(new URL(target, externalOrigin), perma ? 308 : 307);
    }
  }
  let lookupPath = effectivePath;
  const acMatch = effectivePath.match(/^\/constituency\/([a-z0-9-]+?)-\d{1,3}$/);
  if (acMatch) lookupPath = `/constituency/${acMatch[1]}`;

  // ---- existing DB-backed redirect map (tenant-scoped) --------------------
  const map = await getRedirectMap(origin, tenantSlug);
  const hit = map[lookupPath];
  if (hit && hit.to && hit.to !== effectivePath) {
    const redirectTarget =
      hit.to.startsWith("/") && tenantPrefix && !hit.to.startsWith(`${tenantPrefix}/`)
        ? `${tenantPrefix}${hit.to}`
        : hit.to;
    return NextResponse.redirect(new URL(redirectTarget, externalOrigin), hit.status === 307 ? 307 : 308);
  }

  return isPathRewrite
    ? NextResponse.rewrite(new URL(effectivePath + url.search, origin), { request: { headers: requestHeaders } })
    : NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  // Matches page routes, XML/TXT feeds, manifest.json, and API routes; skips static assets.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff|woff2)$).*)",
  ],
};
