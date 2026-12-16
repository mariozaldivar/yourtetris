// Generador, partidas completas y re-juego (GL-P y GL-R de
// docs/fases/fase-1-pruebas.md). Las salidas esperadas están en fixtures/.
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { createGame, nextRandom, replay, step } from "../src/index.js";
import { snapshotsAt } from "../harness/snapshot.js";

const FIXTURES = new URL("../../../fixtures/", import.meta.url);
const read = (path) =>
  JSON.parse(readFileSync(new URL(path, FIXTURES), "utf8"));
const readAll = (dir) =>
  readdirSync(new URL(dir, FIXTURES)).map((name) => ({
    name,
    ...read(`${dir}${name}`),
  }));

const random = read("random.json");
const games = readAll("games/");
const antiCheat = readAll("anti-cheat/");

const freeze = (value) => {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
};

describe("RF-03: generador", () => {
  test.each(random.prng)("GL-P01: mulberry32 con $seed", ({ seed, values }) => {
    let state = seed;
    const result = values.map(() => {
      const next = nextRandom(state);
      state = next.state;
      return next.value;
    });
    expect(result).toEqual(values);
  });

  test.each(random.bags)("GL-P02: bolsas de $seed", ({ seed, pieces }) => {
    let state = createGame(seed);
    let dealt = state.piece.type + state.queue.join("");
    while (dealt.length < pieces.length) {
      // Vaciar el tablero evita que la partida termine antes de repartirlas.
      state = step({ ...state, board: state.board.map(() => 0) }, ["hardDrop"]);
      dealt += state.queue.at(-1);
    }
    expect(dealt).toBe(pieces);
  });
});

describe("RNF-03: partidas grabadas", () => {
  test.each(games)("GL-P03: puntos de control de $name", (game) => {
    const ticks = game.checkpoints.map(({ tick }) => tick);
    expect(snapshotsAt(game, ticks)).toEqual(game.checkpoints);
  });

  test.each(games)(
    "GL-P08: replay de $name",
    ({ seed, log, ticks, result }) => {
      expect(replay(seed, log, ticks)).toEqual({
        ok: true,
        ...result,
        ticks,
        gameOver: true,
      });
    },
  );

  test("GL-P04: step no modifica el estado, que es serializable", () => {
    const { seed, log, ticks, result } = games.at(-1);
    let state = freeze(createGame(seed));
    for (let tick = 0; tick < ticks; tick++) {
      const actions = log.filter(([t]) => t === tick).map(([, a]) => a);
      state = step(freeze(JSON.parse(JSON.stringify(state))), actions);
    }
    expect(state).toMatchObject({ ...result, gameOver: true });
  });
});

describe("RNF-07: re-juego", () => {
  // Partida sin inputs: la gravedad apila las piezas hasta el game over.
  const { seed, ticks, result } = read("idle-game.json");

  test.each([
    [
      "tick decreciente",
      [
        [5, "left"],
        [4, "left"],
      ],
    ],
    ["tick negativo", [[-1, "left"]]],
    ["tick decimal", [[1.5, "left"]]],
    ["acción desconocida", [[0, "rotate180"]]],
    ["propiedad heredada como acción", [[0, "constructor"]]],
    ["tick igual al tick final", [[ticks, "left"]]],
    ["entrada incompleta", [[0]]],
    ["entrada que no es un par", [null]],
    ["log que no es un arreglo", "left"],
  ])("GL-R01: %s", (_, log) => {
    expect(replay(seed, log, ticks)).toMatchObject({
      ok: false,
      reason: "INVALID_LOG",
    });
  });

  test.each([0, -1, 1.5, NaN, Infinity, "10"])(
    "GL-R01: tick final %s",
    (value) => {
      expect(replay(seed, [], value)).toMatchObject({
        ok: false,
        reason: "INVALID_LOG",
      });
    },
  );

  test("GL-R02: dos hold para la misma pieza", () => {
    const log = [
      [0, "hold"],
      [9, "hold"],
    ];
    expect(replay(seed, log, ticks)).toMatchObject({
      ok: false,
      reason: "ILLEGAL_ACTION",
    });
  });

  test("GL-R03: sin inputs, termina por gravedad", () => {
    expect(replay(seed, [], ticks)).toEqual({
      ok: true,
      ...result,
      ticks,
      gameOver: true,
    });
  });

  test("GL-R04: con un tick menos no hay game over", () => {
    expect(replay(seed, [], ticks - 1)).toMatchObject({
      ok: true,
      gameOver: false,
    });
  });

  test("GL-R05: con un tick más el log no es válido", () => {
    expect(replay(seed, [], ticks + 1)).toMatchObject({
      ok: false,
      reason: "INVALID_LOG",
    });
  });

  test("GL-R06: acción después del game over en el mismo tick", () => {
    const drops = read("drop-game.json");
    const legal = replay(drops.seed, drops.log, drops.ticks);
    expect(legal).toMatchObject({ ok: true, gameOver: true });
    const log = [...drops.log, [drops.ticks - 1, "left"]];
    expect(replay(drops.seed, log, drops.ticks)).toMatchObject({
      ok: false,
      reason: "INVALID_LOG",
    });
  });

  test("GL-R07: mover contra la pared no invalida el log", () => {
    const log = Array.from({ length: 200 }, () => [0, "left"]);
    expect(replay(seed, log, 1)).toMatchObject({ ok: true, gameOver: false });
  });

  test.each(antiCheat)("GL-R08: anti-cheat, $name", (fixture) => {
    const { ok, gameOver, reason } = replay(
      fixture.seed,
      fixture.log,
      fixture.ticks,
    );
    // La velocidad la mide la API con su reloj (fase 4): aquí el log es legal.
    const expected = {
      accepted: { ok: true, gameOver: true },
      TOO_FAST: { ok: true, gameOver: true },
      NOT_GAME_OVER: { ok: true, gameOver: false },
    }[fixture.expected] ?? { ok: false, reason: fixture.expected };
    expect({ ok, gameOver, reason }).toMatchObject(expected);
  });
});
