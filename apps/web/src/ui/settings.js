import { TICKS_PER_SECOND } from "@yourtetris/game-logic/protocol";
import {
  CONTROLS,
  DEFAULT_SETTINGS,
  REPEAT_LIMITS,
  assignKey,
} from "../settings.js";
import { h, openDialog } from "./dom.js";

const KEY_NAMES = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Space: "Espacio",
  Escape: "Esc",
  ShiftLeft: "Shift izq.",
  ShiftRight: "Shift der.",
};

/** @param {string} code Código de tecla. */
export const keyName = (code) =>
  KEY_NAMES[code] ?? code.replace(/^(Key|Digit)/, "");

const toMs = (ticks) => `${Math.round((ticks * 1000) / TICKS_PER_SECOND)} ms`;

/**
 * Abre los ajustes de controles.
 * @param {import("../settings.js").Settings} initial
 * @param {(settings: import("../settings.js").Settings) => void} onChange
 */
export function openSettings(initial, onChange) {
  let settings = initial;
  let listening = null;
  const body = h("div");

  const update = (next) => {
    settings = next;
    onChange(settings);
    render();
  };

  // `render` reemplaza los botones: sin esto el foco, y con él el teclado, se pierde.
  const focusKey = (control) =>
    body.querySelector(`[data-control="${control}"]`).focus();

  const slider = (name, label) => {
    const value = h("output", null, toMs(settings[name]));
    return h(
      "label",
      { class: "slider" },
      h("span", null, label),
      h("input", {
        type: "range",
        ...REPEAT_LIMITS[name],
        value: settings[name],
        oninput: ({ target }) => {
          settings = { ...settings, [name]: target.valueAsNumber };
          value.textContent = toMs(settings[name]);
          onChange(settings);
        },
      }),
      value,
    );
  };

  const render = () =>
    body.replaceChildren(
      h("h3", null, "Teclado"),
      h(
        "ul",
        { class: "keys" },
        ...Object.entries(CONTROLS).map(([control, label]) =>
          h(
            "li",
            null,
            h("span", null, label),
            h(
              "button",
              {
                type: "button",
                "data-control": control,
                "aria-label": `Cambiar tecla: ${label}`,
                onclick: () => {
                  listening = control;
                  render();
                  focusKey(control);
                },
              },
              listening === control
                ? "Pulsa una tecla"
                : settings.keys[control].map(keyName).join(" o ") ||
                    "Sin asignar",
            ),
          ),
        ),
      ),
      slider("das", "Espera antes de repetir"),
      slider("arr", "Tiempo entre repeticiones"),
      h(
        "button",
        { type: "button", onclick: () => update(DEFAULT_SETTINGS) },
        "Restaurar valores",
      ),
      h("h3", null, "Pantalla táctil"),
      h(
        "ul",
        { class: "gestures" },
        h("li", null, "Toca para girar."),
        h("li", null, "Desliza a los lados para mover."),
        h("li", null, "Desliza hacia abajo despacio para bajar."),
        h("li", null, "Desliza hacia abajo rápido para soltar la pieza."),
        h("li", null, "Desliza hacia arriba para guardar la pieza."),
      ),
    );

  render();
  const dialog = openDialog("Controles", body);
  dialog.addEventListener("keydown", (event) => {
    if (!listening) return;
    event.preventDefault();
    const control = listening;
    listening = null;
    update(assignKey(settings, control, event.code));
    focusKey(control);
  });
}
