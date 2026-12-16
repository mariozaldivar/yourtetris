// Contrato compartido (PR-01 y PR-02 de docs/fases/fase-1-pruebas.md).
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { describe, expect, test } from "vitest";
import {
  ACTIONS,
  LIMITS,
  NICKNAME_PATTERN,
  REASONS,
  REASON_STATUS,
  SPEED_TOLERANCE,
  TICKS_PER_SECOND,
} from "../src/protocol.js";

describe("PR-01, RNF-07: protocolo", () => {
  test("acciones", () => {
    expect(ACTIONS).toEqual([
      "left",
      "right",
      "cw",
      "ccw",
      "hold",
      "hardDrop",
      "softDropOn",
      "softDropOff",
    ]);
  });

  test("límites", () => {
    expect(TICKS_PER_SECOND).toBe(60);
    expect(SPEED_TOLERANCE).toEqual({ PERCENT: 2, SECONDS: 2 });
    expect(LIMITS).toEqual({
      NICKNAME_MIN: 1,
      NICKNAME_MAX: 16,
      SCOREBOARD_NAME_MIN: 1,
      SCOREBOARD_NAME_MAX: 50,
      SCOREBOARDS_PER_CREATOR: 20,
      RANKING_SIZE: 100,
      HISTORY_PAGE_SIZE: 50,
      SUBMIT_BODY_MAX_BYTES: 1_000_000,
      LOG_MAX_ENTRIES: 100_000,
      GAME_TTL_SECONDS: 86_400,
      TICKS_MAX: 5_184_000,
    });
  });

  test.each([
    ["mario", true],
    ["Íñigo Peña-2", true],
    ["_", true],
    ["1234567890123456", true],
    ["", false],
    ["12345678901234567", false],
    [" mario", false],
    ["mario ", false],
    ["mario!", false],
    ["mario\n", false],
    ["\u{1F600}", false],
  ])("RF-07: nickname %j, válido: %s", (nickname, valid) => {
    expect(NICKNAME_PATTERN.test(nickname)).toBe(valid);
  });

  test("motivos de rechazo y su código HTTP", () => {
    expect(REASON_STATUS).toEqual({
      INVALID_REQUEST: 400,
      NOT_FOUND: 404,
      SCOREBOARD_NOT_FOUND: 404,
      LIMIT_REACHED: 409,
      EXPIRED: 410,
      TOO_LARGE: 413,
      INVALID_LOG: 422,
      ILLEGAL_ACTION: 422,
      NOT_GAME_OVER: 422,
      TOO_FAST: 422,
    });
    expect(Object.keys(REASONS)).toEqual(Object.keys(REASON_STATUS));
  });
});

describe("PR-02, RNF-03, RNF-10: reglas de ESLint", () => {
  const eslint = new ESLint({
    cwd: fileURLToPath(new URL("../../../", import.meta.url)),
  });
  const rulesBroken = async (filePath, code) => {
    const [{ messages }] = await eslint.lintText(code, { filePath });
    return messages.map(({ ruleId }) => ruleId);
  };
  const ENGINE = "packages/game-logic/src/ejemplo.js";
  const WEB = "apps/web/src/ejemplo.js";
  const API = "apps/api/src/ejemplo.js";

  test.each([
    [ENGINE, "export const a = Math.random();", "no-restricted-syntax"],
    [ENGINE, "export const a = Math.pow(2, 3);", "no-restricted-syntax"],
    [ENGINE, "export const a = 2 ** 3;", "no-restricted-syntax"],
    [ENGINE, "export const a = Math.sin(1);", "no-restricted-syntax"],
    [ENGINE, "export const a = Date.now();", "no-restricted-globals"],
    [ENGINE, "export const a = performance.now();", "no-undef"],
    [ENGINE, "export const a = process.env;", "no-undef"],
    [ENGINE, 'import "node:fs";', "no-restricted-imports"],
    [ENGINE, 'import "../../../apps/web/src/x.js";', "no-restricted-imports"],
    [ENGINE, "export function f() {}", "jsdoc/require-jsdoc"],
    [WEB, 'import "../../api/src/x.js";', "no-restricted-imports"],
    [API, 'import "@yourtetris/web";', "no-restricted-imports"],
  ])("en %s rechaza: %s", async (filePath, code, rule) => {
    expect(await rulesBroken(filePath, code)).toContain(rule);
  });

  test.each([
    [ENGINE, 'import "./x.js"; export const a = Math.imul(2, 3) >>> 0;'],
    [WEB, 'import "@yourtetris/game-logic"; performance.now();'],
    [API, 'import "zod"; Date.now();'],
  ])("en %s acepta: %s", async (filePath, code) => {
    expect(await rulesBroken(filePath, code)).toEqual([]);
  });
});
