// Escenarios pequeños (GL-E01 a GL-E31 de docs/fases/fase-1-pruebas.md).
import { describe, expect, test } from "vitest";
import {
  SPAWN_POSITIONS,
  createScenario,
  filterLegal,
  ghostPiece,
  step,
} from "../src/index.js";
import { snapshot } from "../harness/snapshot.js";

const T = { type: "T", state: "0", x: 3, y: 19 };
const T_ON_FLOOR = { ...T, y: -1 };
const I = { type: "I", state: "0", x: 3, y: 18 };
// Ocupa la columna 9, de y = 0 a y = 3.
const I_RIGHT = { type: "I", state: "R", x: 7, y: 0 };

const idle = (state, ticks) => {
  for (let i = 0; i < ticks; i++) state = step(state, []);
  return state;
};
const spawned = (type) => {
  const [x, y] = SPAWN_POSITIONS[type];
  return { type, state: "0", x, y };
};
// Filas del tablero de abajo hacia arriba, con `X` en las celdas ocupadas.
const rows = (state) =>
  snapshot(state).rows.map((row) => row.replace(/[^.]/g, "X"));
// Celdas `X` de un dibujo con la fila y = 0 al final.
const cellsOf = (...drawing) =>
  drawing
    .toReversed()
    .flatMap((row, y) =>
      [...row].flatMap((cell, x) => (cell === "X" ? [[x, y]] : [])),
    );

describe("RF-03: movimiento y caída", () => {
  test("GL-E01: la pared izquierda detiene la pieza", () => {
    const state = createScenario({ piece: T });
    expect(step(state, Array(3).fill("left")).piece.x).toBe(0);
    expect(step(state, Array(4).fill("left")).piece.x).toBe(0);
  });

  test("GL-E02: la pared derecha detiene la pieza", () => {
    const state = createScenario({ piece: T });
    expect(step(state, Array(4).fill("right")).piece.x).toBe(7);
    expect(step(state, Array(5).fill("right")).piece.x).toBe(7);
  });

  test("GL-E03: una celda ocupada detiene la pieza", () => {
    const state = createScenario({ piece: T, cells: [[2, 20]] });
    expect(step(state, ["left"]).piece).toEqual(T);
  });

  test("GL-E04: el hard drop fija la pieza y suma 2 puntos por celda", () => {
    const state = step(createScenario({ piece: T }), ["hardDrop"]);
    expect(rows(state)).toEqual(["...XXX....", "....X....."]);
    expect(state.score).toBe(40);
  });

  test("GL-E05: gravedad a nivel 1", () => {
    const state = idle(createScenario({ piece: I }), 60);
    expect(state.piece.y).toBe(18);
    expect(idle(state, 1).piece.y).toBe(17);
  });

  test("GL-E06: el soft drop baja 20 veces más rápido y suma 1 punto", () => {
    const state = idle(step(createScenario({ piece: I }), ["softDropOn"]), 2);
    expect([state.piece.y, state.score]).toEqual([18, 0]);
    const next = idle(state, 1);
    expect([next.piece.y, next.score]).toEqual([17, 1]);
  });

  test("GL-E07: al soltar el soft drop vuelve la gravedad normal", () => {
    let state = step(createScenario({ piece: I }), ["softDropOn"]);
    state = idle(step(state, ["softDropOff"]), 39);
    expect(state.piece.y).toBe(18);
    state = idle(state, 1);
    expect([state.piece.y, state.score]).toEqual([17, 0]);
  });

  test("GL-E08: a nivel 20 llega al piso en un tick", () => {
    const state = step(createScenario({ piece: T, level: 20 }), []);
    expect(state.piece).toEqual(T_ON_FLOOR);
  });
});

describe("RF-03: ghost piece", () => {
  test("GL-E32: cae sobre las piezas fijadas y no sin pieza activa", () => {
    const state = createScenario({ piece: T, cells: [[4, 6]] });
    expect(ghostPiece(state)).toEqual({ ...T, y: 6 });
    expect(ghostPiece({ ...state, piece: null })).toBeNull();
  });
});

