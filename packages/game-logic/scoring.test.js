import { test } from "node:test";
import assert from "node:assert/strict";
import { lineClearScore } from "./scoring.js";

test("un tetris en nivel 1 vale 800", () => {
  assert.equal(lineClearScore(4, 1), 800);
});

test("el puntaje se multiplica por el nivel", () => {
  assert.equal(lineClearScore(1, 3), 300);
});

test("no completar líneas no da puntos", () => {
  assert.equal(lineClearScore(0, 5), 0);
});
