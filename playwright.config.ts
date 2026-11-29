import { defineConfig, devices } from "playwright/test";
import fs from "node:fs";
import { chromium } from "playwright";

const baseURL = process.env.E2E_BASE_URL || "https://newslinks.in";
const useBundledChromium =
  Boolean(process.env.CI) || fs.existsSync(chromium.executablePath());
const localChannel = useBundledChromium ? undefined : "chrome";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 1,
  workers: process.env.CI ? 2 : 3,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "playwright-report" }],
  ],
  use: {
    baseURL,
    ignoreHTTPSErrors: process.env.E2E_IGNORE_HTTPS_ERRORS === "1",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    actionTimeout: 12_000,
    navigationTimeout: 25_000,
  },
  projects: [
    {
      name: "desktop-chrome",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        ...(localChannel ? { channel: localChannel } : {}),
      },
    },
    {
      name: "mobile-chrome",
      testMatch: /.*(public-marketing|security-perimeter|onboarding-and-setup)\.spec\.ts/,
      use: {
        ...devices["Pixel 7"],
        ...(localChannel ? { channel: localChannel } : {}),
      },
    },
    ...(process.env.E2E_CROSS_BROWSER === "1"
      ? [
          {
            name: "firefox",
            use: { ...devices["Desktop Firefox"] },
          },
          {
            name: "webkit",
            use: { ...devices["Desktop Safari"] },
          },
        ]
      : []),
  ],
});
