import { BOARD_WIDTH, PIECE_TYPES, createGame, step } from "../src/index.js";

const CHECKPOINTS = 10;

/**
 * Resume un estado en una forma legible, para fixtures y depuración. `rows` va de
 * abajo hacia arriba, sin las filas vacías de encima.
 * @param {import("../src/game.js").GameState} state
 */
export function snapshot(state) {
  const rows = [];
  for (let i = 0; i < state.board.length; i += BOARD_WIDTH) {
    const row = state.board.slice(i, i + BOARD_WIDTH);
    rows.push(row.map((v) => (v === 0 ? "." : PIECE_TYPES[v - 1])).join(""));
  }
  while (rows.length > 0 && /^\.+$/.test(rows.at(-1))) rows.pop();
  const { piece } = state;
  return {
    tick: state.tick,
    score: state.score,
    lines: state.lines,
    level: state.level,
    hold: state.hold,
    queue: state.queue.join(""),
    piece: piece && [piece.type, piece.state, piece.x, piece.y],
    rows,
    gameOver: state.gameOver,
  };
}

/**
 * Re-juega una partida con `step` y devuelve el resumen de los ticks pedidos.
 * @param {{ seed: number, log: [number, string][], ticks: number }} game
 * @param {number[]} wanted Ticks en orden creciente.
 */
export function snapshotsAt({ seed, log, ticks }, wanted) {
  const result = [];
  let state = createGame(seed);
  let next = 0;
  for (let tick = 0; tick < ticks; tick++) {
    const actions = [];
    while (next < log.length && log[next][0] === tick) {
      actions.push(log[next++][1]);
    }
    state = step(state, actions);
    if (wanted.includes(state.tick)) result.push(snapshot(state));
  }
  return result;
}

/**
 * Arma el fixture de una partida terminada, con su resultado y 10 puntos de control.
 * @param {{ origin: string, seed: number, log: [number, string][], ticks: number }} game
 */
export function buildFixture({ origin, seed, log, ticks }) {
  const wanted = Array.from({ length: CHECKPOINTS }, (_, i) =>
    Math.trunc((ticks * (i + 1)) / CHECKPOINTS),
  );
  const checkpoints = snapshotsAt({ seed, log, ticks }, wanted);
  const { score, lines, level } = checkpoints.at(-1);
  return {
    origin,
    seed,
    ticks,
    result: { score, lines, level },
    checkpoints,
    log,
  };
}
