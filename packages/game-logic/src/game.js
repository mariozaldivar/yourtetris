import { shuffleBag } from "./bag.js";
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  FULL_SPEED_LEVEL,
  GRAVITY,
  GRAVITY_ONE,
  LINES_PER_LEVEL,
  LOCK_DELAY_STEP,
  LOCK_DELAY_TICKS,
  MAX_LEVEL,
  MAX_LOCK_RESETS,
  QUEUE_SIZE,
  SOFT_DROP_FACTOR,
  VISIBLE_HEIGHT,
} from "./constants.js";
import { REASONS } from "./protocol.js";
import {
  HARD_DROP_POINTS,
  SOFT_DROP_POINTS,
  detectTSpin,
  scoreLock,
} from "./scoring.js";
import {
  SPAWN_POSITIONS,
  boardFromCells,
  fits,
  pieceCells,
  placePiece,
  tryRotate,
} from "./srs.js";

/**
 * Estado completo de una partida. Es serializable con JSON y no se modifica:
 * cada tick produce un estado nuevo.
 * @typedef {object} GameState
 * @property {number} tick Ticks simulados.
 * @property {number} rng Estado uint32 del PRNG.
 * @property {import("./srs.js").Board} board Sin la pieza activa.
 * @property {import("./srs.js").Piece|null} piece Pieza activa; `null` en game over.
 * @property {import("./srs.js").PieceType[]} queue Las 5 piezas siguientes.
 * @property {import("./srs.js").PieceType[]} bag Resto de la bolsa, tras la cola.
 * @property {import("./srs.js").PieceType|null} hold
 * @property {boolean} holdUsed Si ya se usó el hold con la pieza activa.
 * @property {boolean} softDrop
 * @property {number} gravity Fracción de fila acumulada, en 1/65536.
 * @property {number} lockTicks Ticks seguidos apoyada.
 * @property {number} lockResets Reinicios gastados del lock delay.
 * @property {number} lowestY Menor `y` que ha alcanzado la pieza activa.
 * @property {boolean} lastMoveRotated Si el último movimiento fue una rotación.
 * @property {number|null} lastKickTest Test de kick de esa rotación.
 * @property {number} score
 * @property {number} lines
 * @property {number} level
 * @property {number} combo Piezas seguidas que han limpiado líneas.
 * @property {boolean} backToBack
 * @property {LockResult|null} lastLock Última pieza fijada. Solo informa a la
 *   interfaz: ninguna regla la usa.
 * @property {boolean} gameOver
 */

/**
 * Resultado de fijar una pieza.
 * @typedef {object} LockResult
 * @property {import("./srs.js").Piece} piece
 * @property {number[]} rows Filas limpiadas, en coordenadas de antes de limpiarlas.
 * @property {import("./scoring.js").TSpin} tspin
 * @property {number} points Sin los puntos de soft drop y hard drop.
 * @property {number} combo Piezas seguidas que han limpiado líneas, con esta.
 * @property {boolean} backToBack Si los puntos llevan el bono de back-to-back.
 */

/** @typedef {import("./protocol.js").Action} Action */

const levelFor = (lines) =>
  Math.min(MAX_LEVEL, 1 + Math.trunc(lines / LINES_PER_LEVEL));

const speedLevel = (level) => Math.min(FULL_SPEED_LEVEL, level);

/**
 * Ticks que una pieza pasa apoyada antes de fijarse.
 * @param {number} level
 * @returns {number}
 */
export const lockDelay = (level) =>
  LOCK_DELAY_TICKS - LOCK_DELAY_STEP * (level - speedLevel(level));

// Las funciones siguientes modifican `draft`, la copia del estado que crea cada
// función pública. Los arreglos y la pieza siempre se reemplazan, nunca se editan.

function takeNext(draft) {
  const [type, ...queue] = draft.queue;
  if (draft.bag.length === 0) {
    const { bag, rng } = shuffleBag(draft.rng);
    draft.bag = bag;
    draft.rng = rng;
  }
  const [last, ...bag] = draft.bag;
  draft.queue = [...queue, last];
  draft.bag = bag;
  return type;
}

function endGame(draft) {
  draft.piece = null;
  draft.gameOver = true;
}

function spawn(draft, type) {
  const [x, y] = SPAWN_POSITIONS[type];
  draft.piece = { type, state: "0", x, y };
  draft.gravity = 0;
  draft.lockTicks = 0;
  draft.lockResets = 0;
  draft.lowestY = y;
  draft.lastMoveRotated = false;
  draft.lastKickTest = null;
  // Block out: la pieza nueva aparece encimada.
  if (!fits(draft.board, draft.piece)) endGame(draft);
}

