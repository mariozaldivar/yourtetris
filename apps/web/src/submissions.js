import { LIMITS } from "@yourtetris/game-logic/protocol";
import { ApiError, isRetryable } from "./api/errors.js";

const KEY = "yt.pending";
const FIRST_DELAY_MS = 1000;
const MAX_DELAY_MS = 60_000;
const MAX_AGE_MS = LIMITS.GAME_TTL_SECONDS * 1000;
const FINAL_STATUS = [404, 410, 422];

/**
 * @typedef {object} Submission
 * @property {string} gameId
 * @property {string} scoreboardId
 * @property {string} nickname
 * @property {number} ticks
 * @property {[number, string][]} log
 */

/**
 * Entrega partidas firmadas. Cada una se guarda antes de enviarse y se reintenta
 * con esperas crecientes hasta que se acepte, se rechace o pasen 24 horas.
 * @param {object} options
 * @param {import("./api/index.js").ApiClient} options.api
 * @param {ReturnType<import("./storage.js").createStore>} options.store
 * @param {(submission: Submission, outcome: { result?: object, error?: Error, pending: boolean }) => void} options.onOutcome
 *   Se llama tras cada intento. `pending` indica si se volverá a intentar.
 * @param {() => number} [options.now]
 * @param {() => number} [options.random]
 * @param {(callback: () => void, ms: number) => void} [options.schedule]
 */
export function createSubmissions({
  api,
  store,
  onOutcome,
  now = Date.now,
  random = Math.random,
  schedule = (callback, ms) => setTimeout(callback, ms),
}) {
  const sending = new Set();
  const attempts = new Map();

  const all = () => store.get(KEY, []);
  const remove = (gameId) => {
    attempts.delete(gameId);
    store.set(
      KEY,
      all().filter((item) => item.gameId !== gameId),
    );
  };

  const send = async (gameId) => {
    const item = all().find((other) => other.gameId === gameId);
    if (!item || sending.has(gameId)) return;
    const { savedAt, scoreboardId, nickname, ticks, log } = item;
    const submission = { gameId, scoreboardId, nickname, ticks, log };
    if (now() - savedAt >= MAX_AGE_MS) {
      remove(gameId);
      onOutcome(submission, {
        error: new ApiError(410, "EXPIRED"),
        pending: false,
      });
      return;
    }
    sending.add(gameId);
    try {
      const result = await api.submitGame(gameId, { nickname, ticks, log });
      remove(gameId);
      onOutcome(submission, { result, pending: false });
    } catch (error) {
      if (FINAL_STATUS.includes(error.status)) remove(gameId);
      const pending = isRetryable(error);
      if (pending) {
        const tries = attempts.get(gameId) ?? 0;
        attempts.set(gameId, tries + 1);
        const delay = Math.min(FIRST_DELAY_MS * 2 ** tries, MAX_DELAY_MS);
        // Jitter: entre la mitad y el total de la espera.
        schedule(() => send(gameId), delay / 2 + (random() * delay) / 2);
      }
      onOutcome(submission, { error, pending });
    } finally {
      sending.delete(gameId);
    }
  };

  return {
    /**
     * Guarda una partida firmada y la envía.
     * @param {Submission} submission
     */
    async submit(submission) {
      store.set(KEY, [...all(), { ...submission, savedAt: now() }]);
      await send(submission.gameId);
    },

    /** Reintenta ya todas las entregas pendientes. */
    async retryAll() {
      await Promise.all(all().map(({ gameId }) => send(gameId)));
    },

    /** @returns {number} Entregas pendientes. */
    count: () => all().length,
  };
}
