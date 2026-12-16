// Rutas públicas, contra DynamoDB Local (docs/fases/fase-1-pruebas.md, sección 6).
import { describe, expect, test } from "vitest";
import {
  GAME,
  MISSING,
  RESULT,
  START,
  read,
  rejected,
  setup,
} from "./support.js";

const ACCEPTED = { status: "accepted", ...RESULT, rank: 1 };

describe("GET /api/scoreboards/{sid}", () => {
  test("API-01, RF-01: nombre y top con empates y caché de 15 s", async () => {
    const api = await setup();
    const sid = await api.createScoreboard();
    const low = await api.addEntry(sid, 100);
    const tied = [await api.addEntry(sid, 300), await api.addEntry(sid, 300)];
    const top = await api.addEntry(sid, 500);
    const { status, headers, body } = await api.request(
      "GET",
      `/api/scoreboards/${sid}`,
    );
    expect(status).toBe(200);
    expect(headers["cache-control"]).toBe("public, max-age=0, s-maxage=15");
    expect(body).toMatchObject({
      scoreboardId: sid,
      name: "Oficina",
      createdAt: START,
    });
    expect(body.entries.map(({ rank, score }) => [rank, score])).toEqual([
      [1, 500],
      [2, 300],
      [2, 300],
      [4, 100],
    ]);
    expect(body.entries[0]).toEqual({
      rank: 1,
      gameId: top,
      nickname: "mario",
      score: 500,
      lines: 1,
      level: 1,
      finishedAt: START,
    });
    expect(body.entries.map(({ gameId }) => gameId).sort()).toEqual(
      [low, top, ...tied].sort(),
    );
  });

  test("API-01, RF-01: como máximo 100 entradas", async () => {
    const api = await setup();
    const sid = await api.createScoreboard();
    await Promise.all(
      Array.from({ length: 101 }, (_, i) => api.addEntry(sid, i)),
    );
    const { body } = await api.request("GET", `/api/scoreboards/${sid}`);
    expect(body.entries).toHaveLength(100);
    expect(body.entries[0].score).toBe(100);
    expect(body.entries[99].score).toBe(1);
  });

  test.each([MISSING, "demo"])("API-02, RF-01: %s no existe", async (sid) => {
    const api = await setup();
    expect(await api.request("GET", `/api/scoreboards/${sid}`)).toEqual(
      rejected(404, "SCOREBOARD_NOT_FOUND"),
    );
  });
});

describe("POST /api/scoreboards/{sid}/games", () => {
  test("API-03, RF-02: partida anónima con semilla y 24 h de vigencia", async () => {
    const api = await setup();
    const sid = await api.createScoreboard();
    const { status, body } = await api.request(
      "POST",
      `/api/scoreboards/${sid}/games`,
    );
    expect(status).toBe(201);
    expect(body).toEqual({
      gameId: expect.any(String),
      seed: expect.any(Number),
      startedAt: 1_765_700_000_000,
      expiresAt: 1_765_786_400,
    });
    expect(body.seed >>> 0).toBe(body.seed);
    const game = await api.repository.getGame(body.gameId);
    expect(game).toMatchObject({ scoreboardId: sid, status: "open" });
    expect(game).not.toHaveProperty("userId");
  });

  test("API-04, RF-02: scoreboard inexistente", async () => {
    const api = await setup();
    expect(
      await api.request("POST", `/api/scoreboards/${MISSING}/games`),
    ).toEqual(rejected(404, "SCOREBOARD_NOT_FOUND"));
  });

  test("API-05, RF-15: un token válido vincula la partida; uno inválido da 401", async () => {
    const api = await setup();
    const url = `/api/scoreboards/${await api.createScoreboard()}/games`;
    const { body } = await api.request("POST", url, { user: "ana" });
    expect((await api.repository.getGame(body.gameId)).userId).toBe("ana");
    const { status } = await api.request("POST", url, { token: "a.b.c" });
    expect(status).toBe(401);
  });
});

