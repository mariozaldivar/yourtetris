import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { saveFixture } from "./save-fixture.js";

// La misma CSP que sirve CloudFront, para detectar violaciones antes del deploy.
const csp = readFileSync(
  new URL("../../infra/csp.txt", import.meta.url),
  "utf8",
).trim();

export default defineConfig({
  plugins: [saveFixture()],
  build: {
    target: "es2022",
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
  },
  preview: {
    port: 4174,
    strictPort: true,
    headers: { "content-security-policy": csp },
  },
});
