import { expect, test } from "vitest";

const prueba = test;

const SCORING = "../src/scoring.js";
const loadScoring = () => import(/* @vite-ignore */ SCORING);

prueba("RF-03: un tetris en nivel 1 vale 800", async () => {
  const { lineClearScore } = await loadScoring();
  expect(lineClearScore(4, 1)).toBe(800);
});

prueba("RF-03: el puntaje se multiplica por el nivel", async () => {
  const { lineClearScore } = await loadScoring();
  expect(lineClearScore(1, 3)).toBe(300);
});

prueba("RF-03: no completar líneas no da puntos", async () => {
  const { lineClearScore } = await loadScoring();
  expect(lineClearScore(0, 5)).toBe(0);
});
