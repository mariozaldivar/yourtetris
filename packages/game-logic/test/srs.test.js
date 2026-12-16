// Pruebas del sistema de rotación (RF-03). Cada ID corresponde a un caso de
// docs/srs-pruebas.md. Entradas y salidas esperadas salen de fixtures/srs/: aquí
// no se calcula ningún resultado.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const prueba = test;

const ENGINE = "../src/index.js";
const loadEngine = () => import(/* @vite-ignore */ ENGINE);

const readFixture = (name) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../fixtures/srs/${name}`, import.meta.url),
      "utf8",
    ),
  );
const data = readFixture("srs-cases.json");
const cases = readFixture("rotation-cases.json");

const PIECES = Object.keys(data.shapes);

// Las celdas se comparan como conjunto: solo se ordenan, no se modifican.
const sorted = (cells) => [...cells].sort((a, b) => a[0] - b[0] || a[1] - b[1]);

const expectRotation = (engine, type, result, expected) => {
  const { state, x, y, kickTest, cells } = expected;
  expect(result).toEqual({ piece: { type, state, x, y }, kickTest });
  expect(sorted(engine.pieceCells(result.piece))).toEqual(sorted(cells));
};

const checkRotation = async (input) => {
  const engine = await loadEngine();
  const { piece: type, state, x, y, dir, board, expect: expected } = input;
  const piece = { type, state, x, y };
  const result = engine.tryRotate(engine.boardFromCells(board), piece, dir);
  if (expected === null) {
    expect(result).toBeNull();
  } else {
    expectRotation(engine, type, result, expected);
  }
  expect(piece).toEqual({ type, state, x, y });
};

const checkSequence = async ({ piece: type, state, x, y, steps }) => {
  const engine = await loadEngine();
  const board = engine.boardFromCells([]);
  let piece = { type, state, x, y };
  for (const { dir, expect: expected } of steps) {
    const result = engine.tryRotate(board, piece, dir);
    expectRotation(engine, type, result, expected);
    piece = result.piece;
  }
};

describe("RF-03 SRS: datos", () => {
  prueba.each(
    PIECES.flatMap((type) =>
      Object.entries(data.shapes[type]).map(([state, cells]) => [
        type,
        state,
        cells,
      ]),
    ),
  )("SRS-D01: forma de %s en estado %s", async (type, state, cells) => {
    const { PIECE_SHAPES } = await loadEngine();
    expect(sorted(PIECE_SHAPES[type][state])).toEqual(sorted(cells));
  });

  prueba("SRS-D02: kicks de J, L, S, T y Z", async () => {
    const { KICKS } = await loadEngine();
    expect(KICKS.JLSTZ).toEqual(data.kicks.JLSTZ);
  });

  prueba("SRS-D03: kicks de I", async () => {
    const { KICKS } = await loadEngine();
    expect(KICKS.I).toEqual(data.kicks.I);
  });

  prueba("SRS-D04: no hay tablas ni transiciones de más", async () => {
    const { KICKS } = await loadEngine();
    const keys = (table) => Object.keys(table).sort();
    expect(keys(KICKS)).toEqual(keys(data.kicks));
    expect(keys(KICKS.JLSTZ)).toEqual(keys(data.kicks.JLSTZ));
    expect(keys(KICKS.I)).toEqual(keys(data.kicks.I));
  });

  prueba.each(PIECES)("SRS-D05: aparición de %s", async (type) => {
    const { SPAWN_POSITIONS, pieceCells } = await loadEngine();
    expect(SPAWN_POSITIONS[type]).toEqual(data.spawn[type]);
    const [x, y] = data.spawn[type];
    expect(sorted(pieceCells({ type, state: "0", x, y }))).toEqual(
      sorted(data.spawnCells[type]),
    );
  });
});

describe("RF-03 SRS: entrada y salida", () => {
  prueba.each(cases.fourTurns)("$id: 4 giros horarios", checkSequence);
  prueba.each(cases.roundTrip)("$id: horario y antihorario", checkSequence);
  prueba.each(cases.rotations)(
    "$id: $piece $state $dir, gana el test $expect.kickTest",
    checkRotation,
  );
  prueba.each(cases.blocked)(
    "$id: $piece $state $dir, cancelada",
    checkRotation,
  );
  prueba.each(cases.oRotations)("$id: O $state $dir", checkRotation);
});

describe("RF-03 SRS: escenarios", () => {
  prueba.each(data.scenarios)("$id: $title", async (scenario) => {
    const { rotated, ...expected } = scenario.expect;
    await checkRotation({ ...scenario, expect: rotated ? expected : null });
  });
});
