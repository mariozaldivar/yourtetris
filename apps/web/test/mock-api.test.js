// WEB-15: MockApi cumple el contrato de docs/spec/05-api.md.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { DEMO_ID, createMockApi, parseFault } from "../src/api/mock.js";
import { fakeClock, newStore } from "./support.js";

const FIXTURES = new URL("../../../fixtures/", import.meta.url);
const read = (path) =>
  JSON.parse(readFileSync(new URL(path, FIXTURES), "utf8"));
const GAME = read("games/bot-6.json");
const REAL_TIME_MS = read("anti-cheat/termina-por-gravedad.json").elapsedMs;

const setup = (options = {}) => {
  const store = newStore();
  const clock = fakeClock();
  const api = createMockApi({
    store,
    now: clock.now,
    origin: "https://ejemplo.test",
    ...options,
  });
  // Inicia una partida con la semilla de un fixture.
  const startWith = async (seed, sid = DEMO_ID) => {
    const { gameId } = await api.startGame(sid);
    const db = store.get("yt.mock", null);
    db.games[gameId].seed = seed;
    store.set("yt.mock", db);
    return gameId;
  };
  const play = async (nickname, sid) => {
    const gameId = await startWith(GAME.seed, sid);
    clock.time += REAL_TIME_MS;
    const { log, ticks } = GAME;
    return {
      gameId,
      ...(await api.submitGame(gameId, { nickname, ticks, log })),
    };
  };
  return { api, clock, startWith, play };
};
const rejects = (promise, status, reason) =>
  expect(promise).rejects.toMatchObject({ status, reason });

describe("WEB-15: partidas", () => {
  test("RF-02: iniciar devuelve semilla y caducidad a 24 h", async () => {
    const { api, clock } = setup();
    const game = await api.startGame(DEMO_ID);
    expect(game).toEqual({
      gameId: expect.any(String),
      seed: expect.any(Number),
      startedAt: clock.time,
      expiresAt: clock.time / 1000 + 86_400,
    });
  });

  test("RF-01: un scoreboard inexistente da 404", async () => {
    const { api } = setup();
    for (const sid of ["no-existe", "constructor"]) {
      await rejects(api.getScoreboard(sid), 404, "SCOREBOARD_NOT_FOUND");
      await rejects(api.startGame(sid), 404, "SCOREBOARD_NOT_FOUND");
    }
  });

  test("RF-08: la entrega da el score oficial y entra al ranking", async () => {
    const { api, play, clock } = setup();
    const { gameId, ...response } = await play("Íñigo");
    expect(response).toEqual({ status: "accepted", ...GAME.result, rank: 1 });
    expect(await api.getScoreboard(DEMO_ID)).toEqual({
      scoreboardId: DEMO_ID,
      name: "Demo",
      createdAt: expect.any(Number),
      entries: [
        {
          rank: 1,
          gameId,
          nickname: "Íñigo",
          ...GAME.result,
          finishedAt: clock.time,
        },
      ],
    });
  });

  test("RNF-08: una segunda entrega no cambia el resultado", async () => {
    const { api, play } = setup();
    const { gameId } = await play("mario");
    const again = await api.submitGame(gameId, {
      nickname: "otro",
      ticks: 1,
      log: [],
    });
    expect(again).toEqual({ status: "accepted", ...GAME.result, rank: 1 });
    const { entries } = await api.getScoreboard(DEMO_ID);
    expect(entries.map(({ nickname }) => nickname)).toEqual(["mario"]);
  });

  test.each([
    ["doble-hold", "ILLEGAL_ACTION"],
    ["tick-fuera-de-orden", "INVALID_LOG"],
    ["accion-desconocida", "INVALID_LOG"],
    ["partida-a-medias", "NOT_GAME_OVER"],
    ["tick-final-mayor", "INVALID_LOG"],
    ["acelerada", "TOO_FAST"],
  ])("anti-cheat: %s da 422 %s", async (name, reason) => {
    const { api, clock, startWith } = setup();
    const { seed, log, ticks, elapsedMs } = read(`anti-cheat/${name}.json`);
    const gameId = await startWith(seed);
    clock.time += elapsedMs;
    await rejects(
      api.submitGame(gameId, { nickname: "mario", ticks, log }),
      422,
      reason,
    );
  });

  test("otros rechazos de la entrega", async () => {
    const { api, clock } = setup();
    const { gameId } = await api.startGame(DEMO_ID);
    const body = { nickname: "mario", ticks: 10, log: [] };
    await rejects(api.submitGame("otra", body), 404, "NOT_FOUND");
    await rejects(
      api.submitGame(gameId, { ...body, nickname: " " }),
      400,
      "INVALID_REQUEST",
    );
    await rejects(
      api.submitGame(gameId, { ...body, ticks: 0 }),
      400,
      "INVALID_REQUEST",
    );
    await rejects(
      api.submitGame(gameId, {
        ...body,
        log: Array(100_001).fill([0, "left"]),
      }),
      413,
      "TOO_LARGE",
    );
    clock.time += 24 * 60 * 60 * 1000;
    await rejects(api.submitGame(gameId, body), 410, "EXPIRED");
  });
});

