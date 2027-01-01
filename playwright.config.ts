import { defineConfig, devices } from "@playwright/test";

// Each viewport gets its own server and database, so the two runs cannot affect each other. Needs "npm run build" first.
// The "live" server talks to a local stand-in for the Anthropic API. No test makes an external request.
const ports = { desktop: 3101, mobile: 3102, live: 3103 };
export default defineConfig({
  testDir: "e2e",
  timeout: 45_000,
  workers: 2,
  reporter: "list",
  use: { trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], baseURL: `http://127.0.0.1:${ports.desktop}` } },
    { name: "mobile", use: { ...devices["Pixel 7"], baseURL: `http://127.0.0.1:${ports.mobile}` } },
  ],
  webServer: Object.values(ports).map((port) => ({
    command: `node scripts/e2e-server.mjs ${port}`, url: `http://127.0.0.1:${port}`, reuseExistingServer: false, timeout: 30_000,
  })),
});
