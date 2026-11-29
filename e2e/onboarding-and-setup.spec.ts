import { expect, test } from "playwright/test";
import { attachErrorMonitor, expectHealthyViewport } from "./fixtures/test-helpers";

test.describe("Publisher Onboarding, Pricing & Registration Guards", () => {
  test("pricing page renders subscription plans and CTAs", async ({ page }) => {
    const monitor = attachErrorMonitor(page);
    await page.goto("/pricing", { waitUntil: "domcontentloaded" });

    await expect(page.getByText(/Basic|Starter/i).first()).toBeVisible();
    await expect(page.getByText(/Pro|Growth/i).first()).toBeVisible();
    await expectHealthyViewport(page);
    monitor.assertClean();
  });

  test("contact page renders enquiry inputs", async ({ page }) => {
    const monitor = attachErrorMonitor(page);
    await page.goto("/contact", { waitUntil: "domcontentloaded" });

    await expect(page.locator("form").first()).toBeVisible();
    await expectHealthyViewport(page);
    monitor.assertClean();
  });

  test("SaaS registration rejects duplicate slug cleanly instead of 500 or cross-tenant overwrite", async ({ request }) => {
    const res = await request.post("/api/saas/register", {
      data: {
        publicationName: "Duplicate Test News",
        slug: "n5news",
        ownerName: "QA Probe",
        email: `qa-dup-${Date.now()}@example.com`,
        phone: "9999999999",
        planId: "basic",
      },
    });

    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
    const body = await res.json().catch(() => ({}));
    expect(String(body.error || body.message || "")).toMatch(/taken|exists|duplicate|already|slug|reserved/i);
  });
});
