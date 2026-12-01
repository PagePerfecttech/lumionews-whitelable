import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { createHash } from "node:crypto";
import { hash } from "bcryptjs";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const blocked = await rateLimit(req, {
    maxRequests: 10,
    windowMs: 15 * 60 * 1000,
    prefix: "reset_password",
  });
  if (blocked) return blocked;

  try {
    const body = await req.json().catch(() => ({}));
    const rawToken = String(body?.token || "").trim();
    const newPassword = String(body?.password || "");

    if (!rawToken || newPassword.length < 8) {
      return NextResponse.json(
        { error: "Valid token and password (min 8 chars) are required." },
        { status: 400 },
      );
    }

    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      return NextResponse.json(
        { error: "Reset link is invalid or has expired." },
        { status: 400 },
      );
    }

    const passwordHash = await hash(newPassword, 10);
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

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to reset password." },
      { status: 500 },
    );
  }
}
