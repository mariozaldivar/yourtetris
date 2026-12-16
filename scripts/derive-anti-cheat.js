// Deriva fixtures/anti-cheat/ de una partida de fixtures/games/:
//   node scripts/derive-anti-cheat.js <partida.json>
import { readFileSync, writeFileSync } from "node:fs";
import { TICKS_PER_SECOND } from "../packages/game-logic/src/protocol.js";

const FIXTURES = new URL("../fixtures/", import.meta.url);
const source = process.argv[2];
const { seed, log, ticks } = JSON.parse(
  readFileSync(new URL(`games/${source}`, FIXTURES), "utf8"),
);

const realTimeMs = Math.ceil((ticks * 1000) / TICKS_PER_SECOND);
const middle = Math.trunc(log.length / 2);
const holdIndex = log.findIndex(([, a], i) => i >= middle && a === "hold");
if (holdIndex === -1) throw new Error(`${source} no usa hold en su 2.ª mitad`);
const half = Math.trunc(ticks / 2);
const lastInput = log.at(-1)[0];
if (ticks - lastInput < TICKS_PER_SECOND) {
  throw new Error(`${source} no termina por gravedad`);
}

const cases = {
  "doble-hold": {
    log: log.toSpliced(holdIndex, 0, log[holdIndex]),
    expected: "ILLEGAL_ACTION",
  },
  "tick-fuera-de-orden": {
    log: log.with(middle, [0, log[middle][1]]),
    expected: "INVALID_LOG",
  },
  "accion-desconocida": {
    log: log.with(middle, [log[middle][0], "rotate180"]),
    expected: "INVALID_LOG",
  },
  "partida-a-medias": {
    log: log.filter(([tick]) => tick < half),
    ticks: half,
    expected: "NOT_GAME_OVER",
  },
  "tick-final-mayor": { ticks: ticks + 1, expected: "INVALID_LOG" },
  acelerada: {
    elapsedMs: Math.trunc(realTimeMs / 2),
    expected: "TOO_FAST",
  },
  // Termina por gravedad: el último input es muy anterior al tick final.
  "termina-por-gravedad": { expected: "accepted" },
};

for (const [name, changes] of Object.entries(cases)) {
  const fixture = {
    source,
    seed,
    ticks,
    elapsedMs: realTimeMs,
    log,
    ...changes,
  };
  writeFileSync(
    new URL(`anti-cheat/${name}.json`, FIXTURES),
    `${JSON.stringify(fixture)}\n`,
  );
}