describe("POST /api/games/{gameId}/submit", () => {
  test("API-06, RF-07, RF-08, CA-06: score y posición del servidor", async () => {
    const api = await setup();
    const sid = await api.createScoreboard();
    await api.addEntry(sid, 1_000_000_000);
    const game = read("games/manual-969756067.json");
    const gameId = await api.openGame(sid, {
      seed: game.seed,
      elapsedMs: 60_000,
    });
    const response = await api.submit(gameId, {
      ticks: game.ticks,
      log: game.log,
    });
    expect(response).toMatchObject({
      status: 200,
      body: { status: "accepted", score: 1548, lines: 6, level: 1, rank: 2 },
    });
  });

  test("API-07, RF-07, CA-10: termina por gravedad", async () => {
    const api = await setup();
    const gameId = await api.openGame(await api.createScoreboard());
    expect(await api.submit(gameId)).toMatchObject({
      status: 200,
      body: ACCEPTED,
    });
  });

  test.each(["", "a".repeat(17), " mario", "mario ", "mario!", "🎮"])(
    "API-08, RF-07, RNF-07: nickname %j",
    async (nickname) => {
      const api = await setup();
      const gameId = await api.openGame(await api.createScoreboard());
      expect(await api.submit(gameId, { nickname })).toEqual(
        rejected(400, "INVALID_REQUEST"),
      );
    },
  );

  test("API-09, RF-07: nickname con acentos y ñ, normalizado a NFC", async () => {
    const api = await setup();
    const sid = await api.createScoreboard();
    const gameId = await api.openGame(sid);
    const { status } = await api.submit(gameId, { nickname: "Íñigo" });
    expect(status).toBe(200);
    const { body } = await api.request("GET", `/api/scoreboards/${sid}`);
    expect(body.entries[0].nickname).toBe("Íñigo");
  });

  test.each([
    { ticks: 0 },
    { ticks: 10.5 },
    { ticks: 5_184_001 },
    { score: 999_999 },
    { log: "left" },
    { log: [[0, "left", 1]] },
  ])("API-10, RNF-07, CA-07: cuerpo con %j", async (change) => {
    const api = await setup();
    const gameId = await api.openGame(await api.createScoreboard());
    expect(await api.submit(gameId, change)).toEqual(
      rejected(400, "INVALID_REQUEST"),
    );
  });

  test("API-11, RNF-07: más de 1 MB o de 100,000 entradas", async () => {
    const api = await setup();
    const gameId = await api.openGame(await api.createScoreboard());
    const url = `/api/games/${gameId}/submit`;
    expect(
      await api.request("POST", url, { body: " ".repeat(1_000_001) }),
    ).toEqual(rejected(413, "TOO_LARGE"));
    const log = Array(100_001).fill([0, ""]);
    expect(await api.submit(gameId, { log })).toEqual(
      rejected(413, "TOO_LARGE"),
    );
  });

  test("API-12, CA-03: partida inexistente y scoreboard borrado", async () => {
    const api = await setup();
    expect(await api.submit(MISSING)).toEqual(rejected(404, "NOT_FOUND"));
    expect(await api.submit("otra")).toEqual(rejected(404, "NOT_FOUND"));
    const sid = await api.createScoreboard();
    const gameId = await api.openGame(sid);
    await api.request("DELETE", `/api/me/scoreboards/${sid}`, { user: "ana" });
    expect(await api.submit(gameId)).toEqual(
      rejected(404, "SCOREBOARD_NOT_FOUND"),
    );
  });

  test("API-13, CA-13: caducada, aunque su registro exista", async () => {
    const api = await setup();
    const gameId = await api.openGame(await api.createScoreboard(), {
      ...GAME,
      elapsedMs: 86_400_000,
    });
    expect(await api.submit(gameId)).toEqual(rejected(410, "EXPIRED"));
  });

  test.each([
    ["doble-hold", "ILLEGAL_ACTION"],
    ["tick-fuera-de-orden", "INVALID_LOG"],
    ["accion-desconocida", "INVALID_LOG"],
    ["partida-a-medias", "NOT_GAME_OVER"],
    ["tick-final-mayor", "INVALID_LOG"],
    ["acelerada", "TOO_FAST"],
  ])("API-14, CA-08, CA-09, CA-11, CA-12: %s da %s", async (name, reason) => {
    const api = await setup();
    const sid = await api.createScoreboard();
    const { seed, elapsedMs, ticks, log } = read(`anti-cheat/${name}.json`);
    const gameId = await api.openGame(sid, { seed, elapsedMs });
    expect(await api.submit(gameId, { ticks, log })).toEqual(
      rejected(422, reason),
    );
    const { body } = await api.request("GET", `/api/scoreboards/${sid}`);
    expect(body.entries).toEqual([]);
  });

  test("API-15, RNF-08: una segunda entrega no cambia nada", async () => {
    const api = await setup();
    const sid = await api.createScoreboard();
    const gameId = await api.openGame(sid);
    await api.submit(gameId);
    const again = await api.submit(gameId, {
      nickname: "otro",
      ticks: 1,
      log: [],
    });
    expect(again).toMatchObject({ status: 200, body: ACCEPTED });
    const { body } = await api.request("GET", `/api/scoreboards/${sid}`);
    expect(body.entries).toHaveLength(1);
    expect(body.entries[0].nickname).toBe("mario");
  });

  test("API-16, RNF-08, CA-14: dos entregas simultáneas", async () => {
    const api = await setup();
    const sid = await api.createScoreboard();
    const gameId = await api.openGame(sid);
    // Las dos leen la partida abierta antes de que cualquiera escriba.
    const { getGame } = api.repository;
    let waiting = 0;
    let open;
    const bothRead = new Promise((resolve) => (open = resolve));
    api.repository.getGame = async (id) => {
      const game = await getGame(id);
      if (++waiting === 2) open();
      await bothRead;
      return game;
    };
    const responses = await Promise.all([
      api.submit(gameId, { nickname: "uno" }),
      api.submit(gameId, { nickname: "dos" }),
    ]);
    expect(responses).toMatchObject([
      { status: 200, body: ACCEPTED },
      { status: 200, body: ACCEPTED },
    ]);
    const { body } = await api.request("GET", `/api/scoreboards/${sid}`);
    expect(body.entries).toHaveLength(1);
    const accepted = api.output.filter((line) => "GamesAccepted" in line);
    expect(accepted).toHaveLength(1);
  });

  test("API-17, CA-02: solo aparece en su scoreboard", async () => {
    const api = await setup();
    const mine = await api.createScoreboard("ana", "Uno");
    const other = await api.createScoreboard("ana", "Dos");
    await api.submit(await api.openGame(mine));
    const entries = async (sid) =>
      (await api.request("GET", `/api/scoreboards/${sid}`)).body.entries;
    expect(await entries(mine)).toHaveLength(1);
    expect(await entries(other)).toEqual([]);
  });
});

