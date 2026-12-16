// Pruebas del sistema de rotación (RF-03). Cada ID corresponde a un caso de
// docs/srs-pruebas.md; los datos salen de fixtures/srs/srs-cases.json.
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, test } from "vitest";

// En rojo hasta la fase 2: `test.fails` pasa mientras la prueba falle, y falla
// en cuanto el motor la cumpla. Al implementar SRS, cambiar a `const prueba = test`.
const prueba = test.fails;

const ENGINE = "../src/index.js";
const loadEngine = () => import(/* @vite-ignore */ ENGINE);

const data = JSON.parse(
  readFileSync(
    new URL("../../../fixtures/srs/srs-cases.json", import.meta.url),
    "utf8",
  ),
);

const PIECES = Object.keys(data.shapes);
const STATES = ["0", "R", "2", "L"];
const WIDTH = 10;
const HEIGHT = 40;
const RUNS = { numRuns: 1000 };

const sorted = (cells) =>
  cells.map(([x, y]) => [x, y]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
const nextState = (state, dir) =>
  STATES[(STATES.indexOf(state) + (dir === "cw" ? 1 : 3)) % 4];
const spawnPiece = (type) => {
  const [x, y] = data.spawn[type];
  return { type, state: "0", x, y };
};
const cellsAt = (type, state, x, y) =>
  data.shapes[type][state].map(([cx, cy]) => [cx + x, cy + y]);
const inBounds = ([x, y]) => x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT;
const offsetsFor = (type, from, to) =>
  type === "O"
    ? [[0, 0]]
    : data.kicks[type === "I" ? "I" : "JLSTZ"][`${from}->${to}`];

describe("RF-03 SRS: datos", () => {
  prueba.each(PIECES.flatMap((type) => STATES.map((state) => [type, state])))(
    "SRS-D01: forma de %s en estado %s",
    async (type, state) => {
      const { PIECE_SHAPES } = await loadEngine();
      expect(sorted(PIECE_SHAPES[type][state])).toEqual(
        sorted(data.shapes[type][state]),
      );
    },
  );

  prueba("SRS-D02: kicks de J, L, S, T y Z", async () => {
    const { KICKS } = await loadEngine();
    expect(KICKS.JLSTZ).toEqual(data.kicks.JLSTZ);
  });

  prueba("SRS-D03: kicks de I", async () => {
    const { KICKS } = await loadEngine();
    expect(KICKS.I).toEqual(data.kicks.I);
  });

  prueba("SRS-D04: solo hay transiciones de un cuarto de giro", async () => {
    const { KICKS } = await loadEngine();
    const quarterTurns = STATES.flatMap((s) => [
      `${s}->${nextState(s, "cw")}`,
      `${s}->${nextState(s, "ccw")}`,
    ]).sort();
    expect(Object.keys(KICKS).sort()).toEqual(["I", "JLSTZ"]);
    expect(Object.keys(KICKS.JLSTZ).sort()).toEqual(quarterTurns);
    expect(Object.keys(KICKS.I).sort()).toEqual(quarterTurns);
  });

  // Celdas de la tabla de aparición de docs/srs-pruebas.md (no están en el JSON).
  prueba.each([
    ["I", [[3, 20], [4, 20], [5, 20], [6, 20]]],
    ["O", [[4, 20], [4, 21], [5, 20], [5, 21]]],
    ["T", [[3, 20], [4, 20], [4, 21], [5, 20]]],
    ["J", [[3, 20], [3, 21], [4, 20], [5, 20]]],
    ["L", [[3, 20], [4, 20], [5, 20], [5, 21]]],
    ["S", [[3, 20], [4, 20], [4, 21], [5, 21]]],
    ["Z", [[3, 21], [4, 20], [4, 21], [5, 20]]],
  ])("SRS-D05: aparición de %s", async (type, cells) => {
    const { SPAWN_POSITIONS, pieceCells } = await loadEngine();
    expect(SPAWN_POSITIONS[type]).toEqual(data.spawn[type]);
    const [x, y] = SPAWN_POSITIONS[type];
    expect(sorted(pieceCells({ type, state: "0", x, y }))).toEqual(cells);
  });
});

describe("RF-03 SRS: propiedades", () => {
  // Pieza en una posición válida sobre un tablero aleatorio: las celdas que
  // ocupa la pieza se quitan del tablero.
  const situation = fc
    .record({
      type: fc.constantFrom(...PIECES),
      state: fc.constantFrom(...STATES),
      x: fc.integer({ min: -2, max: WIDTH - 1 }),
      y: fc.integer({ min: -2, max: HEIGHT - 1 }),
      dir: fc.constantFrom("cw", "ccw"),
      density: fc.integer({ min: 0, max: 10 }),
      noise: fc.array(fc.integer({ min: 0, max: 9 }), {
        minLength: 64,
        maxLength: 64,
      }),
    })
    .filter(({ type, state, x, y }) =>
      cellsAt(type, state, x, y).every(inBounds),
    )
    .map(({ type, state, x, y, dir, density, noise }) => {
      const own = new Set(cellsAt(type, state, x, y).map(String));
      // Ruido en la ventana de 8×8 alrededor de la pieza, donde caen los kicks.
      const board = noise
        .map((value, i) => [value, [x - 2 + (i % 8), y - 2 + Math.floor(i / 8)]])
        .filter(([value, cell]) => value < density && inBounds(cell))
        .map(([, cell]) => cell)
        .filter((cell) => !own.has(String(cell)));
      return { piece: { type, state, x, y }, dir, board };
    });

  prueba("SRS-P01: girar la forma da el estado siguiente", async () => {
    const { PIECE_SHAPES } = await loadEngine();
    for (const type of PIECES) {
      for (const state of STATES) {
        const size = type === "I" ? 4 : 3;
        const turned =
          type === "O"
            ? PIECE_SHAPES.O[state]
            : PIECE_SHAPES[type][state].map(([x, y]) => [y, size - 1 - x]);
        expect(sorted(PIECE_SHAPES[type][nextState(state, "cw")])).toEqual(
          sorted(turned),
        );
      }
    }
  });

  prueba("SRS-P02: los offsets inversos tienen el signo invertido", async () => {
    const { KICKS } = await loadEngine();
    for (const table of [KICKS.JLSTZ, KICKS.I]) {
      for (const [transition, offsets] of Object.entries(table)) {
        const [from, to] = transition.split("->");
        // `0 - n` evita -0, que toEqual distingue de 0.
        expect(table[`${to}->${from}`]).toEqual(
          offsets.map(([dx, dy]) => [0 - dx, 0 - dy]),
        );
      }
    }
  });

  prueba("SRS-P03: el test 1 siempre es (0, 0)", async () => {
    const { KICKS } = await loadEngine();
    for (const table of [KICKS.JLSTZ, KICKS.I]) {
      for (const offsets of Object.values(table)) {
        expect(offsets[0]).toEqual([0, 0]);
      }
    }
  });

  prueba.each(PIECES)(
    "SRS-P04: 4 giros horarios devuelven %s al inicio",
    async (type) => {
      const { boardFromCells, pieceCells, tryRotate } = await loadEngine();
      const board = boardFromCells([]);
      const start = spawnPiece(type);
      let piece = start;
      for (let turn = 0; turn < 4; turn++) {
        const result = tryRotate(board, piece, "cw");
        // La O no usa kicks: su kickTest es null (SRS-P08, SRS-S11).
        expect(result.kickTest).toBe(type === "O" ? null : 1);
        piece = result.piece;
      }
      expect(piece).toEqual(start);
      expect(sorted(pieceCells(piece))).toEqual(sorted(pieceCells(start)));
    },
  );

  prueba.each(PIECES)(
    "SRS-P05: giro horario y antihorario dejan %s igual",
    async (type) => {
      const { boardFromCells, tryRotate } = await loadEngine();
      const board = boardFromCells([]);
      const start = spawnPiece(type);
      const turned = tryRotate(board, start, "cw");
      expect(tryRotate(board, turned.piece, "ccw").piece).toEqual(start);
    },
  );

  prueba("SRS-P06: una rotación exitosa queda en celdas libres", async () => {
    const { boardFromCells, pieceCells, tryRotate } = await loadEngine();
    fc.assert(
      fc.property(situation, ({ piece, dir, board }) => {
        const result = tryRotate(boardFromCells(board), { ...piece }, dir);
        if (result === null) return;
        const occupied = new Set(board.map(String));
        for (const cell of pieceCells(result.piece)) {
          expect(inBounds(cell)).toBe(true);
          expect(occupied.has(String(cell))).toBe(false);
        }
        const to = nextState(piece.state, dir);
        const [dx, dy] = offsetsFor(piece.type, piece.state, to)[
          (result.kickTest ?? 1) - 1
        ];
        expect(result.piece).toEqual({
          type: piece.type,
          state: to,
          x: piece.x + dx,
          y: piece.y + dy,
        });
      }),
      RUNS,
    );
  });

  prueba("SRS-P07: null solo si no cabe ningún offset", async () => {
    const { boardFromCells, tryRotate } = await loadEngine();
    fc.assert(
      fc.property(situation, ({ piece, dir, board }) => {
        const original = { ...piece };
        if (tryRotate(boardFromCells(board), original, dir) !== null) return;
        expect(original).toEqual(piece);
        const occupied = new Set(board.map(String));
        const to = nextState(piece.state, dir);
        for (const [dx, dy] of offsetsFor(piece.type, piece.state, to)) {
          const fits = cellsAt(piece.type, to, piece.x + dx, piece.y + dy).every(
            (cell) => inBounds(cell) && !occupied.has(String(cell)),
          );
          expect(fits).toBe(false);
        }
      }),
      RUNS,
    );
  });

  prueba("SRS-P08: la O cambia de estado sin moverse", async () => {
    const { boardFromCells, tryRotate } = await loadEngine();
    fc.assert(
      fc.property(
        situation.filter(({ piece }) => piece.type === "O"),
        ({ piece, dir, board }) => {
          expect(tryRotate(boardFromCells(board), piece, dir)).toEqual({
            piece: { ...piece, state: nextState(piece.state, dir) },
            kickTest: null,
          });
        },
      ),
      RUNS,
    );
  });
});

describe("RF-03 SRS: escenarios", () => {
  prueba.each(data.scenarios)("$id: $title", async (scenario) => {
    const { boardFromCells, pieceCells, tryRotate } = await loadEngine();
    const { piece: type, state, x, y, dir, board, expect: expected } = scenario;
    const piece = { type, state, x, y };
    const result = tryRotate(boardFromCells(board), piece, dir);

    if (expected.rotated) {
      expect(result).toEqual({
        piece: { type, state: expected.state, x: expected.x, y: expected.y },
        kickTest: expected.kickTest,
      });
    } else {
      expect(result).toBeNull();
      expect(piece).toEqual({ type, state, x, y });
    }
    expect(sorted(pieceCells(result?.piece ?? piece))).toEqual(
      sorted(expected.cells),
    );
  });
});
