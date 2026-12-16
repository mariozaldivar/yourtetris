import { describe, expect, test } from "vitest";
import { ApiError, NetworkError } from "../src/api/errors.js";
import { createHistory } from "../src/history.js";
import { createStore } from "../src/storage.js";
import { createSubmissions } from "../src/submissions.js";
import { fakeClock, newStore } from "./support.js";

const SUBMISSION = {
  gameId: "g1",
  scoreboardId: "s1",
  nickname: "mario",
  ticks: 12,
  log: [[0, "hardDrop"]],
};
const ACCEPTED = { status: "accepted", score: 10, lines: 0, level: 1, rank: 1 };

// `responses` son las respuestas de la API en orden: un resultado o un error.
const setup = ({ responses, store = newStore(), random = () => 1 }) => {
  const clock = fakeClock();
  const calls = [];
  const outcomes = [];
  const scheduled = [];
  const submissions = createSubmissions({
    api: {
      submitGame: async (gameId, body) => {
        calls.push({ gameId, body, saved: store.get("yt.pending", []).length });
        const response = responses.shift();
        if (response instanceof Error) throw response;
        return response;
      },
    },
    store,
    onOutcome: (submission, outcome) => outcomes.push(outcome),
    now: clock.now,
    random,
    schedule: (callback, ms) => scheduled.push({ callback, ms }),
  });
  return { submissions, store, clock, calls, outcomes, scheduled };
};

describe("RF-09: entregas", () => {
  test("WEB-17: se guarda antes de enviarse", async () => {
    const { submissions, calls, outcomes } = setup({ responses: [ACCEPTED] });
    await submissions.submit(SUBMISSION);
    expect(calls).toEqual([
      {
        gameId: "g1",
        body: { nickname: "mario", ticks: 12, log: [[0, "hardDrop"]] },
        saved: 1,
      },
    ]);
    expect(outcomes).toEqual([{ result: ACCEPTED, pending: false }]);
    expect(submissions.count()).toBe(0);
  });

  test.each([404, 410, 422])(
    "WEB-18: con %i se borra y no se reintenta",
    async (status) => {
      const { submissions, outcomes, scheduled } = setup({
        responses: [new ApiError(status)],
      });
      await submissions.submit(SUBMISSION);
      expect(submissions.count()).toBe(0);
      expect(scheduled).toEqual([]);
      expect(outcomes[0].pending).toBe(false);
    },
  );

  test.each([
    ["error de red", new NetworkError()],
    ["429", new ApiError(429)],
    ["500", new ApiError(500)],
    ["503", new ApiError(503)],
  ])("WEB-18, RNF-04: con %s se conserva y se reintenta", async (_, error) => {
    const { submissions, scheduled, outcomes } = setup({
      responses: [error, ACCEPTED],
    });
    await submissions.submit(SUBMISSION);
    expect(submissions.count()).toBe(1);
    expect(outcomes[0].pending).toBe(true);
    await scheduled[0].callback();
    expect(submissions.count()).toBe(0);
    expect(outcomes[1].result).toEqual(ACCEPTED);
  });

  test.each([
    [1, [1000, 2000, 4000, 8000, 16000, 32000, 60000, 60000]],
    [0, [500, 1000, 2000, 4000, 8000, 16000, 30000, 30000]],
  ])("WEB-19: esperas con jitter %i", async (random, expected) => {
    const { submissions, scheduled } = setup({
      responses: Array.from({ length: 8 }, () => new NetworkError()),
      random: () => random,
    });
    await submissions.submit(SUBMISSION);
    for (let i = 0; i < 7; i++) await scheduled[i].callback();
    expect(scheduled.map(({ ms }) => ms)).toEqual(expected);
  });

  test("WEB-19: se abandona a las 24 horas", async () => {
    const { submissions, scheduled, clock, calls, outcomes } = setup({
      responses: [new NetworkError()],
    });
    await submissions.submit(SUBMISSION);
    clock.time += 24 * 60 * 60 * 1000;
    await scheduled[0].callback();
    expect(calls).toHaveLength(1);
    expect(submissions.count()).toBe(0);
    expect(outcomes[1].error.reason).toBe("EXPIRED");
  });

  test("WEB-20: al abrir la app se reintentan las pendientes", async () => {
    const { store, submissions } = setup({ responses: [new NetworkError()] });
    await submissions.submit(SUBMISSION);
    const reopened = setup({ responses: [ACCEPTED], store });
    await reopened.submissions.retryAll();
    expect(reopened.outcomes).toEqual([{ result: ACCEPTED, pending: false }]);
    expect(reopened.submissions.count()).toBe(0);
  });
});

describe("RF-07, RF-10: datos locales", () => {
  test("WEB-22: se recuerda el último nickname", () => {
    const store = newStore();
    expect(createHistory(store).nickname()).toBe("");
    createHistory(store).rememberNickname("Íñigo");
    expect(createHistory(store).nickname()).toBe("Íñigo");
  });

  test("WEB-22: se recuerdan las partidas de cada scoreboard", () => {
    const history = createHistory(newStore());
    const result = (gameId, score) => ({
      gameId,
      nickname: "mario",
      score,
      lines: 0,
      level: 1,
      sentAt: 1,
    });
    history.addResult("a", result("g1", 10));
    history.addResult("a", result("g2", 20));
    history.addResult("b", result("g3", 30));
    history.addResult("a", result("g1", 10));
    const ids = (sid) => history.results(sid).map(({ gameId }) => gameId);
    expect([ids("a"), ids("b"), ids("c")]).toEqual([["g1", "g2"], ["g3"], []]);
  });

  test("WEB-17: sin localStorage, los datos duran lo que la página", () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    for (const backend of [undefined, full]) {
      const store = createStore(backend);
      store.set("llave", { a: 1 });
      expect(store.get("llave", null)).toEqual({ a: 1 });
    }
  });
});
