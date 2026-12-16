import { LIMITS } from "@yourtetris/game-logic/protocol";
import { backdrop } from "./backdrop.js";
import { formatDate, formatNumber, h, openDialog } from "./dom.js";
import { errorMessage } from "./messages.js";
import { rankingTable } from "./ranking.js";

const button = (label, onclick, props) =>
  h("button", { type: "button", onclick, ...props }, label);

/**
 * Panel del creador: sus scoreboards y su historial.
 * @param {HTMLElement} root
 * @param {{ api: import("../api/index.js").ApiClient }} context
 */
export async function mountCreator(root, { api }) {
  const status = h("p", { class: "field-error", role: "alert" });

  // Ejecuta una acción con su botón deshabilitado y muestra el error si falla.
  const run = async (trigger, action) => {
    status.textContent = "";
    trigger.disabled = true;
    try {
      await action();
    } catch (error) {
      status.textContent = errorMessage(error);
    } finally {
      trigger.disabled = false;
    }
  };

  const nameField = (id, value = "") => {
    const input = h("input", {
      id,
      name: "name",
      required: true,
      maxlength: LIMITS.SCOREBOARD_NAME_MAX,
      autocomplete: "off",
    });
    input.value = value;
    return input;
  };

  const list = h("ul", { class: "scoreboards" });
  const games = h("div");

  const copyLink = async (url, target) => {
    try {
      await navigator.clipboard.writeText(url);
      target.textContent = "Enlace copiado";
    } catch {
      // Sin permiso para el portapapeles: el enlace se muestra para copiarlo a mano.
      target.textContent = url;
    }
  };

  const openRename = ({ scoreboardId, name }) => {
    const input = nameField("rename", name);
    const save = h("button", { type: "submit", class: "primary" }, "Guardar");
    const dialog = openDialog(
      "Renombrar scoreboard",
      h(
        "form",
        {
          onsubmit: (event) => {
            event.preventDefault();
            run(save, async () => {
              await api.renameScoreboard(scoreboardId, input.value);
              await refresh();
            }).then(() => dialog.close());
          },
        },
        h("label", { for: input.id }, "Nombre"),
        input,
        save,
      ),
    );
    input.select();
  };

  const openDelete = ({ scoreboardId, name }) => {
    const dialog = openDialog(
      "Borrar scoreboard",
      h(
        "p",
        null,
        `Se borrará «${name}» con todas sus partidas. Su enlace dejará de funcionar y no se puede deshacer.`,
      ),
      button(
        "Borrar scoreboard",
        ({ currentTarget }) =>
          run(currentTarget, async () => {
            await api.deleteScoreboard(scoreboardId);
            await refresh();
          }).then(() => dialog.close()),
        { class: "danger" },
      ),
    );
  };

  const openEntries = async ({ scoreboardId, name }) => {
    const body = h("div", null, h("p", null, "Cargando…"));
    openDialog(`Ranking de ${name}`, body);
    const render = async () => {
      try {
        const { entries } = await api.getScoreboard(scoreboardId);
        body.replaceChildren(
          rankingTable(entries, undefined, ({ gameId, nickname }) =>
            button(
              "Quitar",
              ({ currentTarget }) =>
                run(currentTarget, async () => {
                  await api.deleteEntry(scoreboardId, gameId);
                  await Promise.all([render(), refresh()]);
                }),
              { "aria-label": `Quitar la partida de ${nickname}` },
            ),
          ),
        );
      } catch (error) {
        body.replaceChildren(h("p", { role: "alert" }, errorMessage(error)));
      }
    };
    await render();
  };

  const scoreboardItem = (item) =>
    h(
      "li",
      null,
      h("h3", null, h("a", { href: `/s/${item.scoreboardId}` }, item.name)),
      h(
        "p",
        null,
        `Creado el ${formatDate(item.createdAt)}. Partidas: ${formatNumber(item.gamesCount)}. Mejor score: ${formatNumber(item.bestScore)}.`,
      ),
      h(
        "p",
        { class: "actions" },
        button("Copiar enlace", ({ currentTarget }) =>
          copyLink(item.url, currentTarget),
        ),
        button("Ver ranking", () => openEntries(item)),
        button("Renombrar", () => openRename(item)),
        button("Borrar", () => openDelete(item)),
      ),
    );

  let names = {};
  const gameItem = (game) =>
    h(
      "li",
      null,
      h("strong", null, formatNumber(game.score)),
      ` en ${names[game.scoreboardId] ?? "otro scoreboard"}. Líneas: ${game.lines}. Nivel: ${game.level}. ${formatDate(game.finishedAt)}`,
    );

  const renderGames = async () => {
    const { games: page, nextCursor, bests } = await api.listGames();
    if (page.length === 0) {
      games.replaceChildren(
        h(
          "p",
          { class: "empty" },
          "Las partidas que juegues con la sesión iniciada aparecerán aquí.",
        ),
      );
      return;
    }
    const items = h("ul", { class: "recent" }, ...page.map(gameItem));
    let cursor = nextCursor;
    const more = button("Ver más", ({ currentTarget }) =>
      run(currentTarget, async () => {
        const next = await api.listGames(cursor);
        items.append(...next.games.map(gameItem));
        cursor = next.nextCursor;
        more.hidden = !cursor;
      }),
    );
    more.hidden = !cursor;
    games.replaceChildren(
      h("p", null, `Tu mejor score: ${formatNumber(bests.overall)}`),
      h(
        "ul",
        { class: "recent" },
        ...Object.entries(bests.byScoreboard).map(([sid, best]) =>
          h(
            "li",
            null,
            h("strong", null, formatNumber(best)),
            ` mejor en ${names[sid] ?? "otro scoreboard"}`,
          ),
        ),
      ),
      h("h3", null, "Partidas"),
      items,
      more,
    );
  };

  const refresh = async () => {
    const { scoreboards } = await api.listScoreboards();
    names = Object.fromEntries(
      scoreboards.map(({ scoreboardId, name }) => [scoreboardId, name]),
    );
    list.replaceChildren(
      ...(scoreboards.length > 0
        ? scoreboards.map(scoreboardItem)
        : [h("li", { class: "empty" }, "Todavía no tienes scoreboards.")]),
    );
    await renderGames();
  };

  const signedOut = () => [
    h("h1", null, "Tus scoreboards"),
    h("p", null, "Inicia sesión para crear y administrar scoreboards."),
    button(
      api.signInLabel,
      ({ currentTarget }) =>
        run(currentTarget, async () => {
          await api.signIn();
          await render();
        }),
      { class: "primary" },
    ),
    status,
    api.notice && h("p", { class: "notice" }, api.notice),
  ];

  const signedIn = (user) => {
    const input = nameField("new-name");
    const create = h("button", { type: "submit", class: "primary" }, "Crear");
    return [
      h(
        "header",
        { class: "page-header" },
        h("h1", null, "Tus scoreboards"),
        h("span", null, user.name),
        button("Salir", async () => {
          await api.signOut();
          await render();
        }),
      ),
      h(
        "form",
        {
          class: "create",
          onsubmit: (event) => {
            event.preventDefault();
            run(create, async () => {
              await api.createScoreboard(input.value);
              input.value = "";
              await refresh();
            });
          },
        },
        h("label", { for: input.id }, "Nombre del scoreboard"),
        input,
        create,
      ),
      status,
      list,
      h("h2", null, "Tu historial"),
      games,
      api.notice && h("p", { class: "notice" }, api.notice),
    ];
  };

  const render = async () => {
    const user = await api.getUser();
    root.replaceChildren(
      h(
        "main",
        { class: "page" },
        backdrop(),
        ...(user ? signedIn(user) : signedOut()),
      ),
    );
    if (user) await refresh();
  };

  await render();
}
