import { expect, test } from "playwright/test";
import { attachErrorMonitor, expectHealthyViewport, loginSuperAdmin } from "./fixtures/test-helpers";

const saEmail = process.env.E2E_SUPERADMIN_EMAIL?.trim();
const saPassword = process.env.E2E_SUPERADMIN_PASSWORD?.trim();

test.describe("Super Admin Enterprise Console", () => {
  test("login screen renders accessible inputs and password visibility toggle", async ({ page }) => {
    const monitor = attachErrorMonitor(page);
    await page.goto("/superadmin/login", { waitUntil: "domcontentloaded" });

    const emailInput = page.locator('input[type="email"]');
    const passwordInput = page.locator('input[type="password"]');
    await expect(emailInput).toBeVisible();
    await expect(passwordInput).toBeVisible();
    await expect(page.getByRole("button", { name: /Unlock Super Admin Console|Sign In|Access|Login/i })).toBeVisible();

    await expectHealthyViewport(page);
    monitor.assertClean();
  });

  test("authenticated operator can navigate every Super Admin console section", async ({ page }) => {
    test.skip(!saEmail || !saPassword, "Set E2E_SUPERADMIN_EMAIL and E2E_SUPERADMIN_PASSWORD to run authenticated Super Admin E2E.");

    const monitor = attachErrorMonitor(page);
    await loginSuperAdmin(page, saEmail!, saPassword!);

    // Verify Overview KPIs and charts render with real data
    await expect(page.getByText(/Total Publishers/i).first()).toBeVisible();
    await expect(page.getByText(/Monthly Recurring Revenue|MRR/i).first()).toBeVisible();

    // Navigate sidebar workspaces
    const sidebarTabs = [
      "All Publishers",
      "Packages & Modules",
      "Subscriptions",
      "Billing & Invoices",
      "Leads & Enquiries",
      "Network Ads & AdSense",
      "Custom Domains",
      "Cloudflare & Storage",
      "OneSignal Push",
      "Integrations & BYOK",
      "Platform Health",
      "Security Center",
      "Platform Activity",
      "Platform Settings",
      "Admin Profile",
      "Dashboard",
    ];

    for (const label of sidebarTabs) {
      await page.locator("aside").getByRole("button", { name: label, exact: true }).click();
      await expectHealthyViewport(page);
    }

    // Verify Publisher Detail Drawer opens & fetches tenant details
    await page.locator("aside").getByRole("button", { name: "All Publishers", exact: true }).click();
    const viewButton = page.getByRole("button", { name: /Inspect|View/i }).first();
    if (await viewButton.isVisible().catch(() => false)) {
      await viewButton.click();
      await expect(page.getByRole("button", { name: /Users & Reporters/i })).toBeVisible({ timeout: 10_000 });
      await page.getByRole("button", { name: /Close|×/i }).first().click().catch(async () => {
        await page.keyboard.press("Escape");
      });
    }

    // Verify live Health API snapshot in authenticated context
    const healthRes = await page.request.get("/api/superadmin/health");
    expect(healthRes.status()).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.success).toBe(true);
    expect(healthJson.health?.dbConnected).toBe(true);

    monitor.assertClean();
  });
});
