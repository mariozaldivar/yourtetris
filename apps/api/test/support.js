import { readFileSync } from "node:fs";
import { expect, inject } from "vitest";
import { createIssuer, createLocalApi } from "./local-api.js";

const FIXTURES = new URL("../../../fixtures/", import.meta.url);

/** Lee un fixture. */
export const read = (path) =>
  JSON.parse(readFileSync(new URL(path, FIXTURES), "utf8"));

export const START = 1_765_700_000_000;
export const MISSING = "00000000-0000-4000-8000-000000000000";
/** Partida que termina por gravedad. */
export const GAME = read("anti-cheat/termina-por-gravedad.json");
export const RESULT = read("games/bot-6.json").result;

const issuer = createIssuer();

/** API nueva y vacía, con un reloj que solo avanza a mano. */
export async function setup() {
  const clock = { time: START };
  const { handle, repository, output } = await createLocalApi({
    endpoint: inject("dynamoEndpoint"),
    issuer,
    now: () => clock.time,
  });

  const request = async (method, url, { user, token, body } = {}) => {
    const bearer = token ?? (user && issuer.accessToken(user));
    const response = await handle({
      method,
      url,
      headers: bearer ? { authorization: `Bearer ${bearer}` } : {},
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
    return {
      status: response.statusCode,
      headers: response.headers,
      body: response.body && JSON.parse(response.body),
    };
  };

  const createScoreboard = async (user = "ana", name = "Oficina") => {
    const { status, body } = await request("POST", "/api/me/scoreboards", {
      user,
      body: { name },
    });
    expect(status).toBe(201);
    return body.scoreboardId;
  };

  // Partida abierta con la semilla de un fixture, que empezó hace `elapsedMs`.
  const openGame = async (sid, { seed, elapsedMs, userId } = GAME) => {
    const gameId = crypto.randomUUID();
    const startedAt = clock.time - elapsedMs;
    await repository.createGame({
      gameId,
      scoreboardId: sid,
      seed,
      startedAt,
      expiresAt: Math.floor(startedAt / 1000) + 86_400,
      userId,
    });
    return gameId;
  };

  const submit = (gameId, body = {}) =>
    request("POST", `/api/games/${gameId}/submit`, {
      body: { nickname: "mario", ticks: GAME.ticks, log: GAME.log, ...body },
    });

  // Entrada ya registrada con un score dado, sin jugarla.
  const addEntry = async (sid, score, { userId } = {}) => {
    const gameId = await openGame(sid, { ...GAME, userId });
    await repository.finishGame({
      gameId,
      game: { scoreboardId: sid, userId },
      nickname: "mario",
      result: { score, lines: 1, level: 1, ticks: 100 },
      finishedAt: clock.time,
    });
    return gameId;
  };

  return {
    clock,
    output,
    repository,
    request,
    createScoreboard,
    openGame,
    submit,
    addEntry,
  };
}

/** Rechazo del contrato. */
export const rejected = (status, reason) =>
  expect.objectContaining({ status, body: { status: "rejected", reason } });
