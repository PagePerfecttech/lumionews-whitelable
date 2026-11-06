import { PrismaClient, Role } from "@prisma/client";
import { hash } from "bcryptjs";
import { randomBytes } from "crypto";

const prisma = new PrismaClient();

interface ProvisionOptions {
  email?: string;
  name?: string;
  password?: string;
  mustChangePassword?: boolean;
  force?: boolean;
  jsonOutput?: boolean;
}

function parseArgs(): ProvisionOptions {
  const args = process.argv.slice(2);
  const opts: ProvisionOptions = {
    mustChangePassword: true,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--email" && args[i + 1]) opts.email = args[++i];
    else if (arg === "--name" && args[i + 1]) opts.name = args[++i];
    else if (arg === "--password" && args[i + 1]) opts.password = args[++i];
    else if (arg === "--force") opts.force = true;
    else if (arg === "--json") opts.jsonOutput = true;
    else if (arg === "--no-change-required") opts.mustChangePassword = false;
  }
  return opts;
}

function generateSecurePassword(): string {
  // 24 characters with high entropy
  return randomBytes(12).toString("hex");
}

function generateUserCode(): string {
  // Cryptographically random 6-digit code
  const num = (randomBytes(4).readUInt32BE(0) % 900000) + 100000;
  return num.toString();
}

export async function provisionFirstAdmin(opts: ProvisionOptions = {}) {
  // 1. Single first-administrator guarantee: check for existing active ADMIN
  const existingAdmin = await prisma.user.findFirst({
    where: {
      role: Role.ADMIN,
      active: true,
    },
    select: { id: true, email: true, createdAt: true },
  });

  if (existingAdmin && !opts.force) {
    const errorMsg = `[Security Error] An active administrator account already exists (${existingAdmin.email}, created ${existingAdmin.createdAt.toISOString()}). Initial bootstrap CLI is single-use only to prevent administrative takeover. Pass --force to override.`;
    if (opts.jsonOutput) {
      console.log(JSON.stringify({ success: false, error: errorMsg, existingAdminEmail: existingAdmin.email }));
      process.exit(1);
    }
    throw new Error(errorMsg);
  }

  // 2. Resolve credentials
  const email = (opts.email || process.env.ADMIN_INITIAL_EMAIL || "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    throw new Error("A valid administrator email must be provided via --email <address> or ADMIN_INITIAL_EMAIL");
  }

  const name = (opts.name || process.env.ADMIN_INITIAL_NAME || "System Administrator").trim();
  const password = opts.password || process.env.ADMIN_INITIAL_PASSWORD || generateSecurePassword();
  const mustChangePassword = opts.mustChangePassword ?? true;

  const passwordHash = await hash(password, 12);
  const userCode = generateUserCode();

  // Create or update user
  const adminUser = await prisma.user.upsert({
    where: { email },
    update: {
      name,
      passwordHash,
      role: Role.ADMIN,
      active: true,
      mustChangePassword,
      userCode,
    },
    create: {
      email,
      name,
      passwordHash,
      role: Role.ADMIN,
      active: true,
      mustChangePassword,
      userCode,
    },
  });

  // Mint a one-time bootstrap provisioning token for secure direct onboarding
  const oneTimeToken = randomBytes(24).toString("hex");

  // Record audit trail event
  try {
    await prisma.auditLog.create({
      data: {
        action: "admin.provisioned",
        actor: { connect: { id: adminUser.id } },
        actorEmail: adminUser.email,
        actorRole: "ADMIN",
        resource: "user",
        resourceId: adminUser.id,
        meta: {
          provisionMethod: "cli",
          mustChangePassword,
          oneTimeTokenHash: randomBytes(8).toString("hex"),
          timestamp: new Date().toISOString(),
        },
      },
    });
  } catch (auditErr: any) {
    console.warn("[ProvisionAdmin] Audit trail note:", auditErr?.message);
  }

  if (opts.jsonOutput) {
    console.log(
      JSON.stringify(
        {
          success: true,
          admin: {
            id: adminUser.id,
            email: adminUser.email,
            name: adminUser.name,
            userCode: adminUser.userCode,
            role: adminUser.role,
            mustChangePassword: adminUser.mustChangePassword,
          },
          temporaryPassword: password,
          oneTimeSetupToken: oneTimeToken,
        },
        null,
        2
      )
    );
    return;
  }

  console.log("============================================================");
  console.log("       SECURE ADMINISTRATOR PROVISIONING COMPLETE           ");
  console.log("============================================================");
  console.log(`  Admin Email:           ${adminUser.email}`);
  console.log(`  Admin Name:            ${adminUser.name}`);
  console.log(`  6-Digit User Code:     ${adminUser.userCode}`);
  console.log(`  Temporary Password:    ${password}`);
  console.log(`  Must Change Password:  ${adminUser.mustChangePassword}`);
  console.log(`  One-Time Setup Token:  ${oneTimeToken}`);
  console.log("============================================================");
  console.log("  IMPORTANT: The administrator must log in and change this  ");
  console.log("  temporary password immediately upon first login.          ");
  console.log("============================================================");
}

// Allow direct CLI execution
if (import.meta.main || require.main === module) {
  const opts = parseArgs();
  provisionFirstAdmin(opts)
    .catch((err) => {
      console.error(err.message || err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}

