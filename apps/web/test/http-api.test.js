// WEB-15 con la API real: HttpApi y la sesión de Cognito contra un fetch simulado.
import { describe, expect, test } from "vitest";
import { createHttpApi } from "../src/api/http.js";
import { createAuth } from "../src/auth/session.js";
import { fakeClock, newStore } from "./support.js";

const reply = (status, body, type = "application/json") =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: body === undefined ? {} : { "content-type": type },
  });

// fetch que responde en orden y guarda lo que se pidió.
const fakeFetch = (...responses) => {
  const calls = [];
  const fetch = async (url, { method, headers, body }) => {
    calls.push({ method, url, headers, body: body && String(body) });
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  return { fetch, calls };
};

const setupApi = (token, ...responses) => {
  const { fetch, calls } = fakeFetch(...responses);
  const auth = { accessToken: async () => token };
  return { api: createHttpApi({ auth, fetch }), calls };
};

describe("WEB-15: HttpApi", () => {
  test("RF-02: iniciar una partida sin sesión y con sesión", async () => {
    const game = { gameId: "g", seed: 1, startedAt: 2, expiresAt: 3 };
    const anonymous = setupApi(null, reply(201, game));
    expect(await anonymous.api.startGame("a")).toEqual(game);
    expect(anonymous.calls).toEqual([
      { method: "POST", url: "/api/scoreboards/a/games", headers: {} },
    ]);
    const signed = setupApi("token", reply(201, game));
    await signed.api.startGame("a");
    expect(signed.calls[0].headers).toEqual({ authorization: "Bearer token" });
  });

  test("CA-07: la entrega solo lleva nickname, ticks y log", async () => {
    const { api, calls } = setupApi(null, reply(200, { status: "accepted" }));
    await api.submitGame("g", {
      nickname: "mario",
      ticks: 5,
      log: [[0, "left"]],
      score: 999,
    });
    expect(calls).toEqual([
      {
        method: "POST",
        url: "/api/games/g/submit",
        headers: { "content-type": "application/json" },
        body: '{"nickname":"mario","ticks":5,"log":[[0,"left"]]}',
      },
    ]);
  });

  test.each([
    [404, "SCOREBOARD_NOT_FOUND"],
    [410, "EXPIRED"],
    [422, "TOO_FAST"],
  ])("un %i %s conserva su motivo", async (status, reason) => {
    const { api } = setupApi(null, reply(status, { reason }));
    await expect(api.startGame("a")).rejects.toMatchObject({
      name: "ApiError",
      status,
      reason,
    });
  });

  test("RNF-04: sin red, y un error que no es JSON", async () => {
    const { api } = setupApi(
      null,
      new TypeError("Failed to fetch"),
      reply(503, "<html>", "text/html"),
    );
    await expect(api.startGame("a")).rejects.toMatchObject({
      name: "NetworkError",
    });
    await expect(api.startGame("a")).rejects.toMatchObject({ status: 503 });
  });

  test("RF-11: las rutas del creador exigen sesión", async () => {
    const { api, calls } = setupApi(null);
    await expect(api.listScoreboards()).rejects.toMatchObject({ status: 401 });
    expect(calls).toEqual([]);
  });

  test("RF-14: una entrada quitada no reaparece por el caché", async () => {
    const cached = { name: "x", entries: [{ gameId: "g" }, { gameId: "h" }] };
    const { api, calls } = setupApi("token", reply(204), reply(200, cached));
    await api.deleteEntry("a", "g");
    expect(calls[0]).toMatchObject({
      method: "DELETE",
      url: "/api/me/scoreboards/a/entries/g",
    });
    const { entries } = await api.getScoreboard("a");
    expect(entries).toEqual([{ gameId: "h" }]);
  });
});

describe("RF-11: sesión con Cognito", () => {
  // Datos del token: { "sub": "u1", "name": "Íñigo" }.
  const ID_TOKEN = "x.eyJzdWIiOiJ1MSIsIm5hbWUiOiLDjcOxaWdvIn0.x";
  const TOKENS = { id_token: ID_TOKEN, access_token: "a1", expires_in: 3600 };
  const USER = { userId: "u1", name: "Íñigo" };

  const setup = (...responses) => {
    const { fetch, calls } = fakeFetch(...responses);
    const visited = [];
    const store = newStore();
    const clock = fakeClock();
    const auth = createAuth({
      authUrl: "https://auth.test",
      clientId: "cliente",
      origin: "https://ejemplo.test",
      store,
      loginStore: newStore(),
      fetch,
      navigate: (url) => visited.push(new URL(url)),
      now: clock.now,
    });
    return { auth, calls, visited, store, clock };
  };
  const signIn = async (context) => {
    await context.auth.signIn();
    const state = context.visited[0].searchParams.get("state");
    await context.auth.completeSignIn(`?code=c1&state=${state}`);
  };

  test("login con PKCE", async () => {
    const context = setup(reply(200, { ...TOKENS, refresh_token: "r1" }));
    await signIn(context);
    const { origin, pathname, searchParams } = context.visited[0];
    expect(origin + pathname).toBe("https://auth.test/oauth2/authorize");
    expect(Object.fromEntries(searchParams)).toEqual({
      response_type: "code",
      client_id: "cliente",
      redirect_uri: "https://ejemplo.test/auth/callback",
      identity_provider: "Google",
      scope: "openid email profile",
      state: expect.stringMatching(/^[\w-]{43}$/),
      code_challenge: expect.stringMatching(/^[\w-]{43}$/),
      code_challenge_method: "S256",
    });
    expect(context.calls[0].url).toBe("https://auth.test/oauth2/token");
    expect(
      Object.fromEntries(new URLSearchParams(context.calls[0].body)),
    ).toEqual({
      client_id: "cliente",
      grant_type: "authorization_code",
      code: "c1",
      redirect_uri: "https://ejemplo.test/auth/callback",
      code_verifier: expect.stringMatching(/^[\w-]{43}$/),
    });
    expect(await context.auth.getUser()).toEqual(USER);
    expect(await context.auth.accessToken()).toBe("a1");
    expect(context.store.get("yt.refresh", null)).toBe("r1");
  });

  test.each(["?code=c1&state=otro", "?error=access_denied", ""])(
    "una vuelta no válida (%j) no pide tokens",
    async (search) => {
      const { auth, calls } = setup();
      await auth.signIn();
      await expect(auth.completeSignIn(search)).rejects.toThrow();
      expect(calls).toEqual([]);
    },
  );

  test("el access token se renueva al caducar, una sola vez", async () => {
    const context = setup(
      reply(200, { ...TOKENS, refresh_token: "r1" }),
      reply(200, { ...TOKENS, access_token: "a2" }),
    );
    await signIn(context);
    context.clock.time += 3600 * 1000;
    const { auth, calls } = context;
    expect(await Promise.all([auth.accessToken(), auth.accessToken()])).toEqual(
      ["a2", "a2"],
    );
    expect(calls).toHaveLength(2);
    expect(calls[1].body).toBe(
      "client_id=cliente&grant_type=refresh_token&refresh_token=r1",
    );
  });

  test("si Cognito rechaza la renovación, la sesión termina", async () => {
    const { auth, store } = setup(reply(400, { error: "invalid_grant" }));
    store.set("yt.refresh", "viejo");
    expect(await auth.getUser()).toBeNull();
    expect(store.get("yt.refresh", null)).toBeNull();
  });

  test("sin red, la sesión se conserva", async () => {
    const { auth, store } = setup(new TypeError("Failed to fetch"));
    store.set("yt.refresh", "r1");
    await expect(auth.getUser()).rejects.toMatchObject({
      name: "NetworkError",
    });
    expect(store.get("yt.refresh", null)).toBe("r1");
  });

  test("salir revoca el token y cierra la sesión de Cognito", async () => {
    const { auth, store, calls, visited } = setup(reply(200));
    store.set("yt.refresh", "r1");
    await auth.signOut();
    expect(calls[0]).toMatchObject({
      url: "https://auth.test/oauth2/revoke",
      body: "client_id=cliente&token=r1",
    });
    expect(visited[0].href).toBe(
      "https://auth.test/logout?client_id=cliente&logout_uri=https%3A%2F%2Fejemplo.test%2Fme",
    );
    expect(store.get("yt.refresh", null)).toBeNull();
  });
});
