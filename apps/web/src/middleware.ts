import { NextResponse, type NextRequest } from "next/server";
import { resolveTenantSlug } from "@/lib/tenant-resolver";
import { SUPERADMIN_COOKIE_NAME, verifySuperAdminToken } from "@/lib/superadmin-auth";

// Admin-managed URL redirects (DB-backed). On each page request we look up the
// path in the redirect map and 308/307 to the target. The map is fetched from
// /api/redirects and cached in the edge isolate for 60s, so this adds at most
// ~one DB read per minute (not per request) and never blocks a page on error.

type RedirectMap = Record<string, { to: string; status: number }>;

let cache: { map: RedirectMap; ts: number } | null = null;
const tenantStatusCache = new Map<string, { status: string | null; ts: number }>();
const domainCache = new Map<string, { slug: string | null; status: string | null; ts: number }>();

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
): Promise<{ slug: string | null; status: string | null }> {
  const cleanHost = host.toLowerCase().split(":")[0].replace(/^www\./, "");
  const cached = domainCache.get(cleanHost);
  if (cached && Date.now() - cached.ts < 60_000) {
    return { slug: cached.slug, status: cached.status };
  }
  try {
    const base = getInternalBase(origin);
    const res = await fetch(`${base}/api/saas/domain-resolve?host=${encodeURIComponent(cleanHost)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    const data = res.ok ? ((await res.json()) as { slug?: string | null; status?: string | null }) : {};
    const entry = { slug: data.slug ?? null, status: data.status ?? null, ts: Date.now() };
    domainCache.set(cleanHost, entry);
    return { slug: entry.slug, status: entry.status };
  } catch {
    return { slug: cached?.slug ?? null, status: cached?.status ?? null };
  }
}

async function getTenantStatus(origin: string, slug: string): Promise<string | null> {
  const cached = tenantStatusCache.get(slug);
  if (cached && Date.now() - cached.ts < 30_000) return cached.status;
  try {
    const base = getInternalBase(origin);
    const res = await fetch(`${base}/api/saas/tenant-status?slug=${encodeURIComponent(slug)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    const data = res.ok ? ((await res.json()) as { status?: string | null }) : {};
    const status = data.status ?? null;
    tenantStatusCache.set(slug, { status, ts: Date.now() });
    return status;
  } catch {
    return cached?.status ?? null;
  }
}

async function getRedirectMap(origin: string): Promise<RedirectMap> {
  if (cache && Date.now() - cache.ts < 60_000) return cache.map;
  try {
    const base = getInternalBase(origin);
    const res = await fetch(`${base}/api/redirects`, {
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    const map = res.ok ? ((await res.json()) as RedirectMap) : {};
    cache = { map, ts: Date.now() };
    return map;
  } catch {
    return cache?.map ?? {};
  }
}

// Clean paths the epaper.* subdomain serves at its root, mapped to the real
// /epaper routes inside apps/web. Add new epaper sub-pages here when created.
//   "/"           -> /epaper            (viewer home)
//   "/search"     -> /epaper/search
//   "/corrections"-> /epaper/corrections
const EPAPER_CLEAN = new Set(["/", "/search", "/corrections"]);

export async function middleware(req: NextRequest) {
  const url = req.nextUrl;
  const { pathname, origin } = url;
  const host = (req.headers.get("host") || "").toLowerCase();
  const isEpaperHost = host.startsWith("epaper.");
  // Permanent (308) in prod for SEO; temporary (307) in dev so browsers don't
  // hard-cache the redirect while you're wiring the subdomain up locally.
  const perma = process.env.NODE_ENV === "production";

  const isSuperAdminPath = pathname === "/superadmin" || pathname.startsWith("/superadmin");
  const isPlatformHost =
    host === "newslinks.in" ||
    host === "www.newslinks.in" ||
    host === "newslink.in" ||
    host === "www.newslink.in";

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
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-pathname", pathname);
    if (pathname === "/superadmin/login") {
      return NextResponse.next({ request: { headers: requestHeaders } });
    }
    const token = req.cookies.get(SUPERADMIN_COOKIE_NAME)?.value;
    const isValid = await verifySuperAdminToken(token);
    if (!isValid) {
      return NextResponse.redirect(new URL("/superadmin/login", origin));
    }
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  if (pathname.startsWith("/api/superadmin") && pathname !== "/api/superadmin/auth") {
    const token = req.cookies.get(SUPERADMIN_COOKIE_NAME)?.value;
    const isValid = await verifySuperAdminToken(token);
    if (!isValid) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.next();
  }

  // Never run page redirects or tenant rewrites on internal/public API routes
  // (prevents middleware fetch recursion on /api/redirects and /api/saas/*).
  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  // On the main SaaS platform domain (newslinks.in), allow the landing page without license lock
  if (isPlatformHost && pathname === "/") {
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-is-platform-landing", "true");
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // ---- DYNAMIC MULTI-TENANT REWRITE (Option 2: Single Port 3000) ----------
  const resolved = resolveTenantSlug(host, pathname);
  let tenantSlug = resolved.tenantSlug;
  const isCustomDomain = resolved.isCustomDomain;

  if (!tenantSlug && isCustomDomain) {
    const dynamicDomain = await resolveCustomDomain(origin, host);
    if (dynamicDomain.slug) {
      tenantSlug = dynamicDomain.slug;
      if (dynamicDomain.status === "SUSPENDED" && pathname !== "/suspended") {
        return NextResponse.rewrite(new URL("/suspended", origin));
      }
    }
  }

  if (tenantSlug) {
    // Enforce tenant suspension across both public portal and tenant admin
    if (pathname !== "/suspended" && !pathname.startsWith("/api/saas/")) {
      const tenantStatus = await getTenantStatus(origin, tenantSlug);
      if (tenantStatus === "SUSPENDED") {
        return NextResponse.rewrite(new URL("/suspended", origin));
      }
    }

    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-tenant-slug", tenantSlug);
    if (isCustomDomain) {
      requestHeaders.set("x-tenant-custom-domain", host);
      return NextResponse.next({ request: { headers: requestHeaders } });
    }

    // Path-based tenant on newslinks.in (e.g. /acps, /arjunnews)
    if (pathname === `/${tenantSlug}` || pathname.startsWith(`/${tenantSlug}/`)) {
      const internalPath = pathname.slice(`/${tenantSlug}`.length) || "/";
      if (
        (internalPath === "/admin" || internalPath.startsWith("/admin/")) &&
        internalPath !== "/admin/login" &&
        internalPath !== "/admin/logout" &&
        internalPath !== "/admin/setup" &&
        internalPath !== "/admin/suspended"
      ) {
        const hasSession =
          req.cookies.has("authjs.session-token") ||
          req.cookies.has("__Secure-authjs.session-token") ||
          req.cookies.has("next-auth.session-token") ||
          req.cookies.has("__Secure-next-auth.session-token") ||
          Array.from(req.cookies.getAll()).some((c) => c.name.includes("session-token"));
        if (!hasSession) {
          return NextResponse.redirect(new URL(`/${tenantSlug}/admin/login`, origin));
        }
      }
      requestHeaders.set("x-pathname", internalPath);
      const rewriteUrl = new URL(internalPath + url.search, origin);
      return NextResponse.rewrite(rewriteUrl, { request: { headers: requestHeaders } });
    }
  }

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
      return NextResponse.redirect(new URL("/unlicensed", origin));
    }
  }

  // ---- legacy /content/* redirects to /admin/content/* -----------------
  if (pathname === "/content" || pathname.startsWith("/content/")) {
    const target = pathname.replace(/^\/content/, "/admin/content");
    return NextResponse.redirect(new URL(target + url.search, origin), 307);
  }

  // ---- legacy /page-builder/* redirects to /admin/page-builder/* -------
  if ((pathname === "/page-builder" || pathname.startsWith("/page-builder/")) && !pathname.startsWith("/page-builder/preview")) {
    const target = pathname.replace(/^\/page-builder/, "/admin/page-builder");
    return NextResponse.redirect(new URL(target + url.search, origin), 307);
  }

  // ---- admin route perimeter security ------------------------------------
  if (
    pathname === "/admin/login" ||
    pathname === "/admin/logout" ||
    pathname === "/admin/setup" ||
    pathname === "/setup" ||
    pathname === "/install" ||
    pathname === "/admin/suspended" ||
    pathname === "/suspended"
  ) {
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-pathname", pathname);
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const hasSession =
      req.cookies.has("authjs.session-token") ||
      req.cookies.has("__Secure-authjs.session-token") ||
      req.cookies.has("next-auth.session-token") ||
      req.cookies.has("__Secure-next-auth.session-token") ||
      Array.from(req.cookies.getAll()).some((c) => c.name.includes("session-token"));

    if (!hasSession) {
      const loginUrl = new URL("/admin/login", origin);
      return NextResponse.redirect(loginUrl);
    }

    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-pathname", pathname);
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // ---- www -> apex: one canonical host -------------------------------------
  // GSC showed www.rayalaseemanews.com indexed alongside the apex (nginx serves
  // both without redirecting), splitting ranking signals across two hosts.
  if (host.startsWith("www.")) {
    const proto = req.headers.get("x-forwarded-proto") || url.protocol.replace(":", "");
    return NextResponse.redirect(
      `${proto}://${host.slice(4)}${pathname}${url.search}`,
      perma ? 308 : 307,
    );
  }

  // ---- epaper.* subdomain: serve the /epaper subtree at the root ----------
  if (isEpaperHost) {
    // Links that still point at /epaper(/...) -> normalise to the clean root.
    if (pathname === "/epaper" || pathname.startsWith("/epaper/")) {
      const to = url.clone();
      to.pathname = pathname.slice("/epaper".length) || "/";
      return NextResponse.redirect(to, perma ? 308 : 307);
    }
    // Known epaper path -> rewrite to the real route; the URL bar stays clean.
    if (EPAPER_CLEAN.has(pathname)) {
      const to = url.clone();
      to.pathname = pathname === "/" ? "/epaper" : `/epaper${pathname}`;
      return NextResponse.rewrite(to);
    }
    // Anything else (site nav, articles, …) belongs to the main domain -> bounce.
    const mainHost = host.replace(/^epaper\./, "");
    const proto = req.headers.get("x-forwarded-proto") || url.protocol.replace(":", "");
    return NextResponse.redirect(`${proto}://${mainHost}${pathname}${url.search}`, perma ? 308 : 307);
  }

  // ---- main domain: send /epaper(/...) to the subdomain (canonical) -------
  if (pathname === "/epaper" || pathname.startsWith("/epaper/")) {
    const base = process.env.NEXT_PUBLIC_EPAPER_URL;
    if (base) {
      const target = new URL(pathname.slice("/epaper".length) || "/", base);
      target.search = url.search;
      return NextResponse.redirect(target, perma ? 308 : 307);
    }
    // base unset (no subdomain configured) -> fall through, /epaper serves locally.
  }

  // ---- legacy URL formats (2026-08-29 crawl-stats audit) -------------------
  // Oldest article format /article/<slug> had NO redirect and 404ed - and
  // several such URLs are still indexed on the old domain (equity leak).
  // /telugu-news/<slug> resolves any live slug to its canonical URL.
  if (pathname.startsWith("/article/")) {
    const slug = pathname.slice("/article/".length);
    if (slug) {
      return NextResponse.redirect(new URL(`/telugu-news/${slug}`, origin), perma ? 308 : 307);
    }
  }
  // Pre-rename constituency slugs carried an AC-number suffix
  // (/constituency/nandyal-139). Strip it so the DB redirect map's clean
  // entry (/constituency/nandyal -> /nandyal/nandyal) can match below.
  let lookupPath = pathname;
  const acMatch = pathname.match(/^\/constituency\/([a-z0-9-]+?)-\d{1,3}$/);
  if (acMatch) lookupPath = `/constituency/${acMatch[1]}`;

  // ---- existing DB-backed redirect map ------------------------------------
  const map = await getRedirectMap(origin);
  const hit = map[lookupPath];
  if (hit && hit.to && hit.to !== pathname) {
    return NextResponse.redirect(new URL(hit.to, origin), hit.status === 307 ? 307 : 308);
  }
  return NextResponse.next();
}

export const config = {
  // Matches all page routes and API routes; skips _next internal assets and static files
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest\\.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff|woff2|txt|xml)$).*)",
  ],
};
