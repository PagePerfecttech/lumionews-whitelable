
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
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
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);

  try {
    const tenantId = (session.user as any)?.tenantId as string | null | undefined;
    if (!tenantId) {
      return screenPatchstackResponse((NextResponse.json({ success: false, error: "Tenant context required." }, { status: 400 })), req, psProtection);
    }

    const body = await req.json().catch(() => ({}));
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, slug: true, customDomain: true },
    });
    if (!tenant) {
      return screenPatchstackResponse((NextResponse.json({ success: false, error: "Tenant not found." }, { status: 404 })), req, psProtection);
    }

    const targetDomain = sanitizeCustomDomain(body.domain || tenant.customDomain);
    if (!targetDomain) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: "Please enter a valid custom domain (e.g. yournews.in)." },
        { status: 400 },
      )), req, psProtection);
    }

    // Check domain uniqueness so Tenant A cannot claim Tenant B's domain
    const ownerConflict = await prisma.tenant.findFirst({
      where: { customDomain: targetDomain, id: { not: tenant.id } },
      select: { slug: true },
    });
    if (ownerConflict) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: "This custom domain is already registered to another publication." },
        { status: 409 },
      )), req, psProtection);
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

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      ...dnsResult,
      cloudflare: cfResult,
    })), req, psProtection);
  } catch (err: any) {
    return screenPatchstackResponse((NextResponse.json(
      { success: false, error: err?.message || "Domain verification failed." },
      { status: 500 },
    )), req, psProtection);
  }
}
