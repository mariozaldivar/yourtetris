/** Umbrales de RF-04b. */
export const GESTURE = Object.freeze({
  AXIS_LOCK_PX: 10,
  TAP_MAX_MS: 250,
  HARD_DROP_PX_PER_MS: 1,
  HOLD_PX: 40,
  /** Tiempo en que un soft drop que se acelera aún puede volverse hard drop. */
  FLICK_WINDOW_MS: 150,
});

/**
 * Reconoce los gestos táctiles de RF-04b. No toca el DOM: recibe contactos con
 * coordenadas en px y tiempos en ms, y entrega las acciones de cada tick.
 * @param {() => number} cellWidth Ancho actual de una celda en px.
 */
export function createGestures(cellWidth) {
  let pending = [];
  let touch = null;

  const end = () => {
    if (touch?.mode === "softDrop") pending.push("softDropOff");
    touch = null;
  };

  const isFast = (dy, ms) => dy >= GESTURE.HARD_DROP_PX_PER_MS * ms;

  const startGesture = (dx, dy, ms) => {
    if (Math.abs(dx) > Math.abs(dy)) touch.mode = "horizontal";
    else if (dy < 0) touch.mode = "up";
    else if (isFast(dy, ms)) {
      touch.mode = "done";
      pending.push("hardDrop");
    } else {
      touch.mode = "softDrop";
      pending.push("softDropOn");
    }
  };

  const followGesture = (dx, dy, ms) => {
    if (touch.mode === "horizontal") {
      const cells = Math.trunc(dx / cellWidth());
      const action = cells > touch.cells ? "right" : "left";
      for (let i = Math.abs(cells - touch.cells); i > 0; i--) {
        pending.push(action);
      }
      touch.cells = cells;
    } else if (touch.mode === "up" && -dy >= GESTURE.HOLD_PX) {
      touch.mode = "done";
      pending.push("hold");
    } else if (
      touch.mode === "softDrop" &&
      ms <= GESTURE.FLICK_WINDOW_MS &&
      isFast(dy, ms)
    ) {
      touch.mode = "done";
      pending.push("softDropOff", "hardDrop");
    }
  };

  const move = (id, x, y, time) => {
    if (touch?.id !== id) return;
    const dx = x - touch.x;
    const dy = y - touch.y;
    const ms = time - touch.time;
    if (touch.mode === null) {
      if (Math.hypot(dx, dy) < GESTURE.AXIS_LOCK_PX) return;
      startGesture(dx, dy, ms);
    }
    followGesture(dx, dy, ms);
  };

  return {
    /** Empieza un contacto. Se ignora si ya hay otro dedo en la pantalla. */
    down(id, x, y, time) {
      touch ??= { id, x, y, time, mode: null, cells: 0 };
    },

    move,

    /** Termina un contacto. */
    up(id, x, y, time) {
      if (touch?.id !== id) return;
      move(id, x, y, time);
      if (touch.mode === null && time - touch.time < GESTURE.TAP_MAX_MS) {
        pending.push("cw");
      }
      end();
    },

    /** El sistema canceló el contacto. */
    cancel(id) {
      if (touch?.id === id) end();
    },

    /** Olvida el contacto en curso sin generar acciones. */
    reset() {
      pending = [];
      touch = null;
    },

    /** @returns {import("@yourtetris/game-logic").Action[]} Acciones del tick. */
    tick() {
      const actions = pending;
      pending = [];
      return actions;
    },
  };
}
