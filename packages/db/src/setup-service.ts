import { prisma } from "./index";
import bcrypt from "bcryptjs";
import { BASELINE_MIGRATION_SQL } from "./baseline-sql";
import { seedConstituencies } from "./constituency-data";

export interface SetupStatus {
  databaseConnected: boolean;
  tablesExist: boolean;
  hasAdmin: boolean;
  setupComplete: boolean;
  databaseHost?: string;
  adminCount?: number;
  error?: string;
}

export interface SetupParams {
  name: string;
  email: string;
  password: string;
  siteTitle: string;
  siteTitleLocal?: string;
  brandColor?: string;
  logoUrl?: string;
}

/**
 * Parses DATABASE_URL safely to extract host for UI status display without leaking credentials.
 */
function extractDatabaseHost(): string {
  try {
    const raw = process.env.DATABASE_URL || "";
    if (!raw) return "Not configured";
    const url = new URL(raw);
    return `${url.hostname}${url.pathname}`;
  } catch {
    return "Custom PostgreSQL";
  }
}

/**
 * Checks the database connection and determines whether the system has been initialized.
 */
export async function getSetupStatus(): Promise<SetupStatus> {
  const host = extractDatabaseHost();
  try {
    // 1. Test database connectivity and check if the User table exists
    const tables: any[] = await prisma.$queryRaw`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
        AND table_name = 'User'
      LIMIT 1;
    `;

    const tablesExist = tables.length > 0;

    if (!tablesExist) {
      return {
        databaseConnected: true,
        tablesExist: false,
        hasAdmin: false,
        setupComplete: false,
        databaseHost: host,
        adminCount: 0,
      };
    }

    // 2. Check if an active administrator account exists
    const adminCount = await prisma.user.count({
      where: {
        role: "ADMIN", active: true,
      },
    });

    const hasAdmin = adminCount > 0;

    return {
      databaseConnected: true,
      tablesExist: true,
      hasAdmin,
      setupComplete: hasAdmin,
      databaseHost: host,
      adminCount,
    };
  } catch (err: any) {
    console.error("[SetupService] Connection check failed:", err.message);
    return {
      databaseConnected: false,
      tablesExist: false,
      hasAdmin: false,
      setupComplete: false,
      databaseHost: host,
      error: err?.message || "Failed to connect to database",
    };
  }
}

/**
 * Applies the baseline 0_init schema (all 54 tables, 18 enums, foreign keys, indexes).
 */
