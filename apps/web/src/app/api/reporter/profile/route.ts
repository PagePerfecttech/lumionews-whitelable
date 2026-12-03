
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { getReporterId } from "@/lib/reporter-auth";
import { decryptProfileFields } from "@/lib/crypto/kyc";
import { isRegistrationComplete } from "@/lib/reporter-registration";

// Returns the reporter's full profile (User + ReporterProfile) plus the
// list of their in-flight change requests so the app can render "Pending
// review" badges and any admin rejection notes inline.
//
// Per-field collapse: for each field we surface only the LATEST request,
// and only if it's still actionable (PENDING) or unresolved in the
// reporter's eyes (REJECTED). An older REJECTED that has since been
// superseded by an APPROVED request for the same field is dropped - the
// reporter has already moved on, and the new value is reflected on the
// profile object above.
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    const reporterId = await getReporterId(req);
    if (!reporterId) {
      return screenPatchstackResponse((NextResponse.json({ error: "Unauthorized" }, { status: 401 })), req, psProtection);
    }

    const user = await prisma.user.findUnique({
      where: { id: reporterId },
      select: {
        id: true, name: true, email: true, phone: true, role: true, avatar: true,
        reporterProfile: true,
      },
    });
    if (!user || !user.reporterProfile) {
      return screenPatchstackResponse((NextResponse.json({ error: "Profile not found" }, { status: 404 })), req, psProtection);
    }

    // Pull recent history across every status so we can reason about
    // supersedence (an APPROVED request shadows older REJECTEDs for the
    // same field). 200 rows is plenty for any single reporter's profile.
    const recent = await prisma.profileUpdateRequest.findMany({
      where: { reporterProfileId: user.reporterProfile.id },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    // Group by field. Because the rows are sorted newest-first, the first
    // hit per field IS the latest one - no further sorting needed.
    const latestByField = new Map<string, (typeof recent)[number]>();
    for (const r of recent) {
      if (!latestByField.has(r.field)) latestByField.set(r.field, r);
    }

    // Only surface fields whose latest state is still actionable.
    const requests = Array.from(latestByField.values()).filter(
      (r) => r.status === "PENDING" || r.status === "REJECTED",
    );

    return screenPatchstackResponse((NextResponse.json({
      user: {
        id: user.id, name: user.name, email: user.email, phone: user.phone,
        role: user.role, avatar: user.avatar,
      },
      // Decrypt PII before handing back to the mobile app - the reporter
      // sees their own data in plaintext on their device.
      profile: decryptProfileFields(user.reporterProfile),
      // Mirrors the flag returned by /api/reporter/login so the KycBanner
      // can flip from "Upload documents" to "Complete registration" without
      // having to inspect individual profile fields.
      registrationComplete: isRegistrationComplete(user.reporterProfile),
      requests,
    })), req, psProtection);
  } catch (e: any) {
    return screenPatchstackResponse((NextResponse.json({ error: e.message }, { status: 500 })), req, psProtection);
  }
}
