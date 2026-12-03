
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { compare, hash } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@rayalaseema/db";
import { requireSuperAdmin } from "@/lib/superadmin-guard";
import { normalizeEmail } from "@/lib/email";
import { constantTimeEqual } from "@/lib/superadmin-auth";

export const dynamic = "force-dynamic";

const profilePatchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(200).optional(),
  phone: z.string().trim().max(30).optional().nullable(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(8, "New password must be at least 8 characters").max(200).optional(),
});

async function getOrInitPlatformAdmin() {
  return prisma.user.findFirst({
    where: { role: "ADMIN", tenantId: null, active: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, email: true, phone: true, passwordHash: true, updatedAt: true },
  });
}

export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const denied = await requireSuperAdmin(req);
  if (denied) return screenPatchstackResponse((denied), req, psProtection);

  const admin = await getOrInitPlatformAdmin();
  const fallbackEmail = (
    process.env.SUPERADMIN_EMAIL?.trim() ||
    process.env.ADMIN_EMAIL?.trim() ||
    "admin@newslinks.in"
  ).toLowerCase();

  return screenPatchstackResponse((NextResponse.json({
    success: true,
    profile: {
      id: admin?.id || null,
      name: admin?.name || "Platform Super Admin",
      email: admin?.email || fallbackEmail,
      phone: admin?.phone || "",
      hasCustomPassword: Boolean(admin?.passwordHash),
      updatedAt: admin?.updatedAt?.toISOString() || null,
    },
  })), req, psProtection);
}

export async function PATCH(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const denied = await requireSuperAdmin(req);
  if (denied) return screenPatchstackResponse((denied), req, psProtection);

  try {
    const raw = await req.json().catch(() => ({}));
    const parsed = profilePatchSchema.safeParse(raw);
    if (!parsed.success) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid profile data." },
        { status: 400 },
      )), req, psProtection);
    }

    const { name, email, phone, currentPassword, newPassword } = parsed.data;
    const existing = await getOrInitPlatformAdmin();

    const defaultEmail = (
      process.env.SUPERADMIN_EMAIL?.trim() ||
      process.env.ADMIN_EMAIL?.trim() ||
      "admin@newslinks.in"
    ).toLowerCase();

    const nextEmail = email ? normalizeEmail(email) : existing?.email || defaultEmail;

    // Ensure email doesn't collide with another user
    if (email && (!existing || existing.email !== nextEmail)) {
      const conflict = await prisma.user.findUnique({
        where: { email: nextEmail },
        select: { id: true },
      });
      if (conflict && conflict.id !== existing?.id) {
        return screenPatchstackResponse((NextResponse.json(
          { success: false, error: `Email '${nextEmail}' is already used by another account.` },
          { status: 400 },
        )), req, psProtection);
      }
    }

    let nextPasswordHash: string | undefined;
    if (newPassword) {
      if (!currentPassword) {
        return screenPatchstackResponse((NextResponse.json(
          { success: false, error: "Current password is required to set a new password." },
          { status: 400 },
        )), req, psProtection);
      }

      const envPass = process.env.SUPERADMIN_PASSWORD?.trim();
      const validCurrent = existing?.passwordHash
        ? await compare(currentPassword, existing.passwordHash)
        : Boolean(envPass && constantTimeEqual(currentPassword, envPass));

      if (!validCurrent) {
        return screenPatchstackResponse((NextResponse.json(
          { success: false, error: "Current password is incorrect." },
          { status: 401 },
        )), req, psProtection);
      }

      nextPasswordHash = await hash(newPassword, 12);
    }

    let saved;
    if (existing) {
      saved = await prisma.user.update({
        where: { id: existing.id },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(email !== undefined ? { email: nextEmail } : {}),
          ...(phone !== undefined ? { phone: phone || null } : {}),
          ...(nextPasswordHash ? { passwordHash: nextPasswordHash, mustChangePassword: false } : {}),
        },
        select: { id: true, name: true, email: true, phone: true, updatedAt: true },
      });
    } else {
      const fallbackEnvPass = process.env.SUPERADMIN_PASSWORD?.trim();
      const initialPass = nextPasswordHash || (fallbackEnvPass ? await hash(fallbackEnvPass, 12) : null);
      if (!initialPass) {
        return screenPatchstackResponse((NextResponse.json(
          { success: false, error: "A new password is required to create the platform Super Admin account." },
          { status: 400 },
        )), req, psProtection);
      }
      saved = await prisma.user.create({
        data: {
          name: name || "Platform Super Admin",
          email: nextEmail,
          phone: phone || null,
          passwordHash: initialPass,
          role: "ADMIN",
          tenantId: null,
          active: true,
          mustChangePassword: false,
        },
        select: { id: true, name: true, email: true, phone: true, updatedAt: true },
      });
    }

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      profile: {
        id: saved.id,
        name: saved.name,
        email: saved.email,
        phone: saved.phone || "",
        updatedAt: saved.updatedAt.toISOString(),
      },
      message: newPassword ? "Profile & password updated successfully." : "Profile updated successfully.",
    })), req, psProtection);
  } catch (err: any) {
    console.error("[SuperAdmin Profile PATCH Error]:", err?.message);
    return screenPatchstackResponse((NextResponse.json({ success: false, error: "Failed to update profile." }, { status: 500 })), req, psProtection);
  }
}
