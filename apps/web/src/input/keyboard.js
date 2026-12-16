const SIDES = ["left", "right"];

/**
 * Convierte teclas pulsadas en acciones del motor, con DAS y ARR medidos en ticks.
 * No toca el DOM: recibe códigos de tecla y entrega las acciones de cada tick.
 * @param {import("../settings.js").Settings} settings
 */
export function createKeyboard({ das, arr, keys }) {
  const controls = new Map(
    Object.entries(keys).flatMap(([control, codes]) =>
      codes.map((code) => [code, control]),
    ),
  );
  let pending = [];
  // Lados pulsados, del más antiguo al más reciente: solo se mueve el último.
  let sides = [];
  let heldTicks = 0;
  const down = new Set();

  return {
    /**
     * @param {string} code
     * @returns {string|undefined} Control al que está asignada la tecla.
     */
    controlFor: (code) => controls.get(code),

    /** @param {string} code */
    press(code) {
      const control = controls.get(code);
      if (!control || control === "pause" || down.has(code)) return;
      down.add(code);
      if (SIDES.includes(control)) {
        sides = [...sides.filter((side) => side !== control), control];
        heldTicks = -1;
      }
      pending.push(control === "softDrop" ? "softDropOn" : control);
    },

    /** @param {string} code */
    release(code) {
      const control = controls.get(code);
      if (!down.delete(code)) return;
      // Otra tecla del mismo control sigue pulsada.
      if (keys[control].some((other) => down.has(other))) return;
      if (control === "softDrop") pending.push("softDropOff");
      if (sides.at(-1) === control) heldTicks = -1;
      sides = sides.filter((side) => side !== control);
    },

    /** Suelta todas las teclas sin generar acciones. */
    reset() {
      pending = [];
      sides = [];
      down.clear();
    },

    /** @returns {import("@yourtetris/game-logic").Action[]} Acciones del tick. */
    tick() {
      const actions = pending;
      pending = [];
      if (sides.length > 0) {
        heldTicks++;
        const repeat = heldTicks - das;
        if (repeat >= 0 && repeat % arr === 0) actions.push(sides.at(-1));
      }
      return actions;
    },
  };
}
