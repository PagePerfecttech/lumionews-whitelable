import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { generateKycDocumentSignedUrl } from "@/lib/blob";
import { logAudit } from "@/lib/audit";
import { prisma } from "@rayalaseema/db";

/**
 * ✅ SECURITY FIX: HIGH - Secure KYC Document Access via Signed URLs
 *
 * GET /api/reporters/[id]/kyc-document/[type]
 *
 * Provides authenticated admins with short-lived (15-minute) signed URLs
 * to securely access KYC documents stored in private blob storage.
 *
 * Requirements:
 * - User must be authenticated as ADMIN
 * - Document type must be valid
 * - Access is logged in audit trail
 * - URL expires after 15 minutes
 * - URL is read-only (cannot download/overwrite)
 *
 * Example:
 *   GET /api/reporters/user-123/kyc-document/aadhaar_front
 *   Response: { url: "https://storage.../kyc/user-123/aadhaar_front.jpg?sig=..." }
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; type: string }> },
) {
  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return session;

  try {
    const { id: reporterId, type: docType } = await params;

    // Validate document type against allowed types
    const ALLOWED_TYPES = ["aadhaar_front", "aadhaar_back", "pan", "photo", "id_proof", "address_proof"];
    if (!ALLOWED_TYPES.includes(docType)) {
      return NextResponse.json(
        { error: "Invalid document type. Allowed: " + ALLOWED_TYPES.join(", ") },
        { status: 400 },
      );
    }

    // Verify the reporter exists within the caller's tenant and is not deleted
    const tenantId = session.user.tenantId ?? null;
    const reporter = await prisma.user.findFirst({
      where: { id: reporterId, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true, email: true, name: true, active: true, role: true },
    });

    if (!reporter) {
      return NextResponse.json({ error: "Reporter not found" }, { status: 404 });
    }

    if (!reporter.active) {
      return NextResponse.json(
        { error: "Cannot access documents for deactivated reporter" },
        { status: 403 },
      );
    }

    // Construct the private blob filename
    const kycFilename = `kyc/${reporterId}/${docType}.jpg`;

    // Generate short-lived signed URL
    const signedUrl = await generateKycDocumentSignedUrl(kycFilename);
    if (!signedUrl) {
      return NextResponse.json(
        { error: "Failed to generate secure document URL" },
        { status: 503 },
      );
    }

    // Log access in audit trail for compliance
    await logAudit({
      action: "kyc_document_accessed",
      resource: "reporter_kyc",
      resourceId: reporterId,
      meta: {
        documentType: docType,
        requestedByAdminId: session.user.id,
        requestedByEmail: session.user.email,
        reporterEmail: reporter.email,
      },
      actor: {
        id: session.user.id,
        email: session.user.email,
        role: (session.user as any).role,
      },
      req,
    });

    // Return the signed URL
    return NextResponse.json({
      url: signedUrl,
      expiresIn: "15 minutes",
      type: docType,
      reporterId,
      generatedAt: new Date().toISOString(),
    });
  } catch (e) {
    return apiError(e);
  }
}
