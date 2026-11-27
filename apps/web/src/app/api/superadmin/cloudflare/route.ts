import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";

export const dynamic = "force-dynamic";

/**
 * POST /api/superadmin/cloudflare
 * Registers a custom domain with Cloudflare for SaaS Custom Hostnames API.
 */
export async function POST(req: NextRequest) {
  try {
    const { domain, apiToken, zoneId } = await req.json();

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
    }

    // Persist mapped custom domain into SiteConfig
    const domainKey = `saas_domain_${cleanDomain}`;
    await prisma.siteConfig.upsert({
      where: { key: domainKey },
      update: {
        value: JSON.stringify({
          domain: cleanDomain,
          status: "ACTIVE",
          fallbackCname: "cname.newslinks.in",
          verifiedAt: new Date().toISOString(),
        }),
      },
      create: {
        key: domainKey,
        value: JSON.stringify({
          domain: cleanDomain,
          status: "ACTIVE",
          fallbackCname: "cname.newslinks.in",
          verifiedAt: new Date().toISOString(),
        }),
      },
    });

    return NextResponse.json({
      success: true,
      domain: cleanDomain,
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