describe("RF-03: hold", () => {
  test("GL-E09: con el hold vacío entra la primera de la cola", () => {
    const before = createScenario({ piece: T });
    const state = step(before, ["hold"]);
    expect(state.hold).toBe("T");
    expect(state.piece).toEqual(spawned(before.queue[0]));
    expect(state.queue.slice(0, 4)).toEqual(before.queue.slice(1));
    expect(state.queue).toHaveLength(5);
  });

  test("GL-E10: el segundo hold con la misma pieza es ilegal", () => {
    const state = createScenario({ piece: T });
    expect(filterLegal(state, ["hold", "left", "hold", "cw"])).toEqual([
      "hold",
      "left",
      "cw",
    ]);
    const held = step(state, ["hold"]);
    expect(filterLegal(held, ["hold"])).toEqual([]);
    expect(step(held, ["hold"])).toEqual(step(held, []));
  });

  test("GL-E11: el hold se reactiva al fijar la pieza", () => {
    const before = createScenario({ piece: T, hold: "I" });
    const actions = ["hold", "hardDrop", "hold"];
    expect(filterLegal(before, actions)).toEqual(actions);
    const state = step(before, actions);
    expect(state.piece).toEqual(spawned("T"));
    expect(state.hold).toBe(before.queue[0]);
  });

  test("GL-E12: la pieza guardada vuelve sin rotar", () => {
    const state = step(createScenario({ piece: T, hold: "O" }), [
      "cw",
      "hold",
      "hardDrop",
      "hold",
    ]);
    expect(state.piece).toEqual(spawned("T"));
  });
});

describe("RF-03: lock delay", () => {
  test("GL-E13: se fija en el tick 30", () => {
    const state = idle(createScenario({ piece: T_ON_FLOOR }), 29);
    expect(rows(state)).toEqual([]);
    expect(rows(idle(state, 1))).toEqual(["...XXX....", "....X....."]);
  });

  test("GL-E14: moverse reinicia el contador", () => {
    let state = idle(createScenario({ piece: T_ON_FLOOR }), 19);
    state = idle(step(state, ["left"]), 28);
    expect(rows(state)).toEqual([]);
    expect(rows(idle(state, 1))).toEqual(["..XXX.....", "...X......"]);
  });

  test("GL-E15: un movimiento sin efecto no lo reinicia", () => {
    let state = idle(createScenario({ piece: { ...T_ON_FLOOR, x: 0 } }), 19);
    state = idle(step(state, ["left"]), 9);
    expect(rows(state)).toEqual([]);
    expect(rows(idle(state, 1))).toEqual(["XXX.......", ".X........"]);
  });

  test("GL-E16: el reinicio 16 mueve la pieza, pero no cuenta", () => {
    let state = idle(createScenario({ piece: T_ON_FLOOR }), 1);
    for (let i = 0; i < 16; i++) {
      state = step(state, [i % 2 === 0 ? "left" : "right"]);
    }
    expect(state.piece.x).toBe(3);
    state = idle(state, 27);
    expect(rows(state)).toEqual([]);
    expect(rows(idle(state, 1))).toEqual(["...XXX....", "....X....."]);
  });

  test("GL-E17: tras el hard drop la siguiente aparece en el mismo tick", () => {
    const before = createScenario({ piece: T });
    const state = step(before, ["hardDrop"]);
    expect(state.tick).toBe(1);
    expect(state.piece).toEqual(spawned(before.queue[0]));
  });

  test("GL-E31: girar sin parar no evita que la pieza se fije", () => {
    let state = createScenario({ piece: T_ON_FLOOR });
    for (let i = 0; i < 600; i++) state = step(state, ["cw"]);
    expect(rows(state)).not.toEqual([]);
  });
});

