import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT || 5099);
const venvPython = ["../.venv/Scripts/python.exe", "../.venv/bin/python"].find((path) => existsSync(path));
const python = process.env.E2E_PYTHON || venvPython || "python";

/**
 * Browser tests run against the real stack: Flask serving the API and the built
 * storefront on one origin, with a fresh demo database and the sandbox payment gateway.
 * Run `npm run build` first, then `npm run test:e2e`.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    // Uses the Chrome already installed on the machine; `npx playwright install chromium`
    // and removing `channel` works just as well (e.g. in CI).
    { name: "desktop", testIgnore: /mobile\.spec\.ts/, use: { ...devices["Desktop Chrome"], channel: process.env.E2E_CHANNEL ?? "chrome" } },
    {
      name: "mobile",
      testMatch: /mobile\.spec\.ts/,
      use: { ...devices["Pixel 7"], channel: process.env.E2E_CHANNEL ?? "chrome" },
    },
  ],
  webServer: {
    command: `"${python}" ../tests/e2e_server.py`,
    url: `http://127.0.0.1:${PORT}/api/v1/health`,
    timeout: 180_000,
    reuseExistingServer: false,
    stdout: "ignore",
    stderr: "pipe",
  },
});
