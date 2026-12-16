import { isOccupied } from "./srs.js";

/** @typedef {"none"|"mini"|"full"} TSpin */

const LINE_POINTS = [0, 100, 300, 500, 800];
const TSPIN_POINTS = [400, 800, 1200, 1600];
const MINI_TSPIN_POINTS = [100, 200, 400];
const COMBO_POINTS = 50;

/** Puntos por celda recorrida con soft drop. */
export const SOFT_DROP_POINTS = 1;

/** Puntos por celda recorrida con hard drop. */
export const HARD_DROP_POINTS = 2;

// Esquinas de la caja de la T: las dos del lado al que apunta y las dos traseras.
const TSPIN_CORNERS = {
  0: {
    front: [
      [0, 2],
      [2, 2],
    ],
    back: [
      [0, 0],
      [2, 0],
    ],
  },
  R: {
    front: [
      [2, 2],
      [2, 0],
    ],
    back: [
      [0, 2],
      [0, 0],
    ],
  },
  2: {
    front: [
      [0, 0],
      [2, 0],
    ],
    back: [
      [0, 2],
      [2, 2],
    ],
  },
  L: {
    front: [
      [0, 2],
      [0, 0],
    ],
    back: [
      [2, 2],
      [2, 0],
    ],
  },
};

/**
 * Puntos por limpiar líneas sin T-spin, back-to-back ni combo.
 * @param {number} lines Líneas limpiadas, de 0 a 4.
 * @param {number} level
 * @returns {number}
 */
export function lineClearScore(lines, level) {
  return LINE_POINTS[lines] * level;
}

/**
 * Clasifica un T-spin con la regla de las 3 esquinas. Solo aplica si el último
 * movimiento de la pieza fue una rotación.
 * @param {import("./srs.js").Board} board Tablero antes de fijar la pieza.
 * @param {import("./srs.js").Piece} piece
 * @param {number|null} kickTest Test de kick con que ganó esa rotación.
 * @returns {TSpin}
 */
export function detectTSpin(board, piece, kickTest) {
  if (piece.type !== "T") return "none";
  const count = (corners) =>
    corners.filter(([x, y]) => isOccupied(board, piece.x + x, piece.y + y))
      .length;
  const { front, back } = TSPIN_CORNERS[piece.state];
  const frontCount = count(front);
  if (frontCount + count(back) < 3) return "none";
  return frontCount === 2 || kickTest === 5 ? "full" : "mini";
}

/**
 * Puntúa una pieza recién fijada.
 * @param {object} lock
 * @param {number} lock.lines Líneas limpiadas, de 0 a 4.
 * @param {TSpin} lock.tspin
 * @param {number} lock.level Nivel antes de limpiar.
 * @param {boolean} lock.backToBack Si la última limpieza fue Tetris o T-spin.
 * @param {number} lock.combo Piezas anteriores seguidas que limpiaron líneas.
 * @returns {{ points: number, backToBack: boolean, combo: number }} Los puntos y
 *   los contadores para la pieza siguiente.
 */
export function scoreLock({ lines, tspin, level, backToBack, combo }) {
  let points = lineClearScore(lines, level);
  if (tspin === "full") points = TSPIN_POINTS[lines] * level;
  if (tspin === "mini") points = MINI_TSPIN_POINTS[lines] * level;
  if (lines === 0) return { points, backToBack, combo: 0 };

  const difficult = lines === 4 || tspin !== "none";
  if (difficult && backToBack) points = Math.trunc((points * 3) / 2);
  points += COMBO_POINTS * combo * level;
  return { points, backToBack: difficult, combo: combo + 1 };
}