describe("RF-03: líneas y nivel", () => {
  const full = "XXXXXXXXX.";

  test.each([
    [1, 100, [".........X", ".........X", ".........X"]],
    [2, 300, [".........X", ".........X"]],
    [3, 500, [".........X"]],
    [4, 800, []],
  ])("GL-E18: limpiar %i líneas", (lines, score, remaining) => {
    const cells = cellsOf(...Array(lines).fill(full));
    const state = step(createScenario({ piece: I_RIGHT, cells }), ["hardDrop"]);
    expect([state.lines, state.score]).toEqual([lines, score]);
    expect(rows(state)).toEqual(remaining);
  });

  test("GL-E19: la línea 10 sube de nivel y puntúa con el anterior", () => {
    const state = step(
      createScenario({ piece: I_RIGHT, cells: cellsOf(full), lines: 9 }),
      ["hardDrop"],
    );
    expect([state.score, state.lines, state.level]).toEqual([100, 10, 2]);
  });

  test("GL-E20: el nivel máximo es 29 y multiplica los puntos por 20", () => {
    const state = step(
      createScenario({
        piece: I_RIGHT,
        cells: cellsOf(full),
        level: 29,
        lines: 289,
      }),
      ["hardDrop"],
    );
    expect([state.score, state.lines, state.level]).toEqual([2000, 290, 29]);
  });

  test("GL-E21: limpiar dos filas separadas", () => {
    const cells = cellsOf(full, "..........", full);
    const state = step(createScenario({ piece: I_RIGHT, cells }), ["hardDrop"]);
    expect([state.lines, state.score]).toEqual([2, 300]);
    expect(rows(state)).toEqual([".........X", ".........X"]);
  });
});

describe("RF-03: T-spin", () => {
  const at = (state) => ({ type: "T", state, x: 3, y: 0 });

  test.each([
    [
      "GL-E22: T-spin Double",
      "R",
      ["cw", "hardDrop"],
      ["...X......", "XXX...XXXX", "XXXX.XXXXX"],
      [1200, 2],
    ],
    [
      "GL-E23: T-spin Single",
      "R",
      ["cw", "hardDrop"],
      ["...X......", ".XX...XXXX", "XXXX.XXXXX"],
      [800, 1],
    ],
    [
      "GL-E24: T-spin sin línea",
      "R",
      ["cw", "hardDrop"],
      ["...X......", ".XX...XXXX", ".XXX.XXXXX"],
      [400, 0],
    ],
    [
      "GL-E25: con 2 esquinas no hay T-spin",
      "R",
      ["cw", "hardDrop"],
      ["..........", "XXX...XXXX", "XXXX.XXXXX"],
      [300, 2],
    ],
    [
      "GL-E26: sin rotación final no hay T-spin",
      "2",
      ["hardDrop"],
      ["...X......", "XXX...XXXX", "XXXX.XXXXX"],
      [300, 2],
    ],
    [
      "GL-E27: T-spin mini Single",
      "L",
      ["cw", "hardDrop"],
      ["...X......", "XXX...XXXX", "XXXX.XXXXX"],
      [200, 1],
    ],
  ])("%s", (_, rotation, actions, drawing, expected) => {
    const state = step(
      createScenario({ piece: at(rotation), cells: cellsOf(...drawing) }),
      actions,
    );
    expect([state.score, state.lines]).toEqual(expected);
  });
});

describe("RF-03: fin de partida", () => {
  test("GL-E28: block out", () => {
    const cells = [3, 4, 5, 6].flatMap((x) => [
      [x, 20],
      [x, 21],
    ]);
    const state = step(createScenario({ piece: I_RIGHT, cells }), ["hardDrop"]);
    expect([state.gameOver, state.piece]).toEqual([true, null]);
  });

  test("GL-E29: lock out", () => {
    const cells = cellsOf(...Array(20).fill("...XXX...."));
    const state = step(createScenario({ piece: T, cells }), ["hardDrop"]);
    expect([state.gameOver, state.piece]).toEqual([true, null]);
    expect(step(state, ["left"])).toBe(state);
  });

  test("GL-E30: una pieza en parte visible no termina la partida", () => {
    const cells = cellsOf(...Array(18).fill(".........X"));
    const state = step(
      createScenario({ piece: { ...I_RIGHT, y: 18 }, cells }),
      ["hardDrop"],
    );
    expect(state.gameOver).toBe(false);
  });
});