describe("WEB-15: creador", () => {
  const signedIn = async () => {
    const context = setup();
    await context.api.signIn();
    return context;
  };

  test("RF-11: sin sesión da 401", async () => {
    const { api } = setup();
    await rejects(api.listScoreboards(), 401);
    await rejects(api.createScoreboard("Oficina"), 401);
    await rejects(api.listGames(), 401);
    expect(await api.getUser()).toBeNull();
  });

  test("RF-12, RF-13: crear y listar", async () => {
    const { api, clock, play } = await signedIn();
    const first = await api.createScoreboard("  Oficina ");
    expect(first).toEqual({
      scoreboardId: expect.any(String),
      name: "Oficina",
      url: `https://ejemplo.test/s/${first.scoreboardId}`,
    });
    const createdAt = clock.time;
    clock.time += 1000;
    const second = await api.createScoreboard("Casa");
    await play("mario", first.scoreboardId);
    expect(await api.listScoreboards()).toEqual({
      scoreboards: [
        { ...second, createdAt: createdAt + 1000, gamesCount: 0, bestScore: 0 },
        { ...first, createdAt, gamesCount: 1, bestScore: GAME.result.score },
      ],
    });
  });

  test("RF-12: el nombre tiene de 1 a 50 caracteres", async () => {
    const { api } = await signedIn();
    await rejects(api.createScoreboard("  "), 400, "INVALID_REQUEST");
    await rejects(api.createScoreboard("a".repeat(51)), 400, "INVALID_REQUEST");
    await api.createScoreboard("a".repeat(50));
  });

  test("RF-17: máximo 20 scoreboards", async () => {
    const { api } = await signedIn();
    const created = [];
    for (let i = 0; i < 20; i++) created.push(await api.createScoreboard("x"));
    await rejects(api.createScoreboard("x"), 409, "LIMIT_REACHED");
    await api.deleteScoreboard(created[0].scoreboardId);
    await api.createScoreboard("x");
  });

  test("RF-14: renombrar, quitar una entrada y borrar", async () => {
    const { api, play } = await signedIn();
    const { scoreboardId: sid } = await api.createScoreboard("Oficina");
    await api.renameScoreboard(sid, "Casa");
    expect((await api.getScoreboard(sid)).name).toBe("Casa");
    const { gameId } = await play("mario", sid);
    const other = await play("mario", DEMO_ID);
    await rejects(api.deleteEntry(sid, other.gameId), 404, "NOT_FOUND");
    await api.deleteEntry(sid, gameId);
    expect((await api.getScoreboard(sid)).entries).toEqual([]);
    await api.deleteScoreboard(sid);
    await rejects(api.getScoreboard(sid), 404, "SCOREBOARD_NOT_FOUND");
    await rejects(api.deleteScoreboard(sid), 404, "SCOREBOARD_NOT_FOUND");
  });

  test("un scoreboard ajeno da 404", async () => {
    const { api } = await signedIn();
    await rejects(
      api.renameScoreboard(DEMO_ID, "x"),
      404,
      "SCOREBOARD_NOT_FOUND",
    );
    await rejects(api.deleteScoreboard(DEMO_ID), 404, "SCOREBOARD_NOT_FOUND");
  });

  test("RF-15, RF-16: historial con páginas y mejores scores", async () => {
    const { api, play } = await signedIn();
    for (let i = 0; i < 51; i++) await play("mario", DEMO_ID);
    const first = await api.listGames();
    const { score } = GAME.result;
    expect(first.games).toHaveLength(50);
    expect(first.bests).toEqual({
      overall: score,
      byScoreboard: { [DEMO_ID]: score },
    });
    const second = await api.listGames(first.nextCursor);
    expect(second.games).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    expect(first.games[0].finishedAt).toBeGreaterThan(
      second.games[0].finishedAt,
    );
  });
});

describe("WEB-15: fallos simulados", () => {
  test.each([
    ["", null],
    ["?mock=offline", { method: "submitGame", kind: "offline" }],
    ["?mock=410", { method: "submitGame", kind: "410" }],
    ["?mock=startGame:500", { method: "startGame", kind: "500" }],
  ])("%j", (search, expected) => {
    expect(parseFault(search)).toEqual(expected);
  });

  test("se aplican solo al método indicado", async () => {
    let fault = { method: "startGame", kind: "offline" };
    const { api } = setup({ fault: () => fault });
    await expect(api.startGame(DEMO_ID)).rejects.toMatchObject({
      name: "NetworkError",
    });
    await api.getScoreboard(DEMO_ID);
    fault = { method: "startGame", kind: "410" };
    await rejects(api.startGame(DEMO_ID), 410, "EXPIRED");
  });
});
