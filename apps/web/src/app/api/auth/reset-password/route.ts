
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { createHash } from "node:crypto";
import { hash } from "bcryptjs";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const blocked = await rateLimit(req, {
    maxRequests: 10,
    windowMs: 15 * 60 * 1000,
    prefix: "reset_password",
  });
  if (blocked) return screenPatchstackResponse((blocked), req, psProtection);

  try {
    const body = await req.json().catch(() => ({}));
    const rawToken = String(body?.token || "").trim();
    const newPassword = String(body?.password || "");

    const strongPass = /^(?=.*[a-zA-Z])(?=.*\d).{8,128}$/.test(newPassword);
    if (!rawToken || !strongPass) {
      return screenPatchstackResponse((NextResponse.json(
        { error: "Valid token and password (8–128 chars with at least 1 letter and 1 number) are required." },
        { status: 400 },
      )), req, psProtection);
    }

    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      return screenPatchstackResponse((NextResponse.json(
        { error: "Reset link is invalid or has expired." },
        { status: 400 },
      )), req, psProtection);
    }

    const passwordHash = await hash(newPassword, 12);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash, mustChangePassword: false },
      }),
      prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
    ]);

    return screenPatchstackResponse((NextResponse.json({ ok: true })), req, psProtection);
  } catch (err: any) {
    console.error("[reset-password] error:", err?.message);
    return screenPatchstackResponse((NextResponse.json(
      { error: "Failed to reset password." },
      { status: 500 },
    )), req, psProtection);
  }
}
