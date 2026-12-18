import { LIMITS } from "@yourtetris/game-logic/protocol";
import { formatNumber, h } from "./dom.js";

const MINI_SIZE = 5;

/**
 * Agrega una partida recién enviada a un ranking que todavía no la incluye.
 * @param {import("@yourtetris/game-logic").RankingEntry[]} entries De mayor a menor.
 * @param {{ gameId: string, nickname: string, score: number }} entry
 */
export function withEntry(entries, entry) {
  if (entries.some(({ gameId }) => gameId === entry.gameId)) return entries;
  const all = [...entries, entry].sort((a, b) => b.score - a.score);
  return all.slice(0, LIMITS.RANKING_SIZE).map((item) => ({
    ...item,
    rank: 1 + all.findIndex(({ score }) => score === item.score),
  }));
}

const MINOS = 26;

/** Tira de bloques de colores que enmarca el panel. Solo decora. */
const minoStrip = () =>
  h(
    "div",
    { class: "minos", "aria-hidden": "true" },
    ...Array.from({ length: MINOS }, () => h("i")),
  );

const row = ({ rank, nickname, score }, own) =>
  h(
    "li",
    { class: own && "own", "data-place": rank },
    h("span", { class: "rank" }, rank),
    h(
      "span",
      { class: "nickname" },
      nickname,
      own && h("span", { class: "own-tag" }, "tuya"),
    ),
    h("span", { class: "points" }, formatNumber(score)),
  );

/**
 * Ranking siempre visible junto al tablero, con la partida en curso en el lugar que
 * ocuparía. `mini` es la versión corta que se ve en el teléfono antes de empezar.
 * @param {object} options
 * @param {HTMLElement} options.title Nombre del scoreboard.
 * @param {HTMLElement} options.action Botón junto al título de la tabla.
 * @param {() => Set<string>} options.ownGames Partidas enviadas desde este navegador.
 */
export function createRankingPanel({ title, action, ownGames }) {
  const list = h("ol", { class: "ranking-list" });
  const mini = h("ol", { class: "ranking-list mini-ranking" });
  const note = h("p", { class: "ranking-note" }, "Cargando puntajes…");
  const element = h(
    "aside",
    { class: "ranking", "aria-label": "Tabla de puntajes" },
    minoStrip(),
    h(
      "header",
      { class: "ranking-header" },
      h(
        "div",
        { class: "ranking-title" },
        title,
        h("h2", null, "Mejores puntajes"),
      ),
      action,
    ),
    note,
    list,
    h(
      "footer",
      { class: "ranking-footer" },
      // En otra pestaña, para no perder la partida en curso.
      h(
        "a",
        { href: "/me", target: "_blank", rel: "noopener" },
        "Crea tu propio marcador",
      ),
    ),
    minoStrip(),
  );
  const miniTitle = h("p", { class: "mini-title" }, "Mejores puntajes");
  const liveRank = h("span", { class: "rank" });
  const liveGap = h("span", { class: "gap" });
  const livePoints = h("span", { class: "points" });
  const live = h(
    "li",
    { class: "live" },
    liveRank,
    h("span", { class: "nickname" }, "Tú", liveGap),
    livePoints,
  );
  let entries = [];
  let place = null;

  // Los puntajes que la partida en curso ya superó bajan un lugar.
  const renumber = (score) => {
    const others = [...list.children].filter((item) => item !== live);
    others.forEach((item, i) => {
      const { rank, score: points } = entries[i];
      const shown = rank + (points < score ? 1 : 0);
      item.firstChild.textContent = shown;
      item.dataset.place = shown;
    });
  };

  return {
    element,
    mini,
    miniTitle,

    /** @param {import("@yourtetris/game-logic").RankingEntry[]} next */
    update(next) {
      entries = next;
      const own = ownGames();
      const rows = (items) =>
        items.map((entry) => row(entry, own.has(entry.gameId)));
      const wasLive = live.isConnected;
      place = null;
      list.replaceChildren(...rows(entries));
      mini.replaceChildren(...rows(entries.slice(0, MINI_SIZE)));
      note.textContent = entries.length === 0 ? "Todavía no hay puntajes." : "";
      if (wasLive) this.showLive(Number(live.dataset.score));
    },

    /** @param {{ gameId: string, nickname: string, score: number }} entry */
    add(entry) {
      this.update(withEntry(entries, entry));
    },

    /** El ranking no se pudo cargar. Se conserva lo que ya se veía. */
    fail() {
      if (entries.length === 0) {
        note.textContent = "No se pudieron cargar los puntajes.";
      }
    },

    /**
     * Muestra la partida en curso en su lugar.
     * @param {number|null} score `null` la quita.
     */
    showLive(score) {
      if (score === null) {
        live.remove();
        place = null;
        renumber(0);
        return;
      }
      const above = entries.filter((entry) => entry.score > score).length;
      const beaten = entries.filter((entry) => entry.score < score).length;
      const others = [...list.children].filter((item) => item !== live);
      const next = others[above] ?? null;
      const moved = !live.isConnected || live.nextElementSibling !== next;
      live.dataset.score = score;
      liveRank.textContent = above + 1;
      live.dataset.place = above + 1;
      livePoints.textContent = formatNumber(score);
      const ahead = entries[above - 1];
      liveGap.textContent = ahead
        ? `a ${formatNumber(ahead.score - score)} del ${ahead.rank}.º`
        : entries.length > 0
          ? "Primer lugar"
          : "";
      if (place !== `${above}/${beaten}`) renumber(score);
      place = `${above}/${beaten}`;
      if (!moved) return;
      list.insertBefore(live, next);
      // Solo se desplaza la lista, nunca la página.
      list.scrollTop = live.offsetTop - list.offsetTop - list.clientHeight / 2;
    },
  };
}
