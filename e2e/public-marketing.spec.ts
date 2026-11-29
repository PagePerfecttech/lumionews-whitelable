import { expect, test } from "playwright/test";
import { attachErrorMonitor, expectHealthyViewport } from "./fixtures/test-helpers";

const PUBLIC_PAGES = [
  { path: "/", titleMatch: /NewsLinks|Lumio/i },
  { path: "/pricing", titleMatch: /Pricing|NewsLinks/i },
  { path: "/contact", titleMatch: /Contact|NewsLinks/i },
  { path: "/terms", titleMatch: /Terms/i },
  { path: "/privacy", titleMatch: /Privacy/i },
  { path: "/refund-policy", titleMatch: /Refund/i },
  { path: "/shipping-policy", titleMatch: /Shipping/i },
];

test.describe("Public Marketing, Legal & Tenant Storefront", () => {
  for (const item of PUBLIC_PAGES) {
    test(`renders ${item.path} without runtime errors or horizontal overflow`, async ({ page }) => {
      const monitor = attachErrorMonitor(page);
      const response = await page.goto(item.path, { waitUntil: "domcontentloaded" });

      expect(response).not.toBeNull();
      expect(response!.status()).toBeLessThan(400);
      await expect(page).toHaveTitle(item.titleMatch);
      await expectHealthyViewport(page);
      monitor.assertClean();
    });
  }

  test("renders tenant public newsroom (/n5news) isolated without cross-tenant crash", async ({ page }) => {
    const monitor = attachErrorMonitor(page);
    const response = await page.goto("/n5news", { waitUntil: "domcontentloaded" });

    expect(response).not.toBeNull();
    expect(response!.status()).toBeLessThan(400);
    await expectHealthyViewport(page);
    monitor.assertClean();
  });
});
