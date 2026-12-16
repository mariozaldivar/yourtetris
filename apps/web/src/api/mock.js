import { replay } from "@yourtetris/game-logic";
import {
  GAME_STATUS,
  LIMITS,
  NICKNAME_PATTERN,
  REASONS,
  REASON_STATUS,
  SPEED_TOLERANCE,
  TICKS_PER_SECOND,
} from "@yourtetris/game-logic/protocol";
import { ApiError, NetworkError } from "./errors.js";

const KEY = "yt.mock";

/** Scoreboard que siempre existe, accesible en `/s/demo`. */
export const DEMO_ID = "demo";

const DEMO_USER = { userId: "usuario-demo", name: "Creador de prueba" };

const fail = (reason) => {
  throw new ApiError(REASON_STATUS[reason], reason);
};

/**
 * @typedef {object} Fault Fallo simulado, de `?mock=<fallo>` o `?mock=<método>:<fallo>`.
 * @property {string} method Método de la API al que se aplica.
 * @property {string} kind `offline` o un código HTTP.
 */

/**
 * Lee el fallo simulado de la URL. Sin método, se aplica a `submitGame`.
 * @param {string} search
 * @returns {Fault|null}
 */
export function parseFault(search) {
  const value = new URLSearchParams(search).get("mock");
  if (!value) return null;
  const [kind, method = "submitGame"] = value.split(":").reverse();
  return { method, kind };
}

const REASON_BY_STATUS = {
  400: REASONS.INVALID_REQUEST,
  404: REASONS.NOT_FOUND,
  409: REASONS.LIMIT_REACHED,
  410: REASONS.EXPIRED,
  413: REASONS.TOO_LARGE,
  422: REASONS.INVALID_LOG,
};

/**
 * API simulada: cumple el contrato de docs/spec/05-api.md en el navegador, con los
 * datos en `localStorage`. Solo se usa en desarrollo y en pruebas.
 * @param {object} options
 * @param {ReturnType<import("../storage.js").createStore>} options.store
 * @param {() => number} [options.now] Hora en ms.
 * @param {() => Fault|null} [options.fault]
 * @param {string} [options.origin] Origen de los enlaces.
 */
