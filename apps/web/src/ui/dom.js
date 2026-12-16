/**
 * Crea un elemento. Las llaves `on…` son manejadores de eventos; el texto siempre se
 * inserta como texto, nunca como HTML.
 * @param {string} tag
 * @param {Record<string, *>|null} [props]
 * @param {...(Node|string|number|null|undefined|false)} children
 * @returns {HTMLElement}
 */
export function h(tag, props, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props ?? {})) {
    if (name.startsWith("on")) {
      element.addEventListener(name.slice(2).toLowerCase(), value);
    } else if (value === true) element.setAttribute(name, "");
    else if (value !== false && value != null) {
      element.setAttribute(name, value);
    }
  }
  element.append(
    ...children.filter((child) => child != null && child !== false),
  );
  return element;
}

const numbers = new Intl.NumberFormat("es", { useGrouping: "always" });
const dates = new Intl.DateTimeFormat("es", { dateStyle: "medium" });

/** @param {number} value */
export const formatNumber = (value) => numbers.format(value);

/** @param {number} ms epoch ms */
export const formatDate = (ms) => dates.format(ms);

/**
 * Abre un diálogo modal que se elimina al cerrarse.
 * @param {string} title
 * @param {...Node} content
 * @returns {HTMLDialogElement}
 */
export function openDialog(title, ...content) {
  const dialog = h(
    "dialog",
    { "aria-label": title, onclose: () => dialog.remove() },
    h(
      "header",
      { class: "dialog-header" },
      h("h2", null, title),
      h("button", { type: "button", onclick: () => dialog.close() }, "Cerrar"),
    ),
    ...content,
  );
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
