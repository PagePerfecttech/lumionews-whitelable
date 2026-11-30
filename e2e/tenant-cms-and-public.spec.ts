import { expect, test } from "playwright/test";

test.describe("Tenant Public Website & CMS Perimeter", () => {
  test("tenant public routes render without 500 errors", async ({ page }) => {
    for (const path of [
      "/acps",
      "/acps/breaking-news",
      "/acps/gallery",
      "/acps/videos",
      "/acps/live-tv",
      "/acps/polls",
      "/acps/advertise",
      "/acps/latest-news-list",
    ]) {
      const res = await page.goto(path, { waitUntil: "domcontentloaded" });
      expect(res?.status(), `Route ${path} returned ${res?.status()}`).toBeLessThan(500);
    }
  });

  test("unauthenticated Phase 2 tenant admin routes redirect cleanly to tenant login", async ({ page }) => {
    for (const path of [
      "/acps/admin",
      "/acps/admin/analytics",
      "/acps/admin/assignments",
      "/acps/admin/push",
    ]) {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(/\/acps\/admin\/login/);
    }
  });

  test("protected tenant CMS APIs reject unauthenticated requests with 401", async ({ request }) => {
    const checks: Array<{ method: "GET" | "POST" | "PATCH"; url: string }> = [
      { method: "GET", url: "/api/admin/push" },
      { method: "POST", url: "/api/admin/push" },
      { method: "GET", url: "/api/content/nonexistent/revisions" },
      { method: "GET", url: "/api/users" },
      { method: "POST", url: "/api/categories" },
    ];

    for (const check of checks) {
      const res = await request.fetch(check.url, { method: check.method });
      expect(
        res.status(),
        `${check.method} ${check.url} returned ${res.status()} instead of 401`,
      ).toBe(401);
    }
  });

  test("client-spoofed x-tenant-slug headers are stripped by middleware", async ({ request }) => {
    const res = await request.get("/api/config", {
      headers: {
        "x-tenant-slug": "nonexistent-spoof-tenant",
        "x-tenant-id": "spoofed_id",
      },
    });
    expect(res.status()).toBe(200);
  });
});
