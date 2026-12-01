import dns from "node:dns/promises";

export interface DomainVerificationResult {
  domain: string;
  verified: boolean;
  method: "cname" | "a_record" | "unverified";
  cnames: string[];
  addresses: string[];
  expectedCname: string;
  expectedIp: string;
  message: string;
}

const VALID_DOMAIN_RE = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/i;

export function sanitizeCustomDomain(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/:\d+$/, "");
  if (!cleaned || !VALID_DOMAIN_RE.test(cleaned)) return null;
  return cleaned;
}

/**
 * Verifies via live DNS lookups whether `domain` points to NewsLinks CNAME or VPS IP.
 */
export async function provisionCloudflareCustomHostname(
  domain: string,
): Promise<{ provisioned: boolean; status?: string; error?: string }> {
  const zoneId = process.env.CLOUDFLARE_ZONE_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!zoneId || !apiToken) {
    return { provisioned: false, error: "Cloudflare for SaaS not configured" };
  }
  try {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/zones/${zoneId}/custom_hostnames`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiToken}`,
        },
        body: JSON.stringify({
          hostname: domain,
          ssl: { method: "http", type: "dv", settings: { min_tls_version: "1.2" } },
        }),
        signal: AbortSignal.timeout(8000),
      },
    );
    const data = await res.json().catch(() => null);
    if (res.ok && data?.success) {
      return { provisioned: true, status: data.result?.status || "pending" };
    }
    return { provisioned: false, error: data?.errors?.[0]?.message || `HTTP ${res.status}` };
  } catch (err: any) {
    return { provisioned: false, error: err?.message || "Cloudflare request failed" };
  }
}

export async function verifyDomainDns(rawDomain: string): Promise<DomainVerificationResult> {
  const expectedCname = (process.env.SAAS_CNAME_TARGET || "cname.newslinks.in").toLowerCase();
  const expectedIp = (process.env.VPS_PUBLIC_IP || "77.216.135.72").trim();
  const domain = sanitizeCustomDomain(rawDomain);

  if (!domain) {
    return {
      domain: rawDomain,
      verified: false,
      method: "unverified",
      cnames: [],
      addresses: [],
      expectedCname,
      expectedIp,
      message: "Invalid domain format (e.g. news.example.in).",
    };
  }

  const [cnames, addresses] = await Promise.all([
    dns.resolveCname(domain).catch(() => [] as string[]),
    dns.resolve4(domain).catch(() => [] as string[]),
  ]);

  const normalizedCnames = cnames.map((c) => c.toLowerCase().replace(/\.$/, ""));
  const cnameMatched = normalizedCnames.some(
    (c) =>
      c === expectedCname ||
      c === "newslinks.in" ||
      c.endsWith(".newslinks.in"),
  );

  if (cnameMatched) {
    return {
      domain,
      verified: true,
      method: "cname",
      cnames: normalizedCnames,
      addresses,
      expectedCname,
      expectedIp,
      message: `Verified via CNAME (${normalizedCnames.join(", ")}).`,
    };
  }

  if (addresses.includes(expectedIp)) {
    return {
      domain,
      verified: true,
      method: "a_record",
      cnames: normalizedCnames,
      addresses,
      expectedCname,
      expectedIp,
      message: `Verified via A record pointing to ${expectedIp}.`,
    };
  }

  return {
    domain,
    verified: false,
    method: "unverified",
    cnames: normalizedCnames,
    addresses,
    expectedCname,
    expectedIp,
    message:
      addresses.length > 0 || normalizedCnames.length > 0
        ? `DNS currently points to ${[...normalizedCnames, ...addresses].join(", ")}. Expected CNAME ${expectedCname} or A record ${expectedIp}.`
        : `No DNS CNAME or A record found yet for ${domain}. Point CNAME to ${expectedCname} or A record to ${expectedIp}.`,
  };
}
