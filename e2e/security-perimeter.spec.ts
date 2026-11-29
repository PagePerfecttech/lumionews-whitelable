import { expect, test } from "playwright/test";

test.describe("Multi-Tenant & Super Admin Security Perimeter", () => {
  test("unauthenticated /superadmin redirects cleanly to /superadmin/login (no redirect loop)", async ({ page }) => {
    await page.goto("/superadmin", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/superadmin\/login$/);
    await expect(page.getByRole("heading", { name: /NewsLinks/i })).toBeVisible();
  });

  test("unauthenticated /n5news/admin routes redirect cleanly to /n5news/admin/login (no loop)", async ({ page }) => {
    for (const target of [
      "/n5news/admin",
      "/n5news/admin/change-password",
      "/n5news/admin/setup-portal",
    ]) {
      await page.goto(target, { waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(/\/n5news\/admin\/login/);
    }
  });

  test("protected Super Admin and Admin APIs reject unauthenticated requests with 401", async ({ request }) => {
    const checks: Array<{ method: "GET" | "POST" | "PUT"; url: string }> = [
      { method: "GET", url: "/api/superadmin/health" },
      { method: "GET", url: "/api/superadmin/tenants" },
      { method: "GET", url: "/api/superadmin/tenants/nonexistent-id" },
      { method: "POST", url: "/api/superadmin/leads/convert" },
      { method: "GET", url: "/api/settings" },
      { method: "POST", url: "/api/settings" },
      { method: "PUT", url: "/api/settings" },
      { method: "POST", url: "/api/admin/r2-test" },
      { method: "GET", url: "/api/admin/subscription" },
      { method: "POST", url: "/api/admin/subscription" },
      { method: "POST", url: "/api/admin/subscription/verify" },
      { method: "POST", url: "/api/admin/domain-verify" },
    ];

    for (const check of checks) {
      const res = await request.fetch(check.url, { method: check.method });
      expect(
        res.status(),
        `${check.method} ${check.url} returned ${res.status()} instead of 401`,
      ).toBe(401);
    }
  });

  test("Super Admin login validates empty form before calling server", async ({ page }) => {
    await page.goto("/superadmin/login", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Unlock Super Admin Console|Sign In|Access|Login/i }).click();
    await expect(page).toHaveURL(/\/superadmin\/login/);
  });
});
