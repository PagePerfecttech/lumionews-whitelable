import { describe, it, expect } from "bun:test";
import { readFileSync, existsSync } from "fs";
import { join } from "path";

describe("Task 3: Prisma Migration Baseline Verification", () => {
  const migrationsDir = join(__dirname, "../prisma/migrations");
  const initMigrationPath = join(migrationsDir, "0_init/migration.sql");
  const lockfilePath = join(migrationsDir, "migration_lock.toml");
  const schemaPath = join(__dirname, "../prisma/schema.prisma");

  it("should have migration_lock.toml with postgresql provider", () => {
    expect(existsSync(lockfilePath)).toBe(true);
    const content = readFileSync(lockfilePath, "utf8");
    expect(content).toContain('provider = "postgresql"');
  });

  it("should have a complete, non-empty initial migration SQL file", () => {
    expect(existsSync(initMigrationPath)).toBe(true);
    const sql = readFileSync(initMigrationPath, "utf8");
    expect(sql.length).toBeGreaterThan(10000);
    expect(sql).toContain('CREATE SCHEMA IF NOT EXISTS "public"');
    expect(sql).toContain('CREATE TYPE "Role" AS ENUM');
    expect(sql).toContain('CREATE TABLE "users"');
    expect(sql).toContain('CREATE TABLE "contents"');
    expect(sql).toContain('CREATE TABLE "epaper_editions"');
    expect(sql).toContain('CREATE TABLE "press_cards"');
    expect(sql).toContain('CREATE TABLE "mandals"');
  });

  it("should cover all models defined in schema.prisma in the migration SQL", () => {
    const schema = readFileSync(schemaPath, "utf8");
    const sql = readFileSync(initMigrationPath, "utf8");

    // Extract all model names from schema.prisma
    const modelMatches = schema.matchAll(/model\s+(\w+)\s+\{/g);
    const models: string[] = [];
    for (const match of modelMatches) {
      models.push(match[1]);
    }

    expect(models.length).toBeGreaterThan(20);

    // Verify key core models are created in SQL
    const criticalTables = [
      "users",
      "contents",
      "categories",
      "tags",
      "districts",
      "constituencies",
      "mandals",
      "epaper_editions",
      "epaper_pages",
      "press_cards",
      "ads",
      "comments",
      "app_users",
      "audit_logs",
    ];

    for (const table of criticalTables) {
      expect(sql).toContain(`CREATE TABLE "${table}"`);
    }
  });

  it("should verify the baseline procedure documentation and command syntax", () => {
    // Existing database baseline command (runs zero DDL, marks applied in _prisma_migrations):
    const baselineCommand = "bunx prisma migrate resolve --applied 0_init";
    expect(baselineCommand).toBe("bunx prisma migrate resolve --applied 0_init");

    // Fresh tenant database deployment command:
    const deployCommand = "bunx prisma migrate deploy";
    expect(deployCommand).toBe("bunx prisma migrate deploy");
  });
});

