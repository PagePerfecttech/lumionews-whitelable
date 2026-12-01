import type { NextRequest } from "next/server";

/**
 * Resolves the external browser-facing origin behind reverse proxies (Nginx/Cloudflare).
 * Inside Docker/Node servers listening on 0.0.0.0:3000, `req.nextUrl.origin` can resolve to
 * `https://0.0.0.0:3000` or `http://0.0.0.0:3000`, which breaks browser redirects.
 */
export function getExternalOrigin(req: NextRequest): string {
  const rawForwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const rawHost = req.headers.get("host")?.split(",")[0]?.trim();
  const rawProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();

  const candidateHost =
    rawForwardedHost && !isInternalBindHost(rawForwardedHost)
      ? rawForwardedHost
      : rawHost && !isInternalBindHost(rawHost)
        ? rawHost
        : "";

  if (candidateHost) {
    const isLocal =
      candidateHost.startsWith("localhost") ||
      candidateHost.startsWith("127.0.0.1") ||
      candidateHost.startsWith("[::1]");
    const proto =
      rawProto === "http" || rawProto === "https"
        ? rawProto
        : isLocal
          ? "http"
          : "https";
    return `${proto}://${candidateHost}`;
  }

  const nextOrigin = req.nextUrl?.origin || "";
  if (nextOrigin && !isInternalBindOrigin(nextOrigin)) {
    return nextOrigin;
  }

  return (process.env.SITE_URL || "https://newslinks.in").replace(/\/+$/, "");
}

function isInternalBindHost(host: string): boolean {
  const lower = host.toLowerCase();
  return (
    lower.startsWith("0.0.0.0") ||
    lower.startsWith("127.0.0.1:") && Boolean(process.env.SITE_URL && !process.env.SITE_URL.includes("127.0.0.1"))
  );
}

function isInternalBindOrigin(origin: string): boolean {
  const lower = origin.toLowerCase();
  return lower.includes("//0.0.0.0");
}
