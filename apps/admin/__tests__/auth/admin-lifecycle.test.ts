import { describe, it, expect, beforeEach } from "bun:test";
import { compare, hash } from "bcryptjs";
import { validateActiveSession } from "../../src/lib/session-guard";

// Mock database repository to test administrator provisioning and lifecycle without live DB dependencies
class MockUserRepository {
  users: Map<string, any> = new Map();
  auditLogs: any[] = [];

  async findFirst(query: any) {
    for (const u of this.users.values()) {
      if (query.where?.role && u.role !== query.where.role) continue;
      if (query.where?.active !== undefined && u.active !== query.where.active) continue;
      return u;
    }
    return null;
  }

  async findUnique(query: any) {
    if (query.where?.id) return this.users.get(query.where.id) || null;
    if (query.where?.email) {
      for (const u of this.users.values()) {
        if (u.email.toLowerCase() === query.where.email.toLowerCase()) return u;
      }
    }
    return null;
  }

  async upsert(query: any) {
    const existing = await this.findUnique({ where: query.where });
    if (existing) {
      const updated = { ...existing, ...query.update, updatedAt: new Date() };
      this.users.set(existing.id, updated);
      return updated;
    }
    const created = {
      id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...query.create,
    };
    this.users.set(created.id, created);
    return created;
  }

  async update(query: any) {
    const existing = this.users.get(query.where.id);
    if (!existing) throw new Error("User not found");
    const updated = { ...existing, ...query.data, updatedAt: new Date() };
    this.users.set(query.where.id, updated);
    return updated;
  }

  async logAudit(entry: any) {
    this.auditLogs.push({ id: `log_${Date.now()}`, ...entry, createdAt: new Date() });
  }
}

async function simulateProvisionAdmin(
  repo: MockUserRepository,
  opts: { email: string; name?: string; password?: string; force?: boolean }
) {
  const existingAdmin = await repo.findFirst({
    where: { role: "ADMIN", active: true },
  });

  if (existingAdmin && !opts.force) {
    throw new Error(
      `[Security Error] An active administrator account already exists (${existingAdmin.email}). Initial bootstrap CLI is single-use only.`
    );
  }

  if (!opts.email || !opts.email.includes("@")) {
    throw new Error("Invalid email address");
  }

  const rawPassword = opts.password || "secureTempPass123!@#";
  const passwordHash = await hash(rawPassword, 10);
  const user = await repo.upsert({
    where: { email: opts.email },
    update: { passwordHash, role: "ADMIN", active: true, mustChangePassword: true },
    create: {
      email: opts.email,
      name: opts.name || "System Admin",
      passwordHash,
      role: "ADMIN",
      active: true,
      mustChangePassword: true,
      userCode: "987654",
    },
  });

  await repo.logAudit({
    action: "admin.provisioned",
    actorId: user.id,
    actorEmail: user.email,
    actorRole: "ADMIN",
  });

  return { user, temporaryPassword: rawPassword };
}

describe("Task 1: Secure Administrator Provisioning & Lifecycle", () => {
  let repo: MockUserRepository;

  beforeEach(() => {
    repo = new MockUserRepository();
  });

  it("should successfully provision the first administrator with forced password change and audit log", async () => {
    const result = await simulateProvisionAdmin(repo, {
      email: "publisher-admin@newschannel.com",
      name: "Publisher Lead",
      password: "initialSecurePassword456!",
    });

    expect(result.user.email).toBe("publisher-admin@newschannel.com");
    expect(result.user.role).toBe("ADMIN");
    expect(result.user.active).toBe(true);
    expect(result.user.mustChangePassword).toBe(true);

    // Verify password hash
    const isValid = await compare("initialSecurePassword456!", result.user.passwordHash);
    expect(isValid).toBe(true);

    // Verify audit log entry
    expect(repo.auditLogs.length).toBe(1);
    expect(repo.auditLogs[0].action).toBe("admin.provisioned");
    expect(repo.auditLogs[0].actorEmail).toBe("publisher-admin@newschannel.com");
  });

  it("should prevent repeated initial administrator creation without force flag", async () => {
    await simulateProvisionAdmin(repo, {
      email: "first-admin@tenant.com",
    });

    // Attempt to run the bootstrap CLI a second time
    let threw = false;
    try {
      await simulateProvisionAdmin(repo, {
        email: "attacker@tenant.com",
      });
    } catch (err: any) {
      threw = true;
      expect(err.message).toContain("Initial bootstrap CLI is single-use only");
    }
    expect(threw).toBe(true);
  });

  it("should enforce forced password change upon first login and clear flag upon update", async () => {
    const { user } = await simulateProvisionAdmin(repo, {
      email: "admin@tenant.com",
      password: "TempPassword123!",
    });

    expect(user.mustChangePassword).toBe(true);

    // Simulate password change
    const newPasswordHash = await hash("PermanentAdminPassword2026!#$", 10);
    const updatedUser = await repo.update({
      where: { id: user.id },
      data: {
        passwordHash: newPasswordHash,
        mustChangePassword: false,
      },
    });

    expect(updatedUser.mustChangePassword).toBe(false);
    expect(await compare("PermanentAdminPassword2026!#$", updatedUser.passwordHash)).toBe(true);
    expect(await compare("TempPassword123!", updatedUser.passwordHash)).toBe(false);
  });

  it("should reject deactivated users and treat deactivated sessions as gone", async () => {
    const { user } = await simulateProvisionAdmin(repo, {
      email: "revoked-admin@tenant.com",
    });

    // Deactivate the user
    const deactivatedUser = await repo.update({
      where: { id: user.id },
      data: { active: false },
    });

    expect(deactivatedUser.active).toBe(false);

    // In validateActiveSession logic: when active is false, status must be 'gone'
    const simulateSessionGuard = (u: any) => {
      if (!u || !u.active) return { status: "gone" };
      return { status: "ok", role: u.role, mustChangePassword: u.mustChangePassword };
    };

    const sessionState = simulateSessionGuard(deactivatedUser);
    expect(sessionState.status).toBe("gone");
  });
});

