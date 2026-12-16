const KEY = "yt.settings";

/** Acciones que se pueden asignar a una tecla, con su nombre en pantalla. */
export const CONTROLS = Object.freeze({
  left: "Izquierda",
  right: "Derecha",
  softDrop: "Bajar",
  hardDrop: "Caída directa",
  cw: "Girar a la derecha",
  ccw: "Girar a la izquierda",
  hold: "Guardar pieza",
  pause: "Pausa",
});

/** Límites de DAS y ARR, en ticks de 1/60 s. */
export const REPEAT_LIMITS = Object.freeze({
  das: { min: 1, max: 30 },
  arr: { min: 1, max: 10 },
});

/**
 * @typedef {object} Settings
 * @property {number} das Ticks antes de repetir.
 * @property {number} arr Ticks entre repeticiones.
 * @property {Record<keyof typeof CONTROLS, string[]>} keys Códigos de tecla.
 */

/** @type {Settings} */
export const DEFAULT_SETTINGS = Object.freeze({
  das: 10,
  arr: 2,
  keys: {
    left: ["ArrowLeft"],
    right: ["ArrowRight"],
    softDrop: ["ArrowDown"],
    hardDrop: ["Space"],
    cw: ["ArrowUp", "KeyX"],
    ccw: ["KeyZ"],
    hold: ["KeyC", "ShiftLeft", "ShiftRight"],
    pause: ["Escape"],
  },
});

const clamp = (value, { min, max }, fallback) =>
  Number.isInteger(value) ? Math.min(max, Math.max(min, value)) : fallback;

/**
 * Lee los ajustes guardados y completa los que falten.
 * @param {ReturnType<import("./storage.js").createStore>} store
 * @returns {Settings}
 */
export function loadSettings(store) {
  const saved = store.get(KEY, null) ?? {};
  const keys = {};
  for (const control of Object.keys(CONTROLS)) {
    const codes = saved.keys?.[control];
    keys[control] = Array.isArray(codes)
      ? codes.filter((code) => typeof code === "string")
      : [...DEFAULT_SETTINGS.keys[control]];
  }
  return {
    das: clamp(saved.das, REPEAT_LIMITS.das, DEFAULT_SETTINGS.das),
    arr: clamp(saved.arr, REPEAT_LIMITS.arr, DEFAULT_SETTINGS.arr),
    keys,
  };
}

/**
 * @param {ReturnType<import("./storage.js").createStore>} store
 * @param {Settings} settings
 */
export function saveSettings(store, settings) {
  store.set(KEY, settings);
}

/**
 * Asigna una tecla a un control y la quita de cualquier otro.
 * @param {Settings} settings
 * @param {keyof typeof CONTROLS} control
 * @param {string} code
 * @returns {Settings}
 */
export function assignKey(settings, control, code) {
  const keys = Object.fromEntries(
    Object.entries(settings.keys).map(([name, codes]) => [
      name,
      codes.filter((other) => other !== code),
    ]),
  );
  keys[control] = [code];
  return { ...settings, keys };
}
