import { advance, createGame } from "./game.js";
import { ACTIONS, REASONS } from "./protocol.js";

/**
 * @typedef {object} ReplayResult
 * @property {boolean} ok Si el log es legal y coincide con su tick final.
 * @property {number} score
 * @property {number} lines
 * @property {number} level
 * @property {number} ticks Ticks simulados.
 * @property {boolean} gameOver
 * @property {"INVALID_LOG"|"ILLEGAL_ACTION"} [reason] Solo si `ok` es `false`.
 */

const KNOWN_ACTIONS = new Set(ACTIONS);

function isValidLog(log, ticks) {
  if (!Number.isInteger(ticks) || ticks < 1 || !Array.isArray(log))
    return false;
  let previous = 0;
  for (const entry of log) {
    if (!Array.isArray(entry) || entry.length !== 2) return false;
    const [tick, action] = entry;
    if (!Number.isInteger(tick) || tick < previous || tick >= ticks)
      return false;
    if (!KNOWN_ACTIONS.has(action)) return false;
    previous = tick;
  }
  return true;
}

/**
 * Re-juega una partida desde su semilla hasta su tick final.
 * @param {number} seed Semilla uint32.
 * @param {import("./protocol.js").LogEntry[]} log
 * @param {number} ticks Tick final: número total de ticks simulados.
 * @returns {ReplayResult}
 */
export function replay(seed, log, ticks) {
  let state = createGame(seed);
  const finish = (reason) => ({
    ok: reason === null,
    score: state.score,
    lines: state.lines,
    level: state.level,
    ticks: state.tick,
    gameOver: state.gameOver,
    ...(reason !== null && { reason }),
  });
  if (!isValidLog(log, ticks)) return finish(REASONS.INVALID_LOG);

  let next = 0;
  for (let tick = 0; tick < ticks; tick++) {
    // La partida terminó antes del tick final.
    if (state.gameOver) return finish(REASONS.INVALID_LOG);
    const actions = [];
    while (next < log.length && log[next][0] === tick) {
      actions.push(log[next][1]);
      next++;
    }
    const result = advance(state, actions);
    state = result.state;
    if (result.reason !== null) return finish(result.reason);
  }
  return finish(null);
}
