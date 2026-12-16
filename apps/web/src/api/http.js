import { ApiError, NetworkError } from "./errors.js";

const TIMEOUT_MS = 30_000;

/**
 * Cliente de la API real (docs/spec/05-api.md).
 * @param {object} options
 * @param {ReturnType<import("../auth/session.js").createAuth>} options.auth
 * @param {typeof fetch} [options.fetch]
 */
export function createHttpApi({
  auth,
  fetch = (...args) => globalThis.fetch(...args),
}) {
  // El ranking se cachea 15 s: sin esto, una entrada recién quitada reaparecería.
  const removed = new Set();

  const request = async (method, path, { body, token } = {}) => {
    let response;
    let data;
    try {
      response = await fetch(`/api${path}`, {
        method,
        headers: {
          ...(body && { "content-type": "application/json" }),
          ...(token && { authorization: `Bearer ${token}` }),
        },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const text = await response.text();
      // Un error de CloudFront o de WAF puede llegar como HTML.
      data = /json/.test(response.headers.get("content-type") ?? "")
        ? JSON.parse(text)
        : undefined;
    } catch {
      throw new NetworkError();
    }
    if (!response.ok) throw new ApiError(response.status, data?.reason);
    return data;
  };

  const asCreator = async (method, path, body) => {
    const token = await auth.accessToken();
    if (!token) throw new ApiError(401);
    return request(method, `/me${path}`, { body, token });
  };
  const at = (...parts) => parts.map((part) => `/${part}`).join("");

  return {
    async getScoreboard(sid) {
      const scoreboard = await request("GET", at("scoreboards", sid));
      return {
        ...scoreboard,
        entries: scoreboard.entries.filter(
          ({ gameId }) => !removed.has(gameId),
        ),
      };
    },
    startGame: async (sid) =>
      request("POST", at("scoreboards", sid, "games"), {
        token: await auth.accessToken(),
      }),
    submitGame: (gameId, { nickname, ticks, log }) =>
      request("POST", at("games", gameId, "submit"), {
        body: { nickname, ticks, log },
      }),
    listScoreboards: () => asCreator("GET", "/scoreboards"),
    createScoreboard: (name) => asCreator("POST", "/scoreboards", { name }),
    renameScoreboard: (sid, name) =>
      asCreator("PATCH", at("scoreboards", sid), { name }),
    deleteScoreboard: (sid) => asCreator("DELETE", at("scoreboards", sid)),
    async deleteEntry(sid, gameId) {
      await asCreator("DELETE", at("scoreboards", sid, "entries", gameId));
      removed.add(gameId);
    },
    listGames: (cursor) =>
      asCreator(
        "GET",
        cursor ? `/games?cursor=${encodeURIComponent(cursor)}` : "/games",
      ),
    getUser: auth.getUser,
    signIn: auth.signIn,
    completeSignIn: auth.completeSignIn,
    signOut: auth.signOut,
    signInLabel: "Entrar con Google",
    notice: null,
    demoId: null,
  };
}
