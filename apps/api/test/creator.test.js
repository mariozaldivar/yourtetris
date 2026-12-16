// Rutas del creador, contra DynamoDB Local (docs/fases/fase-1-pruebas.md, sección 6).
import { describe, expect, test } from "vitest";
import { createIssuer } from "./local-api.js";
import { MISSING, START, rejected, setup } from "./support.js";

const SCOREBOARDS = "/api/me/scoreboards";

const create = (api, name, user = "ana") =>
  api.request("POST", SCOREBOARDS, { user, body: { name } });
const list = async (api, user = "ana") =>
  (await api.request("GET", SCOREBOARDS, { user })).body.scoreboards;

test("API-18, RF-11: sin un token válido da 401", async () => {
  const api = await setup();
  const routes = [
    ["GET", SCOREBOARDS],
    ["POST", SCOREBOARDS],
    ["PATCH", `${SCOREBOARDS}/${MISSING}`],
    ["DELETE", `${SCOREBOARDS}/${MISSING}`],
    ["DELETE", `${SCOREBOARDS}/${MISSING}/entries/${MISSING}`],
    ["GET", "/api/me/games"],
  ];
  const otherKey = createIssuer().accessToken("ana");
  for (const [method, url] of routes) {
    expect((await api.request(method, url)).status).toBe(401);
    const forged = await api.request(method, url, { token: otherKey });
    expect(forged.status).toBe(401);
  }
});

describe("crear", () => {
  test.each([
    ["a", 201],
    ["a".repeat(50), 201],
    ["", 400],
    ["a".repeat(51), 400],
  ])("API-19, RF-12: %j da %i", async (name, status) => {
    const api = await setup();
    expect((await create(api, name)).status).toBe(status);
  });

  test("API-19, RF-12: devuelve el enlace", async () => {
    const api = await setup();
    const { body } = await create(api, "Oficina");
    expect(body).toEqual({
      scoreboardId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      name: "Oficina",
      url: `https://ejemplo.test/s/${body.scoreboardId}`,
    });
  });

  test("API-20, RF-17: máximo 20 activos", async () => {
    const api = await setup();
    const sid = await api.createScoreboard();
    for (let i = 1; i < 20; i++) await api.createScoreboard();
    expect(await create(api, "El 21")).toEqual(rejected(409, "LIMIT_REACHED"));
    await api.request("DELETE", `${SCOREBOARDS}/${sid}`, { user: "ana" });
    expect((await create(api, "El 21")).status).toBe(201);
  });
});

test("API-21, RF-13: solo los míos, del más reciente al más antiguo", async () => {
  const api = await setup();
  const first = await api.createScoreboard("ana", "Primero");
  api.clock.time += 1000;
  const second = await api.createScoreboard("ana", "Segundo");
  await api.createScoreboard("beto", "Ajeno");
  await api.addEntry(first, 100);
  await api.addEntry(first, 300);
  expect(await list(api)).toEqual([
    {
      scoreboardId: second,
      name: "Segundo",
      url: `https://ejemplo.test/s/${second}`,
      createdAt: START + 1000,
      gamesCount: 0,
      bestScore: 0,
    },
    {
      scoreboardId: first,
      name: "Primero",
      url: `https://ejemplo.test/s/${first}`,
      createdAt: START,
      gamesCount: 2,
      bestScore: 300,
    },
  ]);
});

test("API-22, RF-14: renombrar se ve en el ranking público", async () => {
  const api = await setup();
  const sid = await api.createScoreboard();
  const response = await api.request("PATCH", `${SCOREBOARDS}/${sid}`, {
    user: "ana",
    body: { name: "Casa" },
  });
  expect(response).toMatchObject({
    status: 200,
    body: {
      scoreboardId: sid,
      name: "Casa",
      url: `https://ejemplo.test/s/${sid}`,
    },
  });
  const { body } = await api.request("GET", `/api/scoreboards/${sid}`);
  expect(body.name).toBe("Casa");
});

