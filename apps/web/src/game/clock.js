import { TICKS_PER_SECOND } from "@yourtetris/game-logic/protocol";

// Un cuadro más largo que esto (pestaña congelada) no se recupera: el juego se
// retrasa en lugar de avanzar de golpe.
const MAX_FRAME_MS = 250;
// Absorbe el error de sumar duraciones decimales de cuadro.
const EPSILON = 1e-6;

/**
 * Reparte el tiempo real en ticks de 1/60 s, sin importar el refresco de la pantalla.
 */
export function createClock() {
  let last = null;
  let elapsedMs = 0;
  let done = 0;
  return {
    /**
     * @param {number} now Hora del cuadro en ms.
     * @returns {number} Ticks que hay que simular en este cuadro.
     */
    frame(now) {
      if (last !== null) elapsedMs += Math.min(now - last, MAX_FRAME_MS);
      last = now;
      const due = Math.floor((elapsedMs * TICKS_PER_SECOND) / 1000 + EPSILON);
      const ticks = due - done;
      done = due;
      return ticks;
    },
    /** Detiene la cuenta: el tiempo hasta el siguiente cuadro no avanza el juego. */
    stop() {
      last = null;
    },
  };
}
