// Empaqueta cada Lambda en dist/<nombre>/index.mjs: node apps/api/build.js
import { readdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const names = readdirSync(at("src/lambda"))
  .filter((file) => file !== "deps.js")
  .map((file) => file.replace(/\.js$/, ""));

rmSync(at("dist"), { recursive: true, force: true });
await build({
  entryPoints: Object.fromEntries(
    names.map((name) => [`${name}/index`, at(`src/lambda/${name}.js`)]),
  ),
  outdir: at("dist"),
  outExtension: { ".js": ".mjs" },
  bundle: true,
  minify: true,
  platform: "node",
  target: "node24",
  format: "esm",
  // Las dependencias en CommonJS usan `require` para los módulos de Node.
  banner: {
    js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
  },
});
