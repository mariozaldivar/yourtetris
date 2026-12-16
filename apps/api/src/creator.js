import { Buffer } from "node:buffer";
import { LIMITS, REASONS } from "@yourtetris/game-logic/protocol";
import { z } from "zod";
import {
  Rejection,
  Unauthorized,
  json,
  noContent,
  readJson,
  withErrors,
} from "./http.js";
import { idSchema, nameSchema, parse } from "./schemas.js";

const BODY_MAX_BYTES = 1000;
const cursorSchema = z.tuple([idSchema, z.int().nonnegative()]);

const encodeCursor = (next) =>
  next && Buffer.from(JSON.stringify(next)).toString("base64url");

function decodeCursor(cursor) {
  if (!cursor) return undefined;
  let value;
  try {
    value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    throw new Rejection(REASONS.INVALID_REQUEST);
  }
  return parse(cursorSchema, value);
}

/**
 * Rutas `/api/me/*`: scoreboards e historial del creador. API Gateway ya verificó el
 * JWT; su `sub` es el usuario.
 * @param {object} deps
 * @param {ReturnType<import("./repository.js").createRepository>} deps.repository
 * @param {ReturnType<import("./telemetry.js").createTelemetry>} deps.telemetry
 * @param {string} deps.siteUrl Origen de los enlaces.
 * @param {() => number} [deps.now]
 */
export function createCreator({
  repository,
  telemetry,
  siteUrl,
  now = Date.now,
}) {
  const urlFor = (sid) => `${siteUrl}/s/${sid}`;
  const readName = (event) =>
    parse(nameSchema, readJson(event, BODY_MAX_BYTES)).name;

  // Uno ajeno responde igual que uno inexistente, para no revelar que existe.
  const requireOwn = async (userId, sid) => {
    const scoreboard = await repository.getScoreboard(sid);
    if (scoreboard?.ownerId !== userId) {
      throw new Rejection(REASONS.SCOREBOARD_NOT_FOUND);
    }
  };

  const routes = {
    "GET scoreboards": async ({ userId }) => {
      const found = await repository.listScoreboards(userId);
      const scoreboards = await Promise.all(
        found.map(async ({ scoreboardId, name, createdAt }) => {
          const [gamesCount, [best]] = await Promise.all([
            repository.countEntries(scoreboardId),
            repository.topEntries(scoreboardId, 1),
          ]);
          return {
            scoreboardId,
            name,
            url: urlFor(scoreboardId),
            createdAt,
            gamesCount,
            bestScore: best?.score ?? 0,
          };
        }),
      );
      return json(200, { scoreboards });
    },

    "POST scoreboards": async ({ userId, event }) => {
      const name = readName(event);
      const owned = await repository.countScoreboards(userId);
      if (owned >= LIMITS.SCOREBOARDS_PER_CREATOR) {
        throw new Rejection(REASONS.LIMIT_REACHED);
      }
      const scoreboardId = crypto.randomUUID();
      await repository.createScoreboard({
        scoreboardId,
        name,
        ownerId: userId,
        createdAt: now(),
      });
      telemetry.count("ScoreboardsCreated");
      return json(201, { scoreboardId, name, url: urlFor(scoreboardId) });
    },

    "PATCH scoreboards/:id": async ({ userId, sid, event }) => {
      const name = readName(event);
      const renamed = await repository.renameScoreboard({
        scoreboardId: sid,
        ownerId: userId,
        name,
      });
      if (!renamed) throw new Rejection(REASONS.SCOREBOARD_NOT_FOUND);
      return json(200, { scoreboardId: sid, name, url: urlFor(sid) });
    },

    "DELETE scoreboards/:id": async ({ userId, sid }) => {
      await requireOwn(userId, sid);
      await repository.deleteScoreboard(sid);
      return noContent();
    },

    "DELETE scoreboards/:id/entries/:id": async ({ userId, sid, gameId }) => {
      await requireOwn(userId, sid);
      const id = parse(idSchema, gameId, REASONS.NOT_FOUND);
      if (!(await repository.deleteEntry(sid, id))) {
        throw new Rejection(REASONS.NOT_FOUND);
      }
      return noContent();
    },

    "GET games": async ({ userId, event }) => {
      const after = decodeCursor(event.queryStringParameters?.cursor);
      const [{ games, next }, bests] = await Promise.all([
        repository.listGames(userId, LIMITS.HISTORY_PAGE_SIZE, after),
        repository.bestScores(userId),
      ]);
      return json(200, { games, nextCursor: encodeCursor(next), bests });
    },
  };

  return withErrors(telemetry, async (event) => {
    const userId = event.requestContext.authorizer?.jwt?.claims?.sub;
    if (!userId) throw new Unauthorized();
    const [resource, sid, child, gameId, ...rest] =
      event.pathParameters.proxy.split("/");
    const path = [resource, sid && ":id", child, gameId && ":id", ...rest];
    const key = `${event.requestContext.http.method} ${path.filter(Boolean).join("/")}`;
    if (!Object.hasOwn(routes, key)) throw new Rejection(REASONS.NOT_FOUND);
    if (sid) parse(idSchema, sid, REASONS.SCOREBOARD_NOT_FOUND);
    return routes[key]({ userId, sid, gameId, event });
  });
}