export async function applyBaselineSchema(): Promise<{ statementsExecuted: number }> {
  // Strip comments and split by semicolon
  const cleanSql = BASELINE_MIGRATION_SQL.replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  const statements = cleanSql
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  let executed = 0;
  for (const statement of statements) {
    try {
      await prisma.$executeRawUnsafe(statement);
      executed++;
    } catch (e: any) {
      // Ignore if type or schema already exists
      const msg = e.message || "";
      if (
        msg.includes("already exists") ||
        msg.includes("duplicate_object") ||
        msg.includes("duplicate_table")
      ) {
        executed++;
        continue;
      }
      console.error("[SetupService] Statement error:", statement.slice(0, 100), e.message);
      throw e;
    }
  }

  // Register 0_init in _prisma_migrations so Prisma CLI recognizes it as applied
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
        "id" VARCHAR(36) PRIMARY KEY,
        "checksum" VARCHAR(64) NOT NULL,
        "finished_at" TIMESTAMPTZ,
        "migration_name" VARCHAR(255) NOT NULL,
        "logs" TEXT,
        "rolled_back_at" TIMESTAMPTZ,
        "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "applied_steps_count" INTEGER NOT NULL DEFAULT 1
      );
    `);

    await prisma.$executeRawUnsafe(`
      INSERT INTO "_prisma_migrations" ("id", "checksum", "finished_at", "migration_name", "applied_steps_count")
      VALUES (
        '00000000-0000-0000-0000-000000000001',
        'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        now(),
        '0_init',
        1
      )
      ON CONFLICT ("id") DO NOTHING;
    `);
  } catch (e) {
    console.warn("[SetupService] Notice: _prisma_migrations tracking skipped:", (e as Error).message);
  }

  return { statementsExecuted: executed };
}

/**
 * Seeds initial metadata: editorial categories, tags, districts, and navigation menus.
 */
export async function seedInitialMetadata() {
  // 1. Categories
  const categories = [
    { name: "రాజకీయాలు", nameEn: "Politics", slug: "politics", color: "#FF2C2C", sortOrder: 1 },
    { name: "నేరాలు", nameEn: "Crime", slug: "crime", color: "#7C3AED", sortOrder: 2 },
    { name: "క్రీడలు", nameEn: "Sports", slug: "sports", color: "#16A34A", sortOrder: 3 },
    { name: "బిజినెస్", nameEn: "Business", slug: "business", color: "#2563EB", sortOrder: 4 },
    { name: "సినిమా", nameEn: "Entertainment", slug: "entertainment", color: "#DB2777", sortOrder: 5 },
    { name: "విద్య", nameEn: "Education", slug: "education", color: "#0891B2", sortOrder: 6 },
    { name: "వ్యవసాయం", nameEn: "Agriculture", slug: "agriculture", color: "#65A30D", sortOrder: 7 },
    { name: "జిల్లా వార్తలు", nameEn: "District News", slug: "district-news", color: "#EA580C", sortOrder: 8 },
    { name: "జాతీయం", nameEn: "National", slug: "national", color: "#4F46E5", sortOrder: 9 },
    { name: "అంతర్జాతీయం", nameEn: "International", slug: "international", color: "#0D9488", sortOrder: 10 },
    { name: "టెక్నాలజీ", nameEn: "Technology", slug: "technology", color: "#6366F1", sortOrder: 11 },
    { name: "ఆరోగ్యం", nameEn: "Health", slug: "health", color: "#EC4899", sortOrder: 12 },
    { name: "భక్తి", nameEn: "Devotional", slug: "devotional", color: "#F59E0B", sortOrder: 13 },
    { name: "రాశి ఫలాలు", nameEn: "Horoscope", slug: "rasi-phalalu", color: "#8B5CF6", sortOrder: 14 },
    { name: "ఉద్యోగాలు", nameEn: "Jobs", slug: "jobs", color: "#14B8A6", sortOrder: 15 },
  ];

  for (const cat of categories) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: cat,
      create: cat,
    });
  }

  // 2. Tags
  const tags = ["AP", "Telangana", "Kurnool", "Anantapur", "Kadapa", "Chittoor", "Hyderabad", "Breaking"];
  for (const name of tags) {
    const slug = name.toLowerCase().replace(/\s+/g, "-");
    await prisma.tag.upsert({
      where: { slug },
      update: {},
      create: { name, slug },
    });
  }

  // 3. Districts
  const districts = [
    { name: "కర్నూలు", nameEn: "Kurnool", slug: "kurnool" },
    { name: "అనంతపురం", nameEn: "Anantapur", slug: "anantapur" },
    { name: "వైఎస్సార్ కడప", nameEn: "YSR Kadapa", slug: "kadapa" },
    { name: "చిత్తూరు", nameEn: "Chittoor", slug: "chittoor" },
    { name: "హైదరాబాద్", nameEn: "Hyderabad", slug: "hyderabad" },
  ];

  for (const d of districts) {
    await prisma.district.upsert({
      where: { slug: d.slug },
      update: { name: d.name, nameEn: d.nameEn },
      create: { name: d.name, nameEn: d.nameEn, slug: d.slug },
    });
  }

  // 4. Navigation Menus (Header, Footer, Mobile)
  const defaultHeaderItems = [
    { label: "హోమ్", href: "/" },
    { label: "రాజకీయాలు", href: "/category/politics" },
    { label: "సినిమా", href: "/category/entertainment" },
    { label: "క్రీడలు", href: "/category/sports" },
    { label: "బిజినెస్", href: "/category/business" },
    { label: "ఈ-పేపర్", href: "/epaper" },
  ];

  await prisma.menu.upsert({
    where: { location: "HEADER" },
    update: { items: defaultHeaderItems as any, isPublished: true },
    create: { location: "HEADER", name: "Header Menu", items: defaultHeaderItems as any, isPublished: true },
  });

  await prisma.menu.upsert({
    where: { location: "FOOTER" },
    update: { isPublished: true },
    create: { location: "FOOTER", name: "Footer Menu", items: [] as any, isPublished: true },
  });
}

/**
 * Completes system initialization, provisions the first administrator, and saves branding.
 * Strictly blocked if an administrator account already exists.
 */
export async function completeSetup(params: SetupParams) {
  // Security Guard: Never allow completeSetup if an admin already exists
  const status = await getSetupStatus();
  if (status.hasAdmin) {
    throw new Error("SETUP_ALREADY_COMPLETED: An administrator account already exists. Setup is locked.");
  }

  // 1. If tables don't exist yet, apply baseline migration
  if (!status.tablesExist) {
    await applyBaselineSchema();
  }

  // 2. Seed initial categories and menus
  await seedInitialMetadata();

  // 3. Create the master Administrator account
  const email = params.email.trim().toLowerCase();
  const name = params.name.trim();
  const hashedPassword = await bcrypt.hash(params.password, 12);
  const userCode = Math.floor(100000 + Math.random() * 900000).toString();

  const admin = await prisma.user.create({
    data: {
      email,
      name,
      passwordHash: hashedPassword,
      role: "ADMIN", active: true,
      userCode,
      mustChangePassword: false, // The user chose this password in the wizard
    },
  });

  // 4. Save initial publication branding to SiteSetting
  const siteTitle = params.siteTitle.trim() || "LumioNews";
  const siteTitleLocal = params.siteTitleLocal?.trim() || siteTitle;
  const brandColor = params.brandColor?.trim() || "#C41E3A";
  const logoUrl = params.logoUrl?.trim() || "";

  const settingsToUpsert = [
    { key: "site_title", value: siteTitle, description: "Publication display name" },
    { key: "site_title_local", value: siteTitleLocal, description: "Publication native name" },
    { key: "brand_color", value: brandColor, description: "Primary brand color" },
    { key: "logo_url", value: logoUrl, description: "Publication logo URL" },
    { key: "developer_name", value: "LumioVex", description: "Agency or developer credit" },
    { key: "developer_url", value: "https://lumiovex.com", description: "Agency or developer website" },
    { key: "setup_completed_at", value: new Date().toISOString(), description: "Setup completion timestamp" },
  ];

  for (const s of settingsToUpsert) {
    await prisma.siteConfig.upsert({
      where: { key: s.key },
      create: s,
      update: { value: s.value },
    });
  }

  // 5. Record AuditLog entry
  await prisma.auditLog.create({
    data: {
      actorId: admin.id,
      actorEmail: admin.email,
      actorRole: "ADMIN",
      action: "system.setup",
      resource: "system",
      resourceId: "setup",
      meta: {
        siteTitle,
        adminEmail: admin.email,
        timestamp: new Date().toISOString(),
      },
    },
  });

  return {
    success: true,
    adminEmail: admin.email,
    adminName: admin.name,
    siteTitle,
  };
}