test("API-23, RF-14: quitar una entrada, pero no la de otro scoreboard", async () => {
  const api = await setup();
  const sid = await api.createScoreboard("ana", "Uno");
  const other = await api.createScoreboard("ana", "Dos");
  const mine = await api.addEntry(sid, 100);
  const foreign = await api.addEntry(other, 200);
  const remove = (gameId) =>
    api.request("DELETE", `${SCOREBOARDS}/${sid}/entries/${gameId}`, {
      user: "ana",
    });
  expect((await remove(mine)).status).toBe(204);
  expect(await remove(foreign)).toEqual(rejected(404, "NOT_FOUND"));
  const { body } = await api.request("GET", `/api/scoreboards/${other}`);
  expect(body.entries).toHaveLength(1);
});

test("API-24, RF-14, CA-03: borrar un scoreboard con 30 entradas", async () => {
  const api = await setup();
  const sid = await api.createScoreboard();
  const games = [];
  for (let i = 0; i < 30; i++) games.push(await api.addEntry(sid, i));
  const remove = () =>
    api.request("DELETE", `${SCOREBOARDS}/${sid}`, { user: "ana" });
  expect((await remove()).status).toBe(204);
  const left = await Promise.all(games.map(api.repository.getGame));
  expect(left).toEqual(Array(30).fill(null));
  expect(await remove()).toEqual(rejected(404, "SCOREBOARD_NOT_FOUND"));
});

test("API-25, CA-04: el scoreboard de otro usuario da 404", async () => {
  const api = await setup();
  const sid = await api.createScoreboard("ana");
  const gameId = await api.addEntry(sid, 100);
  const asBeto = (method, path, body) =>
    api.request(method, `${SCOREBOARDS}/${sid}${path}`, { user: "beto", body });
  const missing = rejected(404, "SCOREBOARD_NOT_FOUND");
  expect(await asBeto("PATCH", "", { name: "Mío" })).toEqual(missing);
  expect(await asBeto("DELETE", "")).toEqual(missing);
  expect(await asBeto("DELETE", `/entries/${gameId}`)).toEqual(missing);
  expect(await list(api)).toMatchObject([{ name: "Oficina", gamesCount: 1 }]);
});

describe("GET /api/me/games", () => {
  test("API-26, RF-16, CA-05: historial de 51 partidas y mejores scores", async () => {
    const api = await setup();
    const one = await api.createScoreboard("ana", "Uno");
    const two = await api.createScoreboard("ana", "Dos");
    for (let i = 0; i < 50; i++) {
      api.clock.time += 1000;
      await api.addEntry(one, i, { userId: "ana" });
    }
    api.clock.time += 1000;
    const last = await api.addEntry(two, 10, { userId: "ana" });
    await api.addEntry(two, 999, { userId: "beto" });

    const page = async (query) =>
      (await api.request("GET", `/api/me/games${query}`, { user: "ana" })).body;
    const first = await page("");
    expect(first.games).toHaveLength(50);
    expect(first.games[0]).toMatchObject({
      gameId: last,
      scoreboardId: two,
      score: 10,
      lines: 1,
      level: 1,
      finishedAt: START + 51_000,
    });
    expect(first.bests).toEqual({
      overall: 49,
      byScoreboard: { [one]: 49, [two]: 10 },
    });
    const second = await page(`?cursor=${first.nextCursor}`);
    expect(second.games.map(({ score }) => score)).toEqual([0]);
    expect(second.nextCursor).toBeNull();
  });

  test.each(["no-es-un-cursor", "WyJhIiwxXQ"])(
    "API-26, RNF-07: cursor no válido %s",
    async (cursor) => {
      const api = await setup();
      expect(
        await api.request("GET", `/api/me/games?cursor=${cursor}`, {
          user: "ana",
        }),
      ).toEqual(rejected(400, "INVALID_REQUEST"));
    },
  );
});
