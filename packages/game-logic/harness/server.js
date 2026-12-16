// Servidor local del harness: node packages/game-logic/harness/server.js
import { readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, sep } from "node:path";
import { fileURLToPath } from "node:url";

const PORT = 4173;
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const PUBLIC = ["packages/game-logic/", "fixtures/"].map(
  (dir) => ROOT + dir.replaceAll("/", sep),
);
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

const server = createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url, "http://localhost");
    if (pathname === "/") {
      response.writeHead(302, { location: "/packages/game-logic/harness/" });
      response.end();
      return;
    }
    if (pathname === "/games") {
      const names = await readdir(new URL("fixtures/games/", `file://${ROOT}`));
      response.writeHead(200, { "content-type": TYPES[".json"] });
      response.end(JSON.stringify(names.sort()));
      return;
    }
    const path = fileURLToPath(
      new URL(
        `.${pathname}${pathname.endsWith("/") ? "index.html" : ""}`,
        `file://${ROOT}`,
      ),
    );
    if (!PUBLIC.some((dir) => path.startsWith(dir))) throw new Error(path);
    const body = await readFile(path);
    response.writeHead(200, { "content-type": TYPES[extname(path)] ?? "" });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end();
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Harness en http://localhost:${PORT}/`);
});
