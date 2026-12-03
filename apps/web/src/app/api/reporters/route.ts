
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma, reporterActionSchema } from "@rayalaseema/db";
import { requireCan, isAuthError, apiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { encrypt, decryptProfileFields } from "@/lib/crypto/kyc";
import { hash } from "bcryptjs";
import { randomInt } from "crypto";

// Test/QA reporter account(s) - editable, but never deletable via the portal.
const PROTECTED_EMAILS = ["reporter@rayalaseemanews.com"];

// A readable temp password for admin-assisted resets - no ambiguous
// chars (0/O/1/l/I) so it can be relayed over a phone call without confusion.
function generateTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let pw = "";
  for (let i = 0; i < 10; i++) pw += chars[randomInt(chars.length)];
  return pw;
}

// Build the ReporterProfile field set from an admin create/edit form payload.
// kycStatus is only included when explicitly provided (edit leaves it untouched).
function profileData(d: Record<string, unknown>) {
  const langs = d.languages;
  return {
    fullName: (d.fullName as string) || (d.name as string) || "",
    fatherName: (d.fatherName as string) || null,
    dateOfBirth: d.dateOfBirth ? new Date(d.dateOfBirth as string) : null,
    gender: (d.gender as string) || null,
    address: (d.address as string) || null,
    city: (d.city as string) || null,
    pincode: (d.pincode as string) || null,
    primaryDistrict: (d.primaryDistrict as string) || null,
    // PII fields encrypted at rest via lib/crypto/kyc. encrypt() is a
    // no-op for already-encrypted input, so admins re-submitting an
    // unchanged form don't double-encrypt. bankIfsc / bankName /
    // bankBranch stay plaintext - they're not personally identifying on
    // their own and admins need to search/sort by them.
    aadhaarNumber: encrypt((d.aadhaarNumber as string) || null),
    panNumber: encrypt((d.panNumber as string) || null),
    upiId: (d.upiId as string) || null,
    bankName: (d.bankName as string) || null,
    bankAccount: encrypt((d.bankAccount as string) || null),
    bankIfsc: (d.bankIfsc as string) || null,
    bankBranch: (d.bankBranch as string) || null,
    experience: (d.experience as string) || null,
    specialization: (d.specialization as string) || null,
    languages: Array.isArray(langs)
      ? (langs as string[])
      : langs
        ? String(langs)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
    ...(d.kycStatus ? { kycStatus: d.kycStatus as "PENDING" | "SUBMITTED" | "VERIFIED" | "REJECTED" } : {}),
  };
}

