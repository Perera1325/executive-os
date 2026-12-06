import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

const chrome = process.env.CHROME_PATH || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const use = { baseURL: process.env.E2E_BASE_URL || "http://localhost:3100", launchOptions: chrome ? { executablePath: chrome } : {} };

export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [["list"]],
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], ...use, launchOptions: use.launchOptions } },
    { name: "mobile", use: { ...devices["Pixel 7"], ...use, launchOptions: use.launchOptions } },
  ],
});
