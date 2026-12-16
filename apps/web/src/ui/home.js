import { DEMO_ID } from "../api/mock.js";
import { h } from "./dom.js";

/** @param {HTMLElement} root */
export function mountHome(root) {
  root.replaceChildren(
    h(
      "main",
      { class: "page" },
      h("h1", null, "YourTetris"),
      h(
        "p",
        null,
        "Crea un scoreboard, comparte su enlace y compite con quien lo abra. Para jugar no hace falta cuenta.",
      ),
      h(
        "p",
        { class: "actions" },
        h("a", { class: "button primary", href: "/me" }, "Crear un scoreboard"),
        h("a", { class: "button", href: `/s/${DEMO_ID}` }, "Jugar la demo"),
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
      h("h1", null, "Página no encontrada"),
      h("a", { href: "/" }, "Ir al inicio"),
    ),
  );
}
