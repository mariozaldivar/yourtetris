import { PIECE_TYPES } from "./bag.js";
import { BOARD_HEIGHT, BOARD_WIDTH } from "./constants.js";

/**
 * @typedef {"I"|"J"|"L"|"O"|"S"|"T"|"Z"} PieceType
 * @typedef {"0"|"R"|"2"|"L"} Rotation
 * @typedef {[x: number, y: number]} Cell
 * @typedef {{ type: PieceType, state: Rotation, x: number, y: number }} Piece
 * @typedef {number[]} Board Celdas por filas desde abajo; 0 es vacía y 1 a 7, la
 *   posición en `PIECE_TYPES` más 1.
 */

/** Celdas de cada pieza por estado, relativas a su caja. */
export const PIECE_SHAPES = {
  T: {
    0: [
      [0, 1],
      [1, 1],
      [1, 2],
      [2, 1],
    ],
    R: [
      [1, 0],
      [1, 1],
      [1, 2],
      [2, 1],
    ],
    2: [
      [0, 1],
      [1, 0],
      [1, 1],
      [2, 1],
    ],
    L: [
      [0, 1],
      [1, 0],
      [1, 1],
      [1, 2],
    ],
  },
  J: {
    0: [
      [0, 1],
      [0, 2],
      [1, 1],
      [2, 1],
    ],
    R: [
      [1, 0],
      [1, 1],
      [1, 2],
      [2, 2],
    ],
    2: [
      [0, 1],
      [1, 1],
      [2, 0],
      [2, 1],
    ],
    L: [
      [0, 0],
      [1, 0],
      [1, 1],
      [1, 2],
    ],
  },
  L: {
    0: [
      [0, 1],
      [1, 1],
      [2, 1],
      [2, 2],
    ],
    R: [
      [1, 0],
      [1, 1],
      [1, 2],
      [2, 0],
    ],
    2: [
      [0, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ],
    L: [
      [0, 2],
      [1, 0],
      [1, 1],
      [1, 2],
    ],
  },
  S: {
    0: [
      [0, 1],
      [1, 1],
      [1, 2],
      [2, 2],
    ],
    R: [
      [1, 1],
      [1, 2],
      [2, 0],
      [2, 1],
    ],
    2: [
      [0, 0],
      [1, 0],
      [1, 1],
      [2, 1],
    ],
    L: [
      [0, 1],
      [0, 2],
      [1, 0],
      [1, 1],
    ],
  },
  Z: {
    0: [
      [0, 2],
      [1, 1],
      [1, 2],
      [2, 1],
    ],
    R: [
      [1, 0],
      [1, 1],
      [2, 1],
      [2, 2],
    ],
    2: [
      [0, 1],
      [1, 0],
      [1, 1],
      [2, 0],
    ],
    L: [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 2],
    ],
  },
  I: {
    0: [
      [0, 2],
      [1, 2],
      [2, 2],
      [3, 2],
    ],
    R: [
      [2, 0],
      [2, 1],
      [2, 2],
      [2, 3],
    ],
    2: [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 1],
    ],
    L: [
      [1, 0],
      [1, 1],
      [1, 2],
      [1, 3],
    ],
  },
  O: {
    0: [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ],
    R: [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ],
    2: [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ],
    L: [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ],
  },
};

