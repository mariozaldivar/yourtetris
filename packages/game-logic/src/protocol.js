/**
 * Contrato que comparten el cliente y la API: acciones, límites, códigos de
 * rechazo y forma de los cuerpos (docs/spec/03-game-logic.md y 05-api.md).
 */

/** Ticks de simulación por segundo. */
export const TICKS_PER_SECOND = 60;

/** Acciones válidas en el log de una partida. */
export const ACTIONS = Object.freeze([
  "left",
  "right",
  "cw",
  "ccw",
  "hold",
  "hardDrop",
  "softDropOn",
  "softDropOff",
]);

/** Estados del registro de una partida. */
export const GAME_STATUS = Object.freeze({
  OPEN: "open",
  FINISHED: "finished",
});

/** Límites que validan el cliente y la API. */
export const LIMITS = Object.freeze({
  NICKNAME_MIN: 1,
  NICKNAME_MAX: 16,
  SCOREBOARD_NAME_MIN: 1,
  SCOREBOARD_NAME_MAX: 50,
  SCOREBOARDS_PER_CREATOR: 20,
  RANKING_SIZE: 100,
  HISTORY_PAGE_SIZE: 50,
  SUBMIT_BODY_MAX_BYTES: 1_000_000,
  LOG_MAX_ENTRIES: 100_000,
  /** Vigencia de una partida abierta: 24 horas. */
  GAME_TTL_SECONDS: 86_400,
  /** Tick final máximo: 24 horas a 60 ticks por segundo. */
  TICKS_MAX: 5_184_000,
});

/**
 * Nickname válido: de 1 a 16 letras (con acentos y ñ), números, `_`, `-` o espacios,
 * sin espacios en los extremos. Hay que normalizarlo a NFC antes de comprobarlo.
 */
export const NICKNAME_PATTERN = /^(?! )[\p{L}\p{N}_ -]{1,16}(?<! )$/u;

/** Tolerancia de la regla de aceleración: 2 % más 2 segundos. */
export const SPEED_TOLERANCE = Object.freeze({ PERCENT: 2, SECONDS: 2 });

/** Códigos de error y de rechazo que devuelve la API. */
export const REASONS = Object.freeze({
  INVALID_REQUEST: "INVALID_REQUEST",
  NOT_FOUND: "NOT_FOUND",
  SCOREBOARD_NOT_FOUND: "SCOREBOARD_NOT_FOUND",
  LIMIT_REACHED: "LIMIT_REACHED",
  EXPIRED: "EXPIRED",
  TOO_LARGE: "TOO_LARGE",
  INVALID_LOG: "INVALID_LOG",
  ILLEGAL_ACTION: "ILLEGAL_ACTION",
  NOT_GAME_OVER: "NOT_GAME_OVER",
  TOO_FAST: "TOO_FAST",
});

/** Código HTTP que corresponde a cada motivo. */
export const REASON_STATUS = Object.freeze({
  INVALID_REQUEST: 400,
  NOT_FOUND: 404,
  SCOREBOARD_NOT_FOUND: 404,
  LIMIT_REACHED: 409,
  EXPIRED: 410,
  TOO_LARGE: 413,
  INVALID_LOG: 422,
  ILLEGAL_ACTION: 422,
  NOT_GAME_OVER: 422,
  TOO_FAST: 422,
});

/**
 * @typedef {"left"|"right"|"cw"|"ccw"|"hold"|"hardDrop"|"softDropOn"|"softDropOff"} Action
 * @typedef {[tick: number, action: Action]} LogEntry
 * @typedef {keyof typeof REASONS} Reason
 */

/**
 * @typedef {object} RankingEntry
 * @property {number} rank Los empates comparten posición.
 * @property {string} gameId
 * @property {string} nickname
 * @property {number} score
 * @property {number} lines
 * @property {number} level
 * @property {number} finishedAt epoch ms
 */

/**
 * Respuesta de `GET /api/scoreboards/{sid}`.
 * @typedef {object} ScoreboardResponse
 * @property {string} scoreboardId
 * @property {string} name
 * @property {number} createdAt epoch ms
 * @property {RankingEntry[]} entries
 */

/**
 * Respuesta 201 de `POST /api/scoreboards/{sid}/games`.
 * @typedef {object} StartGameResponse
 * @property {string} gameId
 * @property {number} seed uint32
 * @property {number} startedAt epoch ms
 * @property {number} expiresAt epoch s
 */

/**
 * Cuerpo de `POST /api/games/{gameId}/submit`. No admite otros campos.
 * @typedef {object} SubmitRequest
 * @property {string} nickname
 * @property {number} ticks Tick final: número total de ticks simulados.
 * @property {LogEntry[]} log
 */

/**
 * Respuesta 200 de `POST /api/games/{gameId}/submit`.
 * @typedef {object} SubmitAccepted
 * @property {"accepted"} status
 * @property {number} score
 * @property {number} lines
 * @property {number} level
 * @property {number} rank
 */

/**
 * Respuesta de rechazo de `POST /api/games/{gameId}/submit`.
 * @typedef {object} SubmitRejected
 * @property {"rejected"} status
 * @property {Reason} reason
 */

/**
 * Elemento de `GET /api/me/scoreboards`.
 * @typedef {object} CreatorScoreboard
 * @property {string} scoreboardId
 * @property {string} name
 * @property {string} url
 * @property {number} createdAt epoch ms
 * @property {number} gamesCount
 * @property {number} bestScore
 */

/**
 * Cuerpo de `POST /api/me/scoreboards` y `PATCH /api/me/scoreboards/{sid}`.
 * @typedef {object} ScoreboardNameRequest
 * @property {string} name
 */
