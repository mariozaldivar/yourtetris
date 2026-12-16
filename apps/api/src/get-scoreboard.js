import { LIMITS, REASONS } from "@yourtetris/game-logic/protocol";
import { Rejection, json, withErrors } from "./http.js";
import { idSchema, parse } from "./schemas.js";

// 15 s en CloudFront. El navegador siempre pregunta, para no sumar otra espera.
const CACHE = "public, max-age=0, s-maxage=15";

/**
 * `GET /api/scoreboards/{sid}`: nombre y top 100.
 * @param {object} deps
 * @param {ReturnType<import("./repository.js").createRepository>} deps.repository
 * @param {ReturnType<import("./telemetry.js").createTelemetry>} deps.telemetry
 */
export function createGetScoreboard({ repository, telemetry }) {
  return withErrors(telemetry, async (event) => {
    const sid = parse(
      idSchema,
      event.pathParameters.sid,
      REASONS.SCOREBOARD_NOT_FOUND,
    );
    const [scoreboard, top] = await Promise.all([
      repository.getScoreboard(sid),
      repository.topEntries(sid, LIMITS.RANKING_SIZE),
    ]);
    if (!scoreboard) throw new Rejection(REASONS.SCOREBOARD_NOT_FOUND);
    const { name, createdAt } = scoreboard;
    const entries = top.map((entry) => ({
      rank: 1 + top.findIndex(({ score }) => score === entry.score),
      ...entry,
    }));
    return json(
      200,
      { scoreboardId: sid, name, createdAt, entries },
      { "cache-control": CACHE },
    );
  });
}
