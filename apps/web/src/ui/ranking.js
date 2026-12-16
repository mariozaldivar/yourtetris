import { formatDate, formatNumber, h, openDialog } from "./dom.js";
import { errorMessage } from "./messages.js";

/** Aviso mientras los rankings vienen de `MockApi`. */
export const MOCK_NOTICE =
  "Versión de prueba: los rankings se guardan solo en este navegador.";

/**
 * Tabla de un ranking.
 * @param {import("@yourtetris/game-logic").RankingEntry[]} entries
 * @param {Set<string>} [own] Partidas que se resaltan.
 * @param {(entry: object) => Node} [action] Botón de cada fila.
 */
export function rankingTable(entries, own = new Set(), action) {
  if (entries.length === 0) {
    return h("p", { class: "empty" }, "Todavía no hay partidas.");
  }
  return h(
    "div",
    { class: "table-scroll" },
    h(
      "table",
      null,
      h(
        "thead",
        null,
        h(
          "tr",
          null,
          h("th", { scope: "col" }, "#"),
          h("th", { scope: "col" }, "Nickname"),
          h("th", { scope: "col", class: "number" }, "Puntos"),
          h("th", { scope: "col", class: "number" }, "Líneas"),
          h("th", { scope: "col", class: "number" }, "Nivel"),
          action && h("th", { scope: "col" }, "Acción"),
        ),
      ),
      h(
        "tbody",
        null,
        ...entries.map((entry) =>
          h(
            "tr",
            {
              class: own.has(entry.gameId) && "own",
              title: formatDate(entry.finishedAt),
            },
            h("td", null, entry.rank),
            h("td", { class: "nickname" }, entry.nickname),
            h("td", { class: "number" }, formatNumber(entry.score)),
            h("td", { class: "number" }, entry.lines),
            h("td", { class: "number" }, entry.level),
            action && h("td", null, action(entry)),
          ),
        ),
      ),
    ),
  );
}

/**
 * Abre el top 100 de un scoreboard y las partidas enviadas desde este navegador.
 * @param {object} options
 * @param {import("../api/index.js").ApiClient} options.api
 * @param {ReturnType<import("../history.js").createHistory>} options.history
 * @param {string} options.scoreboardId
 */
export async function openRanking({ api, history, scoreboardId }) {
  const recent = history.results(scoreboardId);
  const top = h("div", { "aria-live": "polite" }, h("p", null, "Cargando…"));
  openDialog(
    "Top 100",
    top,
    h("h3", null, "Tus partidas recientes"),
    recent.length === 0
      ? h("p", { class: "empty" }, "Aún no has enviado partidas aquí.")
      : h(
          "ol",
          { class: "recent" },
          ...recent.map(({ nickname, score, sentAt }) =>
            h(
              "li",
              null,
              h("strong", null, formatNumber(score)),
              ` ${nickname}, ${formatDate(sentAt)}`,
            ),
          ),
        ),
    h("p", { class: "notice" }, MOCK_NOTICE),
  );
  try {
    const { entries } = await api.getScoreboard(scoreboardId);
    const own = new Set(recent.map(({ gameId }) => gameId));
    top.replaceChildren(rankingTable(entries, own));
  } catch (error) {
    top.replaceChildren(h("p", { role: "alert" }, errorMessage(error)));
  }
}
