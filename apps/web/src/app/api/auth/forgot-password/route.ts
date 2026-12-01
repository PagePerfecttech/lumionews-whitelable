import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { createHash, randomBytes } from "node:crypto";
import { normalizeEmail } from "@/lib/email";
import { rateLimit } from "@/lib/rate-limit";
import { sendPasswordResetEmail } from "@/lib/saas-email";
import { getExternalOrigin } from "@/lib/request-origin";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const blocked = await rateLimit(req, {
    maxRequests: 5,
    windowMs: 15 * 60 * 1000,
    prefix: "forgot_password",
  });
  if (blocked) return blocked;

  try {
    const body = await req.json().catch(() => ({}));
    const email = normalizeEmail(body?.email);
    if (!email) {
      return NextResponse.json({ ok: true });
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, active: true, tenant: { select: { slug: true } } },
    });

    if (user && user.active) {
      const rawToken = randomBytes(32).toString("hex");
      const tokenHash = createHash("sha256").update(rawToken).digest("hex");
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      await prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash, expiresAt },
      });

      const origin = process.env.NEXTAUTH_URL || getExternalOrigin(req);
      const prefix = user.tenant?.slug ? `/${user.tenant.slug}` : "";
      const resetUrl = `${origin}${prefix}/admin/reset-password?token=${rawToken}`;
      await sendPasswordResetEmail({ to: email, name: user.name, resetUrl });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
