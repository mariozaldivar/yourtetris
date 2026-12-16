import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["{packages,apps}/**/*.test.js"],
    coverage: {
      include: ["packages/game-logic/src/**/*.js"],
      thresholds: { lines: 90, branches: 90 },
    },
  },
});
