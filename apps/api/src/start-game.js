import { LIMITS, REASONS } from "@yourtetris/game-logic/protocol";
import { Rejection, json, withErrors } from "./http.js";
import { idSchema, parse } from "./schemas.js";

/**
 * `POST /api/scoreboards/{sid}/games`: emite la semilla de una partida.
 * @param {object} deps
 * @param {ReturnType<import("./repository.js").createRepository>} deps.repository
 * @param {ReturnType<import("./telemetry.js").createTelemetry>} deps.telemetry
 * @param {(authorization: string) => Promise<string>} deps.verifyToken
 * @param {() => number} [deps.now]
 */
export function createStartGame({
  repository,
  telemetry,
  verifyToken,
  now = Date.now,
}) {
  return withErrors(telemetry, async (event) => {
    const scoreboardId = parse(
      idSchema,
      event.pathParameters.sid,
      REASONS.SCOREBOARD_NOT_FOUND,
    );
    const { authorization } = event.headers;
    const userId = authorization && (await verifyToken(authorization));
    if (!(await repository.getScoreboard(scoreboardId))) {
      throw new Rejection(REASONS.SCOREBOARD_NOT_FOUND);
    }
    const gameId = crypto.randomUUID();
    const [seed] = crypto.getRandomValues(new Uint32Array(1));
    const startedAt = now();
    const expiresAt = Math.floor(startedAt / 1000) + LIMITS.GAME_TTL_SECONDS;
    await repository.createGame({
      gameId,
      scoreboardId,
      seed,
      startedAt,
      expiresAt,
      userId,
    });
    telemetry.count("GamesStarted");
    return json(201, { gameId, seed, startedAt, expiresAt });
  });
}
