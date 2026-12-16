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
      command:
        "pnpm --filter @yourtetris/web build:mock && pnpm --filter @yourtetris/web preview:mock",
      url: "http://localhost:4174",
      reuseExistingServer: !process.env.CI,
    },
    {
      command:
        "pnpm --filter @yourtetris/web build --outDir dist-e2e && node e2e/server.js",
      url: "http://localhost:4175",
      env: {
        VITE_AUTH_URL: "http://localhost:4175",
        VITE_AUTH_CLIENT_ID: "cliente-de-pruebas",
      },
      // La primera vez descarga DynamoDB Local.
      timeout: 120_000,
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
