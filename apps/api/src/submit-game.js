import { replay } from "@yourtetris/game-logic";
import {
  GAME_STATUS,
  LIMITS,
  REASONS,
  SPEED_TOLERANCE,
  TICKS_PER_SECOND,
} from "@yourtetris/game-logic/protocol";
import { Rejection, json, readJson, withErrors } from "./http.js";
import { idSchema, parse, submitSchema } from "./schemas.js";

const reject = (reason) => {
  throw new Rejection(reason);
};

function readSubmission(event) {
  const body = readJson(event, LIMITS.SUBMIT_BODY_MAX_BYTES);
  if (Array.isArray(body?.log) && body.log.length > LIMITS.LOG_MAX_ENTRIES) {
    reject(REASONS.TOO_LARGE);
  }
  return parse(submitSchema, body);
}

// Regla 7 de docs/spec/07-anti-cheat.md. Solo usa el reloj del servidor.
function isTooFast(ticks, elapsedMs) {
  const allowed =
    (elapsedMs / 1000) * (1 + SPEED_TOLERANCE.PERCENT / 100) +
    SPEED_TOLERANCE.SECONDS;
  return ticks / TICKS_PER_SECOND > allowed;
}

/**
 * `POST /api/games/{gameId}/submit`: re-juega la partida y registra su score.
 * @param {object} deps
 * @param {ReturnType<import("./repository.js").createRepository>} deps.repository
 * @param {ReturnType<import("./telemetry.js").createTelemetry>} deps.telemetry
 * @param {() => number} [deps.now]
 */
export function createSubmitGame({ repository, telemetry, now = Date.now }) {
  const accepted = async ({ scoreboardId, score, lines, level }) =>
    json(200, {
      status: "accepted",
      score,
      lines,
      level,
      rank: await repository.rankOf(scoreboardId, score),
    });

  const submit = async (event) => {
    const { nickname, ticks, log } = readSubmission(event);
    const gameId = parse(
      idSchema,
      event.pathParameters.gameId,
      REASONS.NOT_FOUND,
    );
    const game =
      (await repository.getGame(gameId)) ?? reject(REASONS.NOT_FOUND);
    // Una segunda entrega recibe el resultado guardado y no cambia nada.
    if (game.status === GAME_STATUS.FINISHED) return accepted(game);
    const received = now();
    if (game.expiresAt <= Math.floor(received / 1000)) reject(REASONS.EXPIRED);
    if (!(await repository.getScoreboard(game.scoreboardId))) {
      reject(REASONS.SCOREBOARD_NOT_FOUND);
    }

    const result = replay(game.seed, log, ticks);
    if (!result.ok) reject(result.reason);
    if (!result.gameOver) reject(REASONS.NOT_GAME_OVER);
    if (isTooFast(ticks, received - game.startedAt)) reject(REASONS.TOO_FAST);

    const finished = await repository.finishGame({
      gameId,
      game,
      nickname,
      result,
      finishedAt: now(),
    });
    if (finished) {
      telemetry.count("GamesAccepted");
      return accepted({ ...result, scoreboardId: game.scoreboardId });
    }
    // Otra entrega ganó, o la partida caducó o se borró mientras tanto.
    const current =
      (await repository.getGame(gameId)) ?? reject(REASONS.NOT_FOUND);
    return current.status === GAME_STATUS.FINISHED
      ? accepted(current)
      : reject(REASONS.EXPIRED);
  };

  return withErrors(telemetry, async (event) => {
    try {
      return await submit(event);
    } catch (error) {
      if (error instanceof Rejection) {
        telemetry.count("GamesRejected", { reason: error.reason });
      }
      throw error;
    }
  });
}
