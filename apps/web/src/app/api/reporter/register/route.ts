
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { hash } from "bcryptjs";
import { checkRateLimit } from "@/lib/rate-limit";
import { normalizeEmail } from "@/lib/email";
import { encrypt } from "@/lib/crypto/kyc";
import { resolveRequestTenant } from "@/lib/request-tenant";

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  // 5 registrations per IP per hour is plenty for a real user and tight
  // enough that scripted account-farming is uncomfortable.
  const limited = await checkRateLimit(req, { max: 5, windowMs: 60 * 60_000, prefix: "reporter-register", failMode: "fail-closed" });
  if (limited) return screenPatchstackResponse((limited), req, psProtection);

  try {
    const body = await req.json();
    const { fullName, email, phone, password, dateOfBirth, gender, address, city, pincode,
      primaryDistrict, aadhaarNumber, aadhaarFrontUrl, aadhaarBackUrl, panNumber, panCardUrl,
      photoUrl, experience } = body;

    // Banking details (upiId / bankName / bankAccount / bankIfsc) are
    // intentionally NOT accepted here. A self-serve registration page can't
    // prove the reporter actually owns the account they typed, so accepting
    // them would let one reporter route payouts to someone else's UPI/IFSC.
    // Admin captures + verifies these during KYC review instead.
    // (Old app builds still POST them in the body; we silently ignore.)

    if (!fullName || !email || !phone || !password) {
      return screenPatchstackResponse((NextResponse.json({ error: "Name, email, phone, password required" }, { status: 400 })), req, psProtection);
    }
    if (typeof password !== "string" || password.length < 8 || password.length > 128) {
      return screenPatchstackResponse((NextResponse.json({ error: "Password must be 8–128 characters" }, { status: 400 })), req, psProtection);
    }

    // Canonicalise email before the uniqueness check + write. Without this
    // `Foo@Gmail.com` and `foo@gmail.com` would slip past the unique
    // constraint as two separate users - same human, two accounts, two
    // sets of articles, no way to recover.
    const cleanEmail = normalizeEmail(email);
    if (!cleanEmail) {
      return screenPatchstackResponse((NextResponse.json({ error: "Email is required" }, { status: 400 })), req, psProtection);
    }

    // Check if email exists (against the normalised form).
    const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) return screenPatchstackResponse((NextResponse.json({ error: "Email already registered" }, { status: 400 })), req, psProtection);

    // Create user
    const passwordHash = await hash(password, 12);
    const reqTenant = await resolveRequestTenant();
    const user = await prisma.user.create({
      data: { email: cleanEmail, name: fullName, passwordHash, role: "REPORTER", phone, active: true, tenantId: reqTenant.tenantId ?? null },
    });

    // Create journalist profile with KYC
    const hasDocuments = aadhaarFrontUrl || panCardUrl || photoUrl;

    await prisma.reporterProfile.create({
      data: {
        userId: user.id,
        fullName,
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
        gender, address, city, pincode,
        primaryDistrict: primaryDistrict || null,
        kycStatus: hasDocuments ? "SUBMITTED" : "PENDING",
        // PII at rest: encrypted via lib/crypto/kyc. encrypt() returns
        // null for nullish input so PENDING accounts (no docs yet) stay
        // null in the DB rather than getting a ciphertext-of-empty-string.
        aadhaarNumber: encrypt(aadhaarNumber),
        aadhaarFrontUrl, aadhaarBackUrl,
        panNumber: encrypt(panNumber),
        panCardUrl, photoUrl,
        experience,
        languages: ["Telugu"],
      },
    });

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      message: "Registration successful. KYC under review.",
      userId: user.id,
    }, { status: 201 })), req, psProtection);
  } catch (e: any) {
    return screenPatchstackResponse((NextResponse.json({ error: e.message }, { status: 500 })), req, psProtection);
  }
}
