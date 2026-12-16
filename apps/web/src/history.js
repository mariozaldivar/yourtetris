const NICKNAME_KEY = "yt.nickname";
const RESULTS_KEY = "yt.results";
const RESULTS_PER_SCOREBOARD = 20;

/**
 * Recuerda en este navegador el último nickname y las partidas enviadas.
 * @param {ReturnType<import("./storage.js").createStore>} store
 */
export function createHistory(store) {
  return {
    /** @returns {string} Último nickname usado, o vacío. */
    nickname: () => store.get(NICKNAME_KEY, ""),

    /** @param {string} nickname */
    rememberNickname(nickname) {
      store.set(NICKNAME_KEY, nickname);
    },

    /**
     * Partidas enviadas en un scoreboard, de la más reciente a la más antigua.
     * @param {string} scoreboardId
     * @returns {{ gameId: string, nickname: string, score: number, lines: number, level: number, sentAt: number }[]}
     */
    results(scoreboardId) {
      return store.get(RESULTS_KEY, {})[scoreboardId] ?? [];
    },

    /**
     * @param {string} scoreboardId
     * @param {{ gameId: string, nickname: string, score: number, lines: number, level: number, sentAt: number }} result
     */
    addResult(scoreboardId, result) {
      const all = store.get(RESULTS_KEY, {});
      const others = (all[scoreboardId] ?? []).filter(
        ({ gameId }) => gameId !== result.gameId,
      );
      all[scoreboardId] = [result, ...others].slice(0, RESULTS_PER_SCOREBOARD);
      store.set(RESULTS_KEY, all);
    },
  };
}
