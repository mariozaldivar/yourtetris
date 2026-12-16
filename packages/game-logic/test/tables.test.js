// Tablas de puntuación y constantes (GL-T01 a GL-T07 de docs/fases/fase-1-pruebas.md).
import { describe, expect, test } from "vitest";
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  GRAVITY,
  LOCK_DELAY_TICKS,
  MAX_LOCK_RESETS,
  QUEUE_SIZE,
  SOFT_DROP_FACTOR,
  scoreLock,
} from "../src/index.js";

const points = (lock) =>
  scoreLock({
    lines: 0,
    tspin: "none",
    level: 1,
    backToBack: false,
    combo: 0,
    ...lock,
  }).points;

describe("RF-03: tablas", () => {
  test.each([
    ["sin líneas", 0, "none", 0],
    ["Single", 1, "none", 100],
    ["Double", 2, "none", 300],
    ["Triple", 3, "none", 500],
    ["Tetris", 4, "none", 800],
    ["T-spin mini", 0, "mini", 100],
    ["T-spin mini Single", 1, "mini", 200],
    ["T-spin mini Double", 2, "mini", 400],
    ["T-spin", 0, "full", 400],
    ["T-spin Single", 1, "full", 800],
    ["T-spin Double", 2, "full", 1200],
    ["T-spin Triple", 3, "full", 1600],
  ])("GL-T01: %s a nivel 1", (_, lines, tspin, expected) => {
    expect(points({ lines, tspin })).toBe(expected);
  });

  test.each([
    ["Single a nivel 3", { lines: 1, level: 3 }, 300],
    ["Tetris a nivel 20", { lines: 4, level: 20 }, 16000],
  ])("GL-T02: %s", (_, lock, expected) => {
    expect(points(lock)).toBe(expected);
  });

  test.each([
    ["Tetris", { lines: 4 }, 1200],
    ["T-spin Single", { lines: 1, tspin: "full" }, 1200],
    ["T-spin Double", { lines: 2, tspin: "full" }, 1800],
    ["T-spin mini Single", { lines: 1, tspin: "mini" }, 300],
    ["Single, que no lo aprovecha", { lines: 1 }, 100],
  ])("GL-T03: back-to-back con %s", (_, lock, expected) => {
    expect(points({ ...lock, backToBack: true })).toBe(expected);
  });

  test.each([
    ["Tetris", { lines: 4 }, false, true],
    ["T-spin mini Single", { lines: 1, tspin: "mini" }, false, true],
    ["Single", { lines: 1 }, true, false],
    ["T-spin sin línea", { tspin: "full" }, true, true],
    ["T-spin sin línea", { tspin: "full" }, false, false],
    ["pieza sin líneas", {}, true, true],
  ])("GL-T03: %s deja el back-to-back", (_, lock, before, after) => {
    const base = { lines: 0, tspin: "none", level: 1, combo: 0 };
    const result = scoreLock({ ...base, ...lock, backToBack: before });
    expect(result.backToBack).toBe(after);
  });

  test.each([
    [{ lines: 1, combo: 0 }, 100],
    [{ lines: 1, combo: 1 }, 150],
    [{ lines: 1, combo: 2 }, 200],
    [{ lines: 1, combo: 1, level: 2 }, 300],
  ])("GL-T04: combo %o", (lock, expected) => {
    expect(points(lock)).toBe(expected);
  });

  test("GL-T05: el back-to-back no multiplica el combo", () => {
    expect(points({ lines: 4, backToBack: true, combo: 2 })).toBe(1300);
  });

  test("GL-T06: tabla de gravedad", () => {
    expect(GRAVITY).toEqual([
      1092, 1377, 1768, 2310, 3075, 4168, 5758, 8106, 11634, 17026, 25415,
      38708, 60168, 95483, 154742, 256186, 433424, 749596, 1310720, 1310720,
    ]);
  });

  test("GL-T07: constantes", () => {
    expect([BOARD_WIDTH, BOARD_HEIGHT]).toEqual([10, 40]);
    expect(LOCK_DELAY_TICKS).toBe(30);
    expect(MAX_LOCK_RESETS).toBe(15);
    expect(SOFT_DROP_FACTOR).toBe(20);
    expect(QUEUE_SIZE).toBe(5);
  });
});
