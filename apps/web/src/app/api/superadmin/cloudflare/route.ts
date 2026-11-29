import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireSuperAdmin } from "@/lib/superadmin-guard";
import { verifyDomainDns } from "@/lib/domain-verify";

export const dynamic = "force-dynamic";

/**
 * GET /api/superadmin/cloudflare?domain=xyznews.in
 * Checks live Cloudflare Custom Hostname SSL & verification status and syncs Tenant.customDomainVerified.
 */
export async function GET(req: NextRequest) {
  const denied = await requireSuperAdmin(req);
  if (denied) return denied;

  try {
    const domain = req.nextUrl.searchParams.get("domain")?.trim().toLowerCase();
    if (!domain) {
      return NextResponse.json({ success: false, error: "domain query param is required." }, { status: 400 });
    }
    const token = process.env.CLOUDFLARE_API_TOKEN;
    const zone = process.env.CLOUDFLARE_ZONE_ID;
    const dnsResult = await verifyDomainDns(domain);

    if (!token || !zone) {
      if (dnsResult.verified) {
        await prisma.tenant.updateMany({
          where: { customDomain: domain },
          data: { customDomainVerified: true },
        });
      }
      return NextResponse.json({
        success: true,
        configured: false,
        domain,
        verified: dnsResult.verified,
        status: dnsResult.verified ? "active" : "pending_dns",
        method: dnsResult.method,
        cnames: dnsResult.cnames,
        addresses: dnsResult.addresses,
        message: dnsResult.message,
      });
    }

    const cfRes = await fetch(
      `https://api.cloudflare.com/client/v4/zones/${zone}/custom_hostnames?hostname=${encodeURIComponent(domain)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      },
    );
    const cfData = await cfRes.json().catch(() => ({}));
    const record = cfData?.result?.[0];
    if (!record) {
      return NextResponse.json({ success: true, configured: true, domain, status: "not_registered" });
    }

    const verified = record.status === "active" && record.ssl?.status === "active";
    if (verified) {
      await prisma.tenant.updateMany({
        where: { customDomain: domain },
        data: { customDomainVerified: true },
      });
    }

    return NextResponse.json({
      success: true,
      configured: true,
      domain,
      status: record.status,
      sslStatus: record.ssl?.status,
      verified,
      verificationErrors: record.verification_errors || [],
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Failed to check domain" }, { status: 500 });
  }
}

/**
 * POST /api/superadmin/cloudflare
 * Registers a custom domain with Cloudflare for SaaS Custom Hostnames API.
 */
export async function POST(req: NextRequest) {
  const denied = await requireSuperAdmin(req);
  if (denied) return denied;

  try {
    const { domain, tenantId, apiToken, zoneId } = await req.json();

    if (!domain || typeof domain !== "string") {
      return NextResponse.json(
        { success: false, error: "Custom domain is required (e.g. xyznews.in)" },
        { status: 400 }
      );
    }

    const cleanDomain = domain
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//i, "")
      .replace(/\/.*$/, "");

    const token = apiToken || process.env.CLOUDFLARE_API_TOKEN;
    const zone = zoneId || process.env.CLOUDFLARE_ZONE_ID;

    let cfHostnameStatus = "active";
    let sslStatus = "pending";

    // If real Cloudflare credentials are provided, invoke Cloudflare for SaaS API
    if (token && zone) {
      const cfRes = await fetch(
        `https://api.cloudflare.com/client/v4/zones/${zone}/custom_hostnames`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            hostname: cleanDomain,
            ssl: {
              method: "http",
              type: "dv",
              settings: { http2: "on", min_tls_version: "1.2" },
            },
          }),
        }
      );

      const cfData = await cfRes.json().catch(() => ({}));
      if (!cfRes.ok) {
        return NextResponse.json({
          success: false,
          error: cfData?.errors?.[0]?.message || "Cloudflare API rejected domain registration.",
        });
      }
      cfHostnameStatus = cfData?.result?.status || "pending";
      sslStatus = cfData?.result?.ssl?.status || "pending_validation";
    }

    // Update Tenant record if tenantId or matching customDomain exists
    if (tenantId) {
      await prisma.tenant.update({
        where: { id: tenantId },
        data: {
          customDomain: cleanDomain,
          customDomainVerified: !(token && zone) || sslStatus === "active",
        },
      }).catch(() => null);
    } else {
      await prisma.tenant.updateMany({
        where: { customDomain: cleanDomain },
        data: {
          customDomainVerified: !(token && zone) || sslStatus === "active",
        },
      }).catch(() => null);
    }

    // Persist mapped custom domain into SiteConfig
    const domainKey = `saas_domain_${cleanDomain}`;
    await prisma.siteConfig.upsert({
      where: { key: domainKey },
      update: {
        value: JSON.stringify({
          domain: cleanDomain,
          status: cfHostnameStatus,
          sslStatus,
          fallbackCname: "cname.newslinks.in",
          verifiedAt: new Date().toISOString(),
        }),
      },
      create: {
        key: domainKey,
        value: JSON.stringify({
          domain: cleanDomain,
          status: cfHostnameStatus,
          sslStatus,
          fallbackCname: "cname.newslinks.in",
          verifiedAt: new Date().toISOString(),
        }),
      },
    });

    return NextResponse.json({
      success: true,
      domain: cleanDomain,
      status: cfHostnameStatus,
      sslStatus,
      cnameTarget: "cname.newslinks.in",
      message: `Custom domain ${cleanDomain} registered successfully. Direct DNS CNAME to cname.newslinks.in.`,
    });
  } catch (err: any) {
    console.error("[Cloudflare Custom Domain API Error]:", err?.message);
    return NextResponse.json(
      { success: false, error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
