import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  // Five browsers with a 3D scene each are heavy enough for one machine.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: {
    baseURL: "http://localhost:3000",
    // An installed browser, so nothing has to be downloaded. Set E2E_BROWSER=chrome for Chrome.
    channel: process.env.E2E_BROWSER ?? "msedge",
    viewport: { width: 480, height: 320 },
    launchOptions: { args: ["--use-angle=default", "--ignore-gpu-blocklist"] },
    trace: "retain-on-failure",
  },
  webServer: {
    command: "bun run dev",
    cwd: "..",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
