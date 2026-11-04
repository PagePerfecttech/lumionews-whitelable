import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { canVisit, landingFor } from "@/lib/roles";
import { validateCsrf } from "@/lib/csrf";
import { publicUrl } from "@/lib/public-url";

/**
 * Next.js 16 canonical edge request interceptor.
 * Convention: src/proxy.ts exporting proxy()
 */
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Expose the verified pathname to React server components via a request header.
  // Security: explicitly set from req.nextUrl.pathname, overwriting any
  // client-supplied x-pathname header to prevent spoofing.
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-pathname", pathname);
  requestHeaders.set("x-admin-proxy", "v16-active");

  const passthrough = NextResponse.next({ request: { headers: requestHeaders } });
  passthrough.headers.set("x-admin-proxy", "v16-active");

  // CSRF guard - runs FIRST so a malicious cross-site POST can't slip
  // through any of the early returns below. The helper itself is a no-op
  // on GET/HEAD/OPTIONS and on exempt path prefixes (/api/auth/, the
  // mobile reporter bearer-token routes), so this is safe to call
  // unconditionally.
  const csrfBlock = validateCsrf(req);
  if (csrfBlock) {
    csrfBlock.headers.set("x-admin-proxy", "v16-active");
    return csrfBlock;
  }

  // Allow these paths without auth
  if (
    pathname === "/login" ||
    pathname === "/logout" ||
    pathname === "/setup" ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/logo.png" ||
    pathname === "/logo-inverse.png" ||
    pathname === "/logo-horizontal-red.webp" ||
    pathname === "/logo-horizontal-white.webp" ||
    pathname.startsWith("/uploads")
  ) {
    return passthrough;
  }

  // Check for any auth session cookie (AuthJS v5 uses different cookie names)
  const hasSession =
    req.cookies.has("authjs.session-token") ||
    req.cookies.has("__Secure-authjs.session-token") ||
    req.cookies.has("next-auth.session-token") ||
    req.cookies.has("__Secure-next-auth.session-token");

  if (!hasSession) {
    const redirectRes = NextResponse.redirect(publicUrl(req, "/login"));
    redirectRes.headers.set("x-admin-proxy", "v16-active");
    return redirectRes;
  }

  // Role-based gate: decode the cryptographic JWT and refuse off-limits
  // routes for the current role. Failures (no role, decode error) fall
  // through to server components which independently enforce active session
  // and permissions against the database.
  try {
    const token = await getToken({
      req,
      secret: process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET,
      // AuthJS v5 cookie name (production prefixes with __Secure-).
      cookieName:
        process.env.NODE_ENV === "production"
          ? "__Secure-authjs.session-token"
          : "authjs.session-token",
      secureCookie: process.env.NODE_ENV === "production",
    });
    const role = (token?.role as string | undefined) || undefined;

    if (role && !canVisit(role, pathname)) {
      const roleRedirect = NextResponse.redirect(publicUrl(req, landingFor(role)));
      roleRedirect.headers.set("x-admin-proxy", "v16-active");
      return roleRedirect;
    }
  } catch {
    // Decode failure - let the server-side defense in depth handle it.
  }

  return passthrough;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo-inverse.png|logo.png|logo-horizontal-red.webp|logo-horizontal-white.webp|uploads).*)"],
};