export function createMockApi({
  store,
  now = Date.now,
  fault = () => null,
  origin = "",
}) {
  const load = () =>
    store.get(KEY, null) ?? {
      user: null,
      scoreboards: {
        [DEMO_ID]: { name: "Demo", createdAt: now(), ownerId: null },
      },
      games: {},
    };
  const save = (db) => store.set(KEY, db);

  const urlFor = (sid) => `${origin}/s/${sid}`;
  const ranking = (db, sid) =>
    Object.entries(db.games)
      .filter(
        ([, game]) =>
          game.scoreboardId === sid && game.status === GAME_STATUS.FINISHED,
      )
      .map(([gameId, game]) => ({ gameId, ...game }))
      .sort((a, b) => b.score - a.score);
  const rankOf = (entries, score) =>
    1 + entries.filter((entry) => entry.score > score).length;

  const scoreboard = (db, sid) =>
    (Object.hasOwn(db.scoreboards, sid) && db.scoreboards[sid]) ||
    fail(REASONS.SCOREBOARD_NOT_FOUND);
  const signedUser = (db) => {
    if (!db.user) throw new ApiError(401);
    return db.user;
  };
  const ownScoreboard = (db, sid) => {
    const { userId } = signedUser(db);
    const found = scoreboard(db, sid);
    return found.ownerId === userId
      ? found
      : fail(REASONS.SCOREBOARD_NOT_FOUND);
  };
  const validName = (name) => {
    const length = typeof name === "string" ? [...name.trim()].length : 0;
    return length >= LIMITS.SCOREBOARD_NAME_MIN &&
      length <= LIMITS.SCOREBOARD_NAME_MAX
      ? name.trim()
      : fail(REASONS.INVALID_REQUEST);
  };

  const accepted = (db, game) => ({
    status: "accepted",
    score: game.score,
    lines: game.lines,
    level: game.level,
    rank: rankOf(ranking(db, game.scoreboardId), game.score),
  });

  const methods = {
    async getScoreboard(sid) {
      const db = load();
      const { name, createdAt } = scoreboard(db, sid);
      const entries = ranking(db, sid);
      return {
        scoreboardId: sid,
        name,
        createdAt,
        entries: entries
          .slice(0, LIMITS.RANKING_SIZE)
          .map(({ gameId, nickname, score, lines, level, finishedAt }) => ({
            rank: rankOf(entries, score),
            gameId,
            nickname,
            score,
            lines,
            level,
            finishedAt,
          })),
      };
    },

    async startGame(sid) {
      const db = load();
      scoreboard(db, sid);
      const gameId = crypto.randomUUID();
      const [seed] = crypto.getRandomValues(new Uint32Array(1));
      const startedAt = now();
      const expiresAt = Math.floor(startedAt / 1000) + LIMITS.GAME_TTL_SECONDS;
      db.games[gameId] = {
        scoreboardId: sid,
        seed,
        status: GAME_STATUS.OPEN,
        startedAt,
        expiresAt,
        userId: db.user?.userId ?? null,
      };
      // Equivale al TTL de DynamoDB: las partidas abandonadas no se acumulan.
      for (const [id, game] of Object.entries(db.games)) {
        if (game.expiresAt * 1000 <= startedAt) delete db.games[id];
      }
      save(db);
      return { gameId, seed, startedAt, expiresAt };
    },

    async submitGame(gameId, { nickname, ticks, log }) {
      const db = load();
      if (
        !NICKNAME_PATTERN.test(nickname) ||
        !Number.isInteger(ticks) ||
        ticks < 1 ||
        ticks > LIMITS.TICKS_MAX
      ) {
        fail(REASONS.INVALID_REQUEST);
      }
      if (log.length > LIMITS.LOG_MAX_ENTRIES) fail(REASONS.TOO_LARGE);
      const game = Object.hasOwn(db.games, gameId)
        ? db.games[gameId]
        : fail(REASONS.NOT_FOUND);
      // Una segunda entrega recibe el resultado guardado y no cambia nada.
      if (game.status === GAME_STATUS.FINISHED) return accepted(db, game);
      if (game.expiresAt * 1000 <= now()) fail(REASONS.EXPIRED);
      scoreboard(db, game.scoreboardId);

      const result = replay(game.seed, log, ticks);
      if (!result.ok) fail(result.reason);
      if (!result.gameOver) fail(REASONS.NOT_GAME_OVER);
      const allowed =
        ((now() - game.startedAt) / 1000) *
          (1 + SPEED_TOLERANCE.PERCENT / 100) +
        SPEED_TOLERANCE.SECONDS;
      if (ticks / TICKS_PER_SECOND > allowed) fail(REASONS.TOO_FAST);

      const { score, lines, level } = result;
      const { scoreboardId, seed, startedAt, userId } = game;
      const finished = {
        scoreboardId,
        seed,
        startedAt,
        userId,
        status: GAME_STATUS.FINISHED,
        finishedAt: now(),
        nickname,
        score,
        lines,
        level,
        ticks,
      };
      db.games[gameId] = finished;
      save(db);
      return accepted(db, finished);
    },

    async listScoreboards() {
      const db = load();
      const { userId } = signedUser(db);
      return {
        scoreboards: Object.entries(db.scoreboards)
          .filter(([, { ownerId }]) => ownerId === userId)
          .map(([scoreboardId, { name, createdAt }]) => {
            const entries = ranking(db, scoreboardId);
            return {
              scoreboardId,
              name,
              url: urlFor(scoreboardId),
              createdAt,
              gamesCount: entries.length,
              bestScore: entries[0]?.score ?? 0,
            };
          })
          .sort((a, b) => b.createdAt - a.createdAt),
      };
    },

    async createScoreboard(name) {
      const db = load();
      const { userId } = signedUser(db);
      const clean = validName(name);
      const owned = Object.values(db.scoreboards).filter(
        ({ ownerId }) => ownerId === userId,
      );
      if (owned.length >= LIMITS.SCOREBOARDS_PER_CREATOR) {
        fail(REASONS.LIMIT_REACHED);
      }
      const scoreboardId = crypto.randomUUID();
      db.scoreboards[scoreboardId] = {
        name: clean,
        createdAt: now(),
        ownerId: userId,
      };
      save(db);
      return { scoreboardId, name: clean, url: urlFor(scoreboardId) };
    },

    async renameScoreboard(sid, name) {
      const db = load();
      const found = ownScoreboard(db, sid);
      found.name = validName(name);
      save(db);
      return { scoreboardId: sid, name: found.name, url: urlFor(sid) };
    },

    async deleteScoreboard(sid) {
      const db = load();
      ownScoreboard(db, sid);
      delete db.scoreboards[sid];
      for (const { gameId } of ranking(db, sid)) delete db.games[gameId];
      save(db);
    },

    async deleteEntry(sid, gameId) {
      const db = load();
      ownScoreboard(db, sid);
      const entry = ranking(db, sid).find((game) => game.gameId === gameId);
      if (!entry) fail(REASONS.NOT_FOUND);
      delete db.games[gameId];
      save(db);
    },

    async listGames(cursor) {
      const db = load();
      const { userId } = signedUser(db);
      const mine = Object.entries(db.games)
        .filter(
          ([, game]) =>
            game.userId === userId && game.status === GAME_STATUS.FINISHED,
        )
        .map(([gameId, game]) => ({
          gameId,
          scoreboardId: game.scoreboardId,
          score: game.score,
          lines: game.lines,
          level: game.level,
          finishedAt: game.finishedAt,
        }))
        .sort((a, b) => b.finishedAt - a.finishedAt);
      const byScoreboard = {};
      for (const { scoreboardId, score } of mine) {
        byScoreboard[scoreboardId] = Math.max(
          byScoreboard[scoreboardId] ?? 0,
          score,
        );
      }
      const from = Number(cursor ?? 0);
      const to = from + LIMITS.HISTORY_PAGE_SIZE;
      return {
        games: mine.slice(from, to),
        nextCursor: to < mine.length ? String(to) : null,
        bests: {
          overall: Math.max(0, ...mine.map(({ score }) => score)),
          byScoreboard,
        },
      };
    },
  };

  const withFaults = Object.fromEntries(
    Object.entries(methods).map(([name, method]) => [
      name,
      async (...args) => {
        const active = fault();
        if (active?.method === name) {
          if (active.kind === "offline") throw new NetworkError();
          const status = Number(active.kind);
          if (status >= 400) {
            throw new ApiError(status, REASON_BY_STATUS[status]);
          }
        }
        return method(...args);
      },
    ]),
  );

  return {
    ...withFaults,
    /** @returns {Promise<{ userId: string, name: string } | null>} */
    getUser: async () => load().user,
    /** Sesión simulada, sin Google. */
    async signIn() {
      save({ ...load(), user: DEMO_USER });
    },
    async signOut() {
      save({ ...load(), user: null });
    },
    signInLabel: "Entrar con la sesión de prueba",
    notice:
      "Versión de prueba: los rankings se guardan solo en este navegador.",
    demoId: DEMO_ID,
  };
}
