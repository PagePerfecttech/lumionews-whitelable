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
  const denied = await requireSuperAdmin(req);
  if (denied) return denied;

  const admin = await getOrInitPlatformAdmin();
  const fallbackEmail = (
    process.env.SUPERADMIN_EMAIL?.trim() ||
    process.env.ADMIN_EMAIL?.trim() ||
    "admin@newslinks.in"
  ).toLowerCase();

  return NextResponse.json({
    success: true,
    profile: {
      id: admin?.id || null,
      name: admin?.name || "Platform Super Admin",
      email: admin?.email || fallbackEmail,
      phone: admin?.phone || "",
      hasCustomPassword: Boolean(admin?.passwordHash),
      updatedAt: admin?.updatedAt?.toISOString() || null,
    },
  });
}

export async function PATCH(req: NextRequest) {
  const denied = await requireSuperAdmin(req);
  if (denied) return denied;

  try {
    const raw = await req.json().catch(() => ({}));
    const parsed = profilePatchSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid profile data." },
        { status: 400 },
      );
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
        return NextResponse.json(
          { success: false, error: `Email '${nextEmail}' is already used by another account.` },
          { status: 400 },
        );
      }
    }

    let nextPasswordHash: string | undefined;
    if (newPassword) {
      if (!currentPassword) {
        return NextResponse.json(
          { success: false, error: "Current password is required to set a new password." },
          { status: 400 },
        );
      }

      const envPass = process.env.SUPERADMIN_PASSWORD?.trim();
      const validCurrent = existing?.passwordHash
        ? await compare(currentPassword, existing.passwordHash)
        : Boolean(envPass && constantTimeEqual(currentPassword, envPass));

      if (!validCurrent) {
        return NextResponse.json(
          { success: false, error: "Current password is incorrect." },
          { status: 401 },
        );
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
      const initialPass = nextPasswordHash || (await hash(process.env.SUPERADMIN_PASSWORD?.trim() || "ChangeMe123!", 12));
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

    return NextResponse.json({
      success: true,
      profile: {
        id: saved.id,
        name: saved.name,
        email: saved.email,
        phone: saved.phone || "",
        updatedAt: saved.updatedAt.toISOString(),
      },
      message: newPassword ? "Profile & password updated successfully." : "Profile updated successfully.",
    });
  } catch (err: any) {
    console.error("[SuperAdmin Profile PATCH Error]:", err?.message);
    return NextResponse.json({ success: false, error: err?.message || "Failed to update profile." }, { status: 500 });
  }
}
