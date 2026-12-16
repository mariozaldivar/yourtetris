import { Buffer } from "node:buffer";
import { writeFile } from "node:fs/promises";
import { replay } from "@yourtetris/game-logic";
import { buildFixture } from "../../packages/game-logic/harness/snapshot.js";

const GAMES = new URL("../../fixtures/games/", import.meta.url);

async function readJson(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

/**
 * Plugin de Vite que guarda en `fixtures/games/` las partidas jugadas a mano. Solo
 * existe en el servidor de desarrollo (`pnpm dev`).
 * @returns {import("vite").Plugin}
 */
export function saveFixture() {
  return {
    name: "yourtetris-save-fixture",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__fixture", async (request, response) => {
        const reply = (status, body) => {
          response.writeHead(status, { "content-type": "application/json" });
          response.end(JSON.stringify(body));
        };
        try {
          const { seed, ticks, log } = await readJson(request);
          const result = replay(seed, log, ticks);
          if (!Number.isInteger(seed) || !result.ok || !result.gameOver) {
            reply(422, { error: "La partida no es válida" });
            return;
          }
          const name = `manual-${seed}.json`;
          const fixture = buildFixture({ origin: "manual", seed, ticks, log });
          await writeFile(new URL(name, GAMES), JSON.stringify(fixture));
          reply(200, { name });
        } catch (error) {
          reply(500, { error: error.message });
        }
      });
    },
  };
}
