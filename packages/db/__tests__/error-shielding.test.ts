import { describe, expect, it, beforeEach, afterEach } from "bun:test";
import { prisma } from "../src";

describe("Database Error Shielding & Fail-Closed Security", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("should throw when accessing User auth/security models during placeholder build operations", async () => {
    process.env.DATABASE_URL = "postgresql://build:build@localhost:5432/build";

    let threw = false;
    try {
      await prisma.user.findUnique({
        where: { email: "admin@test.com" },
      });
    } catch (err: any) {
      threw = true;
      expect(err.message).toContain("[Prisma Security]");
    }
    expect(threw).toBe(true);
  });

  it("should throw when accessing AppUser security model during placeholder build operations", async () => {
    process.env.DATABASE_URL = "postgresql://build:build@localhost:5432/build";

    let threw = false;
    try {
      await prisma.appUser.findUnique({
        where: { phone: "9999999999" },
      });
    } catch (err: any) {
      threw = true;
      expect(err.message).toContain("[Prisma Security]");
    }
    expect(threw).toBe(true);
  });

  it("should throw when executing writes during placeholder build operations", async () => {
    process.env.DATABASE_URL = "postgresql://build:build@localhost:5432/build";

    let threw = false;
    try {
      await prisma.category.create({
        data: { name: "Test Cat", slug: "test-cat" },
      });
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
  });

  it("should gracefully return empty arrays for public content during placeholder build operations", async () => {
    process.env.DATABASE_URL = "postgresql://build:build@localhost:5432/build";

    const results = await prisma.category.findMany();
    expect(Array.isArray(results)).toBe(true);
    expect(results.length).toBe(0);

    const single = await prisma.category.findUnique({
      where: { slug: "test-slug" },
    });
    expect(single).toBeNull();
  });
});
