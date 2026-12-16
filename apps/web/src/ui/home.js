import { backdrop } from "./backdrop.js";
import { h } from "./dom.js";

/**
 * @param {HTMLElement} root
 * @param {{ api: import("../api/index.js").ApiClient }} context
 */
export function mountHome(root, { api }) {
  root.replaceChildren(
    h(
      "main",
      { class: "page" },
      backdrop(),
      h("h1", { class: "wordmark" }, "YourTetris"),
      h(
        "p",
        null,
        "Crea un scoreboard, comparte su enlace y compite con quien lo abra. Para jugar no hace falta cuenta.",
      ),
      h(
        "p",
        { class: "actions" },
        h("a", { class: "button primary", href: "/me" }, "Crear un scoreboard"),
        api.demoId &&
          h(
            "a",
            { class: "button", href: `/s/${api.demoId}` },
            "Jugar la demo",
          ),
      ),
    ),
  );
}

/** @param {HTMLElement} root */
export function mountNotFound(root) {
  root.replaceChildren(
    h(
      "main",
      { class: "page" },
      backdrop(),
      h("h1", null, "Página no encontrada"),
      h("a", { href: "/" }, "Ir al inicio"),
    ),
  );
}