function clearLines(board) {
  const kept = [];
  const rows = [];
  for (let y = 0; y < BOARD_HEIGHT; y++) {
    const row = board.slice(y * BOARD_WIDTH, (y + 1) * BOARD_WIDTH);
    if (row.includes(0)) kept.push(row);
    else rows.push(y);
  }
  if (rows.length === 0) return { board, rows };
  const empty = new Array(rows.length * BOARD_WIDTH).fill(0);
  return { board: kept.flat().concat(empty), rows };
}

function lockPiece(draft) {
  const { board, piece } = draft;
  const tspin = draft.lastMoveRotated
    ? detectTSpin(board, piece, draft.lastKickTest)
    : "none";
  const placed = placePiece(board, piece);

  // Lock out: la pieza se fija completa fuera del área visible.
  if (pieceCells(piece).every(([, y]) => y >= VISIBLE_HEIGHT)) {
    draft.board = placed;
    endGame(draft);
    return;
  }

  const cleared = clearLines(placed);
  const lines = cleared.rows.length;
  const result = scoreLock({
    lines,
    tspin,
    level: speedLevel(draft.level),
    backToBack: draft.backToBack,
    combo: draft.combo,
  });
  draft.lastLock = {
    piece,
    rows: cleared.rows,
    tspin,
    points: result.points,
    combo: result.combo,
    backToBack: lines > 0 && draft.backToBack && result.backToBack,
  };
  draft.board = cleared.board;
  draft.score += result.points;
  draft.backToBack = result.backToBack;
  draft.combo = result.combo;
  draft.lines += lines;
  draft.level = levelFor(draft.lines);
  draft.holdUsed = false;
  spawn(draft, takeNext(draft));
}

function pieceBelow(draft) {
  return { ...draft.piece, y: draft.piece.y - 1 };
}

// Baja la pieza una fila si cabe. Solo una fila nueva reinicia el lock delay, para
// que no se pueda alargar sin fin subiendo la pieza con kicks.
function fallOne(draft) {
  const below = pieceBelow(draft);
  if (!fits(draft.board, below)) return false;
  draft.piece = below;
  draft.lastMoveRotated = false;
  if (below.y < draft.lowestY) {
    draft.lowestY = below.y;
    draft.lockTicks = 0;
  }
  return true;
}

function resetLockDelay(draft) {
  if (draft.lockTicks > 0 && draft.lockResets < MAX_LOCK_RESETS) {
    draft.lockTicks = 0;
    draft.lockResets++;
  }
}

function shift(draft, dx) {
  const moved = { ...draft.piece, x: draft.piece.x + dx };
  if (!fits(draft.board, moved)) return;
  draft.piece = moved;
  draft.lastMoveRotated = false;
  resetLockDelay(draft);
}

function rotate(draft, dir) {
  const result = tryRotate(draft.board, draft.piece, dir);
  if (result === null) return;
  draft.piece = result.piece;
  draft.lastMoveRotated = true;
  draft.lastKickTest = result.kickTest;
  draft.lowestY = Math.min(draft.lowestY, result.piece.y);
  resetLockDelay(draft);
}

function hold(draft) {
  const held = draft.hold;
  draft.hold = draft.piece.type;
  draft.holdUsed = true;
  spawn(draft, held ?? takeNext(draft));
}

function hardDrop(draft) {
  while (fallOne(draft)) draft.score += HARD_DROP_POINTS;
  lockPiece(draft);
}

const APPLY = {
  left: (draft) => shift(draft, -1),
  right: (draft) => shift(draft, 1),
  cw: (draft) => rotate(draft, "cw"),
  ccw: (draft) => rotate(draft, "ccw"),
  hold,
  hardDrop,
  softDropOn: (draft) => {
    draft.softDrop = true;
  },
  softDropOff: (draft) => {
    draft.softDrop = false;
  },
};

// Aplica en orden las acciones legales y descarta las demás. `reason` es el motivo
// de la primera descartada.
function applyActions(draft, actions) {
  const legal = [];
  let reason = null;
  for (const action of actions) {
    if (draft.gameOver) {
      reason ??= REASONS.INVALID_LOG;
    } else if (action === "hold" && draft.holdUsed) {
      reason ??= REASONS.ILLEGAL_ACTION;
    } else {
      APPLY[action](draft);
      legal.push(action);
    }
  }
  return { legal, reason };
}

