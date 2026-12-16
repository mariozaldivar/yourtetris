import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      include: ["packages/game-logic/src/**/*.js"],
      thresholds: { lines: 90, branches: 90 },
    },
    projects: [
      {
        test: {
          name: "unidad",
          include: ["{packages,apps/web}/**/*.test.js"],
        },
      },
      {
        test: {
          name: "api",
          include: ["apps/api/**/*.test.js"],
          globalSetup: "apps/api/test/global-setup.js",
        },
      },
    ],
  },
});
