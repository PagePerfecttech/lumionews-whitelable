
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { hash, compare } from "bcryptjs";
import { getReporterId } from "@/lib/reporter-auth";
import { checkRateLimit } from "@/lib/rate-limit";

// Self-service password change for the reporter app. The account is identified
// by the bearer token; the current password is still required as a second
// check before the password is replaced.
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  // Brute-force the current-password check is also a real risk if a token
  // gets stolen - limit to 10/min/IP same as login.
  const limited = await checkRateLimit(req, { max: 10, windowMs: 60_000, prefix: "reporter-change-password", failMode: "fail-closed" });
  if (limited) return screenPatchstackResponse((limited), req, psProtection);

  try {
    const reporterId = await getReporterId(req);
    if (!reporterId) {
      return screenPatchstackResponse((NextResponse.json({ error: "Unauthorized" }, { status: 401 })), req, psProtection);
    }

    const { currentPassword, newPassword } = await req.json();
    if (!currentPassword || !newPassword) {
      return screenPatchstackResponse((NextResponse.json({ error: "All fields are required" }, { status: 400 })), req, psProtection);
    }
    if (typeof newPassword !== "string" || newPassword.length < 8) {
      return screenPatchstackResponse((NextResponse.json({ error: "New password must be at least 8 characters" }, { status: 400 })), req, psProtection);
    }

    const user = await prisma.user.findUnique({ where: { id: reporterId } });
    if (!user || !user.passwordHash) {
      return screenPatchstackResponse((NextResponse.json({ error: "Account not found" }, { status: 404 })), req, psProtection);
    }

    const valid = await compare(currentPassword, user.passwordHash);
    if (!valid) {
      return screenPatchstackResponse((NextResponse.json({ error: "Current password is incorrect" }, { status: 401 })), req, psProtection);
    }
    if (await compare(newPassword, user.passwordHash)) {
      return screenPatchstackResponse((NextResponse.json({ error: "New password must differ from the current one" }, { status: 400 })), req, psProtection);
    }

    await prisma.user.update({
      where: { id: user.id },
      // Clear mustChangePassword so the app's auth-gate stops bouncing
      // the reporter back to the forced-change screen on next launch.
      data: { passwordHash: await hash(newPassword, 12), mustChangePassword: false },
    });

    return screenPatchstackResponse((NextResponse.json({ success: true, message: "Password updated" })), req, psProtection);
  } catch (e: any) {
    return screenPatchstackResponse((NextResponse.json({ error: e.message }, { status: 500 })), req, psProtection);
  }
}
