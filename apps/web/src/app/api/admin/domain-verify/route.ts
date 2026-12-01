import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError } from "@/lib/api-utils";
import { sanitizeCustomDomain, verifyDomainDns, provisionCloudflareCustomHostname } from "@/lib/domain-verify";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/domain-verify
 * Verifies DNS propagation for a tenant's custom domain and updates `Tenant.customDomainVerified`.
 */
export async function POST(req: NextRequest) {
  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return session;

  try {
    const tenantId = (session.user as any)?.tenantId as string | null | undefined;
    if (!tenantId) {
      return NextResponse.json({ success: false, error: "Tenant context required." }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, slug: true, customDomain: true },
    });
    if (!tenant) {
      return NextResponse.json({ success: false, error: "Tenant not found." }, { status: 404 });
    }

    const targetDomain = sanitizeCustomDomain(body.domain || tenant.customDomain);
    if (!targetDomain) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid custom domain (e.g. yournews.in)." },
        { status: 400 },
      );
    }

    // Check domain uniqueness so Tenant A cannot claim Tenant B's domain
    const ownerConflict = await prisma.tenant.findFirst({
      where: { customDomain: targetDomain, id: { not: tenant.id } },
      select: { slug: true },
    });
    if (ownerConflict) {
      return NextResponse.json(
        { success: false, error: "This custom domain is already registered to another publication." },
        { status: 409 },
      );
    }

    const dnsResult = await verifyDomainDns(targetDomain);
    const cfResult = dnsResult.verified
      ? await provisionCloudflareCustomHostname(targetDomain)
      : null;

    await prisma.tenant.update({
      where: { id: tenant.id },
      data: {
        customDomain: targetDomain,
        customDomainVerified: dnsResult.verified,
      },
    });

    return NextResponse.json({
      success: true,
      ...dnsResult,
      cloudflare: cfResult,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Domain verification failed." },
      { status: 500 },
    );
  }
}
