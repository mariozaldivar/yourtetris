import { defineConfig, devices } from "@playwright/test";

const HARNESS = "http://localhost:4173";

export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: HARNESS },
  webServer: [
    {
      command: "node packages/game-logic/harness/server.js",
      url: `${HARNESS}/games`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "pnpm build && pnpm --filter @yourtetris/web preview",
      url: "http://localhost:4174",
      reuseExistingServer: !process.env.CI,
    },
  ],
  projects: [
    { name: "escritorio", use: devices["Desktop Chrome"] },
    { name: "firefox", use: devices["Desktop Firefox"] },
    { name: "android", use: devices["Pixel 7"] },
    { name: "ios", use: devices["iPhone 14"] },
  ],
});