function applyGravity(draft) {
  const factor = draft.softDrop ? SOFT_DROP_FACTOR : 1;
  draft.gravity += GRAVITY[speedLevel(draft.level) - 1] * factor;
  while (draft.gravity >= GRAVITY_ONE && fallOne(draft)) {
    draft.gravity -= GRAVITY_ONE;
    if (draft.softDrop) draft.score += SOFT_DROP_POINTS;
  }
}

function applyLockDelay(draft) {
  if (fits(draft.board, pieceBelow(draft))) return;
  draft.gravity = 0;
  draft.lockTicks++;
  if (draft.lockTicks >= lockDelay(draft.level)) lockPiece(draft);
}

/**
 * Avanza un tick e informa si alguna acción no era legal.
 * @param {GameState} state
 * @param {Action[]} actions
 * @returns {{ state: GameState, reason: "ILLEGAL_ACTION"|"INVALID_LOG"|null }}
 */
export function advance(state, actions) {
  const draft = { ...state };
  const { reason } = applyActions(draft, actions);
  if (state.gameOver) return { state, reason };
  if (!draft.gameOver) {
    applyGravity(draft);
    applyLockDelay(draft);
  }
  draft.tick++;
  return { state: draft, reason };
}

/**
 * Crea una partida nueva.
 * @param {number} seed Semilla uint32.
 * @returns {GameState}
 */
export function createGame(seed) {
  return createScenario({ seed });
}

/**
 * Crea un estado a medida, para pruebas y depuración.
 * @param {object} [scenario]
 * @param {number} [scenario.seed]
 * @param {import("./srs.js").Cell[]} [scenario.cells] Celdas ocupadas.
 * @param {import("./srs.js").Piece} [scenario.piece] Pieza activa; si falta, la
 *   primera de la bolsa.
 * @param {number} [scenario.level]
 * @param {number} [scenario.lines] Si falta, el mínimo del nivel.
 * @param {import("./srs.js").PieceType|null} [scenario.hold]
 * @param {boolean} [scenario.backToBack]
 * @param {number} [scenario.combo]
 * @returns {GameState}
 */
export function createScenario({
  seed = 0,
  cells = [],
  piece,
  level = 1,
  lines = (level - 1) * LINES_PER_LEVEL,
  hold: held = null,
  backToBack = false,
  combo = 0,
} = {}) {
  const { bag, rng } = shuffleBag(seed >>> 0);
  const draft = {
    tick: 0,
    rng,
    board: boardFromCells(cells),
    piece: null,
    queue: bag.slice(0, QUEUE_SIZE),
    bag: bag.slice(QUEUE_SIZE),
    hold: held,
    holdUsed: false,
    softDrop: false,
    gravity: 0,
    lockTicks: 0,
    lockResets: 0,
    lowestY: 0,
    lastMoveRotated: false,
    lastKickTest: null,
    score: 0,
    lines,
    level,
    combo,
    backToBack,
    lastLock: null,
    gameOver: false,
  };
  spawn(draft, takeNext(draft));
  if (piece) {
    draft.piece = { ...piece };
    draft.lowestY = piece.y;
    draft.gameOver = false;
  }
  return draft;
}

/**
 * Avanza la partida un tick: aplica las acciones en orden, luego la gravedad y al
 * final el lock delay. Ignora las acciones ilegales y no modifica `state`.
 * @param {GameState} state
 * @param {Action[]} actions
 * @returns {GameState} El mismo estado si la partida ya terminó.
 */
export function step(state, actions) {
  return advance(state, actions).state;
}

/**
 * Posición donde caería la pieza activa con un hard drop (ghost piece).
 * @param {GameState} state
 * @returns {import("./srs.js").Piece|null} `null` si no hay pieza activa.
 */
export function ghostPiece(state) {
  let ghost = state.piece;
  while (ghost && fits(state.board, { ...ghost, y: ghost.y - 1 })) {
    ghost = { ...ghost, y: ghost.y - 1 };
  }
  return ghost;
}

/**
 * Filtra las acciones de un tick que el jugador puede realizar, teniendo en cuenta
 * el efecto de las anteriores. El cliente la usa antes de `step` y de escribir el log.
 * @param {GameState} state
 * @param {Action[]} actions
 * @returns {Action[]}
 */
export function filterLegal(state, actions) {
  return applyActions({ ...state }, actions).legal;
}