// GET all journalists with profiles.
//
// Pagination - same dual-mode shape as /api/content (PR 1) and /api/users
// (PR 2):
//   - CURSOR: ?cursor=<id>&limit=50 → { items, hasMore, nextCursor }
//   - OFFSET (legacy): ?page=2&limit=50 → adds { total, page }
//   - Default (no params): limit=500 + paginated object so the existing
//     /reporters UI can continue to "fetch all and paginate client-side"
//     until PR 12 (TanStack Query) flips it to true cursor mode.
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireCan("user.manage");
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const url = new URL(req.url);
    const cursor = url.searchParams.get("cursor") || "";
    const page = parseInt(url.searchParams.get("page") || "1");
    const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") || "500"), 1), 500);
    const includeTotal = url.searchParams.get("includeTotal") === "1" || !cursor;

    const where: any = { role: "REPORTER" as const, tenantId: session.user.tenantId ?? null };
    // Stable ordering for cursor pagination - createdAt + id tiebreaker.
    const orderBy = [{ createdAt: "desc" as const }, { id: "desc" as const }];
    const include = {
      reporterProfile: {
        include: {
          _count: {
            select: { profileUpdateRequests: { where: { status: "PENDING" as const } } },
          },
        },
      },
      _count: { select: { contents: true, contentPayments: true } },
    } as const;

    const decryptAll = (rows: any[]) =>
      rows.map(({ passwordHash: _passwordHash, ...j }) => ({ ...j, reporterProfile: decryptProfileFields(j.reporterProfile) }));

    // Cursor mode.
    if (cursor) {
      const [rows, total] = await Promise.all([
        prisma.user.findMany({
          where, include, orderBy,
          take: limit + 1,
          cursor: { id: cursor },
          skip: 1,
        }),
        includeTotal ? prisma.user.count({ where }) : Promise.resolve(null),
      ]);
      const hasMore = rows.length > limit;
      const items = decryptAll(hasMore ? rows.slice(0, limit) : rows);
      const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].id : null;
      return screenPatchstackResponse((NextResponse.json({ items, hasMore, nextCursor, total, limit })), req, psProtection);
    }

    // Offset / default mode.
    const offset = (page - 1) * limit;
    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where, include, orderBy,
        take: limit + 1,
        skip: offset,
      }),
      prisma.user.count({ where }),
    ]);
    const hasMore = rows.length > limit;
    const items = decryptAll(hasMore ? rows.slice(0, limit) : rows);
    const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].id : null;
    return screenPatchstackResponse((NextResponse.json({ items, hasMore, nextCursor, total, page, limit })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}

// POST - create / update a journalist, approve/reject KYC, or reset a password
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireCan("user.manage");
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const rawBody = await req.json();
    // Discriminated-union validation: the `action` value picks which branch
    // of the schema runs. Bad action / missing required field → structured
    // 400 with fieldErrors. The downstream handlers (still under `body`)
    // keep their existing logic for backward compat.
    const parsed = reporterActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return screenPatchstackResponse((NextResponse.json(
        {
          error: "Invalid request body",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      )), req, psProtection);
    }
    const body = parsed.data as any;
    const action = body.action as string;

    // ---- create a new reporter (User + ReporterProfile) ----
    if (action === "create") {
      const d = (body.data || {}) as Record<string, unknown>;
      if (!d.name || !d.email || !d.password) {
        return screenPatchstackResponse((NextResponse.json({ error: "Name, email and password are required" }, { status: 400 })), req, psProtection);
      }
      
      // Email format validation
      const email = String(d.email).trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return screenPatchstackResponse((NextResponse.json({ error: "Invalid email format" }, { status: 400 })), req, psProtection);
      }
      
      // Phone validation (if provided)
      if (d.phone) {
        const phone = String(d.phone).trim();
        const phoneRegex = /^[+]?[(]?[0-9]{1,4}[)]?[-\s.]?[(]?[0-9]{1,4}[)]?[-\s.]?[0-9]{1,9}$/;
        if (!phoneRegex.test(phone)) {
          return screenPatchstackResponse((NextResponse.json({ error: "Invalid phone number format" }, { status: 400 })), req, psProtection);
        }
      }
      
      const exists = await prisma.user.findUnique({ where: { email } });
      if (exists) return screenPatchstackResponse((NextResponse.json({ error: "Email already registered" }, { status: 400 })), req, psProtection);

      // Single transaction: if the ReporterProfile insert fails (FK
      // violation, validation, etc.) the User insert rolls back too.
      const passwordHash = await hash(d.password as string, 12);
      const user = await prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email,
            name: String(d.name).trim(),
            phone: d.phone ? String(d.phone).trim() : null,
            passwordHash,
            role: "REPORTER",
            tenantId: session.user.tenantId ?? null,
            active: d.active === undefined ? true : Boolean(d.active),
          },
        });
        await tx.reporterProfile.create({ data: { userId: created.id, ...profileData(d) } });
        return created;
      });
      return screenPatchstackResponse((NextResponse.json({ success: true, userId: user.id }, { status: 201 })), req, psProtection);
    }

    // ---- update an existing journalist ----
    if (action === "update") {
      const userId = body.userId as string;
      const d = (body.data || {}) as Record<string, unknown>;
      if (!userId) return screenPatchstackResponse((NextResponse.json({ error: "userId required" }, { status: 400 })), req, psProtection);
      if (!d.name || !d.email) {
        return screenPatchstackResponse((NextResponse.json({ error: "Name and email are required" }, { status: 400 })), req, psProtection);
      }
      const owner = await prisma.user.findFirst({
        where: { id: userId, role: "REPORTER", ...(session.user.tenantId ? { tenantId: session.user.tenantId } : {}) },
        select: { id: true },
      });
      if (!owner) return screenPatchstackResponse((NextResponse.json({ error: "Reporter not found" }, { status: 404 })), req, psProtection);

      const email = String(d.email).trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return screenPatchstackResponse((NextResponse.json({ error: "Invalid email format" }, { status: 400 })), req, psProtection);
      }

      if (d.phone) {
        const phone = String(d.phone).trim();
        const phoneRegex = /^[+]?[(]?[0-9]{1,4}[)]?[-\s.]?[(]?[0-9]{1,4}[)]?[-\s.]?[0-9]{1,9}$/;
        if (!phoneRegex.test(phone)) {
          return screenPatchstackResponse((NextResponse.json({ error: "Invalid phone number format" }, { status: 400 })), req, psProtection);
        }
      }

      const dup = await prisma.user.findFirst({
        where: { email, NOT: { id: userId } },
      });
      if (dup) return screenPatchstackResponse((NextResponse.json({ error: "Email already in use by another account" }, { status: 400 })), req, psProtection);

      await prisma.user.update({
        where: { id: userId },
        data: {
          name: String(d.name).trim(),
          email,
          phone: d.phone ? String(d.phone).trim() : null,
          active: d.active === undefined ? true : Boolean(d.active),
        },
      });
      await prisma.reporterProfile.upsert({
        where: { userId },
        update: profileData(d),
        create: { userId, ...profileData(d) },
      });
      return screenPatchstackResponse((NextResponse.json({ success: true })), req, psProtection);
    }

    if (action === "delete") {
      const userIds = body.userIds as string[];
      if (!Array.isArray(userIds) || userIds.length === 0) {
        return screenPatchstackResponse((NextResponse.json({ error: "userIds required" }, { status: 400 })), req, psProtection);
      }
      const users = await prisma.user.findMany({
        where: { id: { in: userIds }, role: "REPORTER", ...(session.user.tenantId ? { tenantId: session.user.tenantId } : {}) },
        select: { id: true, name: true, email: true },
      });
      const deactivatable: string[] = [];
      const skipped: { name: string; reason: string }[] = [];
      for (const u of users) {
        if (PROTECTED_EMAILS.includes(u.email.toLowerCase())) {
          skipped.push({ name: u.name, reason: "protected test account" });
          continue;
        }
        deactivatable.push(u.id);
      }
      if (deactivatable.length) {
        await prisma.user.updateMany({
          where: { id: { in: deactivatable } },
          data: { active: false },
        });
        // One audit row per deactivated user - easier to query than a
        // bulk row, and matches the granularity of activate / verify.
        await Promise.all(
          deactivatable.map((uid) =>
            logAudit({
              action: "user.deactivate",
              resource: "user",
              resourceId: uid,
              meta: { role: "REPORTER", reason: "admin soft-delete" },
              actor: session.user,
              req,
            }),
          ),
        );
      }
      // `deleted` retained in the response shape for any older client; the
      // value is the same idea (how many rows we acted on).
      return screenPatchstackResponse((NextResponse.json({
        success: true,
        deactivated: deactivatable.length,
        deleted: deactivatable.length,
        skipped,
      })), req, psProtection);
    }

    // ---- reactivate one or more journalists (undo a soft-delete) ----
    // Inverse of action:"delete". No content checks needed - flipping
    // `active: true` lets them sign in again; nothing was destroyed.
    if (action === "activate") {
      const userIds = body.userIds as string[];
      if (!Array.isArray(userIds) || userIds.length === 0) {
        return screenPatchstackResponse((NextResponse.json({ error: "userIds required" }, { status: 400 })), req, psProtection);
      }
      const result = await prisma.user.updateMany({
        where: { id: { in: userIds }, role: "REPORTER", ...(session.user.tenantId ? { tenantId: session.user.tenantId } : {}) },
        data: { active: true },
      });
      await Promise.all(
        userIds.map((uid) =>
          logAudit({
            action: "user.activate",
            resource: "user",
            resourceId: uid,
            meta: { role: "REPORTER" },
            actor: session.user,
            req,
          }),
        ),
      );
      return screenPatchstackResponse((NextResponse.json({ success: true, activated: result.count })), req, psProtection);
    }

    // ---- KYC + password actions (operate on a ReporterProfile) ----
    const { profileId, note } = body as { profileId?: string; note?: string };
    if (!profileId) return screenPatchstackResponse((NextResponse.json({ error: "profileId required" }, { status: 400 })), req, psProtection);

    const profileOwner = await prisma.reporterProfile.findFirst({
      where: {
        id: profileId,
        ...(session.user.tenantId ? { user: { tenantId: session.user.tenantId } } : {}),
      },
      select: { id: true, userId: true, kycStatus: true },
    });
    if (!profileOwner) {
      return screenPatchstackResponse((NextResponse.json({ error: "Reporter profile not found" }, { status: 404 })), req, psProtection);
    }

    if (action === "verify") {
      const prior = profileOwner;
      await prisma.reporterProfile.update({
        where: { id: profileId },
        data: { kycStatus: "VERIFIED", verifiedAt: new Date() },
      });
      await logAudit({
        action: "kyc.verify",
        resource: "reporterProfile",
        resourceId: profileId,
        meta: { userId: prior.userId, from: prior.kycStatus, to: "VERIFIED" },
        actor: session.user,
        req,
      });
    } else if (action === "reject") {
      const trimmedNote = typeof note === "string" ? note.trim() : "";
      if (!trimmedNote) {
        return screenPatchstackResponse((NextResponse.json({ error: "Rejection reason is required" }, { status: 400 })), req, psProtection);
      }
      const prior = profileOwner;
      await prisma.reporterProfile.update({
        where: { id: profileId },
        data: { kycStatus: "REJECTED", kycRejectionNote: trimmedNote },
      });
      await logAudit({
        action: "kyc.reject",
        resource: "reporterProfile",
        resourceId: profileId,
        meta: { userId: prior.userId, from: prior.kycStatus, to: "REJECTED", note: trimmedNote },
        actor: session.user,
        req,
      });
    } else if (action === "reset-password") {
      const customPassword =
        typeof (body as { customPassword?: unknown }).customPassword === "string"
          ? ((body as { customPassword: string }).customPassword).trim()
          : "";
      const oneTime = (body as { oneTime?: unknown }).oneTime === true;

      if (customPassword && customPassword.length < 8) {
        return screenPatchstackResponse((NextResponse.json(
          { error: "Password must be at least 8 characters" },
          { status: 400 },
        )), req, psProtection);
      }

      const password = customPassword || generateTempPassword();
      await prisma.user.update({
        where: { id: profileOwner.userId },
        data: {
          passwordHash: await hash(password, 12),
          mustChangePassword: oneTime,
          // If the admin is bothering to set a new password they want this
          // account usable - flip it back to active in case it was soft-
          // deleted earlier (the "Deactivate journalist" menu item only
          // sets active:false, it doesn't actually delete the row).
          active: true,
        },
      });
      // Audit the password reset. Never log the actual password (even
      // hashed) - record only that a reset happened, who did it, and
      // whether it was a one-time temp password.
      await logAudit({
        action: "user.password.reset",
        resource: "user",
        resourceId: profileOwner.userId,
        meta: { oneTime, customPassword: !!customPassword, reactivated: true },
        actor: session.user,
        req,
      });
      // `tempPassword` kept for backward-compat with any older caller; the
      // new modal reads `password` (plus the oneTime echo so it can show the
      // right confirmation banner).
      return screenPatchstackResponse((NextResponse.json({ success: true, password, tempPassword: password, oneTime })), req, psProtection);
    } else {
      return screenPatchstackResponse((NextResponse.json({ error: "Invalid action" }, { status: 400 })), req, psProtection);
    }

    return screenPatchstackResponse((NextResponse.json({ success: true })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
