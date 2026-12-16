import { createStore } from "../src/storage.js";

/** `localStorage` en memoria. */
export function fakeStorage() {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
  };
}

/** Almacén nuevo y vacío. */
export const newStore = () => createStore(fakeStorage());

/** Reloj que solo avanza a mano. */
export function fakeClock(start = 1_765_700_000_000) {
  const clock = { time: start, now: () => clock.time };
  return clock;
}
