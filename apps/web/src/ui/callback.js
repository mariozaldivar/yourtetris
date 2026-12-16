import { mountCreator } from "./creator.js";
import { backdrop } from "./backdrop.js";
import { h } from "./dom.js";

/**
 * Vuelta del login con Google: termina la sesión y abre el panel del creador.
 * @param {HTMLElement} root
 * @param {{ api: import("../api/index.js").ApiClient }} context
 */
export async function mountCallback(root, { api }) {
  const { search } = location;
  // El código solo sirve una vez: no debe quedar en el historial.
  history.replaceState(null, "", "/me");
  root.replaceChildren(
    h(
      "main",
      { class: "page" },
      backdrop(),
      h("p", { role: "status" }, "Entrando…"),
    ),
  );
  try {
    await api.completeSignIn(search);
  } catch {
    root.replaceChildren(
      h(
        "main",
        { class: "page" },
        backdrop(),
        h("h1", null, "No se pudo iniciar sesión"),
        h("p", null, "El inicio de sesión se canceló o caducó."),
        h("a", { class: "button primary", href: "/me" }, "Intentar de nuevo"),
      ),
    );
    return;
  }
  await mountCreator(root, { api });
}
