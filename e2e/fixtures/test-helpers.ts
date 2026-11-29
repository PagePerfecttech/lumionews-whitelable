import { expect, type Page } from "playwright/test";

export interface ErrorMonitor {
  consoleErrors: string[];
  pageErrors: string[];
  serverErrors: { url: string; status: number }[];
  assertClean: () => void;
}

/**
 * Attaches listeners to capture uncaught exceptions, console errors,
 * and unexpected 5xx server responses during a test.
 */
export function attachErrorMonitor(page: Page, allowStatuses: number[] = []): ErrorMonitor {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const serverErrors: { url: string; status: number }[] = [];

  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      // Ignore intentional 401/403 network console messages from negative auth tests
      if (text.includes("Failed to load resource") && allowStatuses.length > 0) return;
      consoleErrors.push(text);
    }
  });

  page.on("response", (res) => {
    const status = res.status();
    if (status >= 500 && !allowStatuses.includes(status)) {
      serverErrors.push({ url: res.url(), status });
    }
  });

  return {
    consoleErrors,
    pageErrors,
    serverErrors,
    assertClean() {
      expect(pageErrors, `Uncaught page errors: ${pageErrors.join("; ")}`).toEqual([]);
      expect(serverErrors, `Unexpected 5xx responses: ${JSON.stringify(serverErrors)}`).toEqual([]);
      expect(consoleErrors, `Console errors: ${consoleErrors.join("; ")}`).toEqual([]);
    },
  };
}

/**
 * Verifies the rendered document has no horizontal overflow and no empty body.
 */
export async function expectHealthyViewport(page: Page) {
  const metrics = await page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    return {
      textLength: (body?.innerText || "").trim().length,
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
    };
  });
  expect(metrics.textLength).toBeGreaterThan(20);
  expect(
    metrics.scrollWidth,
    `Horizontal overflow detected: scrollWidth=${metrics.scrollWidth} > clientWidth=${metrics.clientWidth}`,
  ).toBeLessThanOrEqual(metrics.clientWidth + 2);
}

/**
 * Logs into the Super Admin console using env credentials.
 */
export async function loginSuperAdmin(page: Page, email: string, password: string) {
  await page.goto("/superadmin/login", { waitUntil: "domcontentloaded" });
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await Promise.all([
    page.waitForURL(/\/superadmin$/, { waitUntil: "domcontentloaded", timeout: 25_000 }),
    page.getByRole("button", { name: /Unlock Super Admin Console|Sign In|Access|Login/i }).click(),
  ]);
  await expect(page.getByText(/NewsLinks/i).first()).toBeVisible();
}