/** Offsets de wall kick por transición, en el orden en que se prueban. */
export const KICKS = {
  JLSTZ: {
    "0->R": [
      [0, 0],
      [-1, 0],
      [-1, 1],
      [0, -2],
      [-1, -2],
    ],
    "R->0": [
      [0, 0],
      [1, 0],
      [1, -1],
      [0, 2],
      [1, 2],
    ],
    "R->2": [
      [0, 0],
      [1, 0],
      [1, -1],
      [0, 2],
      [1, 2],
    ],
    "2->R": [
      [0, 0],
      [-1, 0],
      [-1, 1],
      [0, -2],
      [-1, -2],
    ],
    "2->L": [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, -2],
      [1, -2],
    ],
    "L->2": [
      [0, 0],
      [-1, 0],
      [-1, -1],
      [0, 2],
      [-1, 2],
    ],
    "L->0": [
      [0, 0],
      [-1, 0],
      [-1, -1],
      [0, 2],
      [-1, 2],
    ],
    "0->L": [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, -2],
      [1, -2],
    ],
  },
  I: {
    "0->R": [
      [0, 0],
      [-2, 0],
      [1, 0],
      [-2, -1],
      [1, 2],
    ],
    "R->0": [
      [0, 0],
      [2, 0],
      [-1, 0],
      [2, 1],
      [-1, -2],
    ],
    "R->2": [
      [0, 0],
      [-1, 0],
      [2, 0],
      [-1, 2],
      [2, -1],
    ],
    "2->R": [
      [0, 0],
      [1, 0],
      [-2, 0],
      [1, -2],
      [-2, 1],
    ],
    "2->L": [
      [0, 0],
      [2, 0],
      [-1, 0],
      [2, 1],
      [-1, -2],
    ],
    "L->2": [
      [0, 0],
      [-2, 0],
      [1, 0],
      [-2, -1],
      [1, 2],
    ],
    "L->0": [
      [0, 0],
      [1, 0],
      [-2, 0],
      [1, -2],
      [-2, 1],
    ],
    "0->L": [
      [0, 0],
      [-1, 0],
      [2, 0],
      [-1, 2],
      [2, -1],
    ],
  },
};

/** Posición de aparición de cada pieza, en estado `0`. */
export const SPAWN_POSITIONS = {
  J: [3, 19],
  L: [3, 19],
  S: [3, 19],
  T: [3, 19],
  Z: [3, 19],
  I: [3, 18],
  O: [4, 20],
};

const TURNS = {
  cw: { 0: "R", R: "2", 2: "L", L: "0" },
  ccw: { 0: "L", L: "2", 2: "R", R: "0" },
};

/**
 * Crea un tablero con las celdas indicadas ocupadas.
 * @param {Cell[]} cells
 * @returns {Board}
 */
export function boardFromCells(cells) {
  const board = new Array(BOARD_WIDTH * BOARD_HEIGHT).fill(0);
  for (const [x, y] of cells) board[y * BOARD_WIDTH + x] = 1;
  return board;
}

/**
 * Celdas absolutas que ocupa una pieza.
 * @param {Piece} piece
 * @returns {Cell[]}
 */
export function pieceCells({ type, state, x, y }) {
  return PIECE_SHAPES[type][state].map(([dx, dy]) => [x + dx, y + dy]);
}

/**
 * Indica si una celda está ocupada. Las paredes, el piso y el techo lo están.
 * @param {Board} board
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function isOccupied(board, x, y) {
  return (
    x < 0 ||
    x >= BOARD_WIDTH ||
    y < 0 ||
    y >= BOARD_HEIGHT ||
    board[y * BOARD_WIDTH + x] !== 0
  );
}

/**
 * Indica si una pieza cabe en el tablero.
 * @param {Board} board
 * @param {Piece} piece
 * @returns {boolean}
 */
export function fits(board, { type, state, x, y }) {
  for (const [dx, dy] of PIECE_SHAPES[type][state]) {
    if (isOccupied(board, x + dx, y + dy)) return false;
  }
  return true;
}

/**
 * Copia el tablero con una pieza fijada.
 * @param {Board} board
 * @param {Piece} piece
 * @returns {Board}
 */
export function placePiece(board, piece) {
  const next = board.slice();
  const value = PIECE_TYPES.indexOf(piece.type) + 1;
  for (const [x, y] of pieceCells(piece)) next[y * BOARD_WIDTH + x] = value;
  return next;
}

/**
 * Gira una pieza un cuarto de vuelta con las reglas de SRS.
 * @param {Board} board
 * @param {Piece} piece
 * @param {"cw"|"ccw"} dir
 * @returns {{ piece: Piece, kickTest: number|null } | null} La pieza girada y el
 *   test ganador (1 a 5; `null` para la O), o `null` si la rotación se cancela.
 */
export function tryRotate(board, piece, dir) {
  const state = TURNS[dir][piece.state];
  if (piece.type === "O") return { piece: { ...piece, state }, kickTest: null };
  const table = piece.type === "I" ? KICKS.I : KICKS.JLSTZ;
  const offsets = table[`${piece.state}->${state}`];
  for (let i = 0; i < offsets.length; i++) {
    const [dx, dy] = offsets[i];
    const turned = { ...piece, state, x: piece.x + dx, y: piece.y + dy };
    if (fits(board, turned)) return { piece: turned, kickTest: i + 1 };
  }
  return null;
}
