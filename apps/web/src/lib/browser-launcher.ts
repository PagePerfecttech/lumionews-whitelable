import { chromium, type Browser, type LaunchOptions } from "playwright";
import fs from "fs";

/**
 * Resilient Chromium browser launcher.
 * Automatically tries:
 * 1. Default Playwright bundled Chromium (if downloaded via `playwright install`)
 * 2. System Google Chrome via channel "chrome"
 * 3. System Microsoft Edge via channel "msedge"
 * 4. System Chromium via channel "chromium"
 * 5. Explicit executable paths (PUPPETEER_EXECUTABLE_PATH, CHROME_BIN, standard OS locations)
 *
 * This prevents crashes on Windows, Linux, Vercel, Railway, and local environments
 * where Playwright's headless_shell binary is not downloaded.
 */
export async function launchChromium(options: LaunchOptions = {}): Promise<Browser> {
  const defaultArgs = [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu",
    "--font-render-hinting=none",
    "--disable-web-security",
  ];

  const mergedArgs = Array.from(
    new Set([...defaultArgs, ...(options.args || [])])
  );

  const baseOptions: LaunchOptions = {
    headless: true,
    ...options,
    args: mergedArgs,
  };

  const candidateExecutables = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    process.env.PUPPETEER_EXECUTABLE_PATH,
    process.env.CHROME_BIN,
    process.env.CHROME_PATH,
    // Windows 64-bit & 32-bit Chrome & Edge paths
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    // Linux standard locations
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/snap/bin/chromium",
  ].filter(Boolean) as string[];

  const attempts: Array<{ name: string; run: () => Promise<Browser> }> = [
    {
      name: "Playwright default chromium",
      run: () => chromium.launch(baseOptions),
    },
    {
      name: "System Chrome channel",
      run: () => chromium.launch({ ...baseOptions, channel: "chrome" }),
    },
    {
      name: "System Edge channel",
      run: () => chromium.launch({ ...baseOptions, channel: "msedge" }),
    },
    {
      name: "System Chromium channel",
      run: () => chromium.launch({ ...baseOptions, channel: "chromium" }),
    },
    ...candidateExecutables.map((exePath) => ({
      name: `Executable path: ${exePath}`,
      run: () => {
        if (fs.existsSync(exePath)) {
          return chromium.launch({ ...baseOptions, executablePath: exePath });
        }
        return Promise.reject(new Error(`Path does not exist: ${exePath}`));
      },
    })),
  ];

  const errors: string[] = [];
  for (const attempt of attempts) {
    try {
      const browser = await attempt.run();
      return browser;
    } catch (err: any) {
      errors.push(`${attempt.name}: ${err?.message || err}`);
    }
  }

  throw new Error(
    `Failed to launch any Chromium browser. Attempts:\n${errors.join("\n")}`
  );
}
