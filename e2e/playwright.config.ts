import { defineConfig } from "@playwright/test";

/** Set it to test a game that already runs somewhere else. */
const elsewhere = process.env.E2E_URL;

export default defineConfig({
  testDir: "tests",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  // Five browsers with a 3D scene each are heavy enough for one machine.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: {
    baseURL: elsewhere ?? "http://localhost:3000",
    // An installed browser, so nothing has to be downloaded. Set E2E_BROWSER=chrome for Chrome.
    channel: process.env.E2E_BROWSER ?? "msedge",
    viewport: { width: 960, height: 540 },
    // A laptop may have two graphics cards, and the weak one never gets through five scenes at once.
    launchOptions: { args: ["--use-angle=default", "--ignore-gpu-blocklist", "--force_high_performance_gpu"] },
    // A trace of five 3D scenes needs more memory than the game itself.
    trace: "off",
    screenshot: "only-on-failure",
  },
  webServer: elsewhere ? undefined : {
    command: "bun run dev",
    // Nobody of these has an account at Google or Discord.
    env: { LOGIN_REQUIRED: "false" },
    cwd: "..",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