describe("RNF-09: observabilidad", () => {
  test("API-27: un fallo da 500 sin detalles y queda en el log", async () => {
    const api = await setup();
    api.repository.getGame = async () => {
      throw new Error("detalle interno");
    };
    expect(await api.submit(MISSING)).toMatchObject({
      status: 500,
      body: { status: "error" },
    });
    expect(api.output).toEqual([
      expect.objectContaining({
        level: "ERROR",
        message: "detalle interno",
        requestId: "peticion-de-prueba",
        gameId: MISSING,
      }),
    ]);
  });

  test("API-28: métricas de partidas aceptadas y rechazadas", async () => {
    const api = await setup();
    const gameId = await api.openGame(await api.createScoreboard());
    await api.submit(gameId, { ticks: GAME.ticks + 1 });
    await api.submit(gameId);
    const metric = (name, dimensions) => ({
      Timestamp: START,
      CloudWatchMetrics: [
        {
          Namespace: "YourTetris",
          Dimensions: [dimensions],
          Metrics: [{ Name: name, Unit: "Count" }],
        },
      ],
    });
    expect(api.output).toEqual([
      { _aws: metric("ScoreboardsCreated", []), ScoreboardsCreated: 1 },
      {
        _aws: metric("GamesRejected", ["reason"]),
        GamesRejected: 1,
        reason: "INVALID_LOG",
      },
      { _aws: metric("GamesAccepted", []), GamesAccepted: 1 },
    ]);
  });
});
