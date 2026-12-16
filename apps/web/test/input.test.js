import { describe, expect, test } from "vitest";
import { GESTURE, createGestures } from "../src/input/gestures.js";
import { createKeyboard } from "../src/input/keyboard.js";
import {
  DEFAULT_SETTINGS,
  assignKey,
  loadSettings,
  saveSettings,
} from "../src/settings.js";
import { newStore } from "./support.js";

// Simula `ticks` ticks y devuelve las acciones como pares [tick, acción]. `events`
// indica qué hacer antes de cada tick.
const run = (input, ticks, events = {}) => {
  const log = [];
  for (let tick = 0; tick < ticks; tick++) {
    events[tick]?.();
    for (const action of input.tick()) log.push([tick, action]);
  }
  return log;
};

describe("RF-04: teclado", () => {
  test.each([
    ["ArrowLeft", "left"],
    ["ArrowRight", "right"],
    ["ArrowDown", "softDropOn"],
    ["Space", "hardDrop"],
    ["ArrowUp", "cw"],
    ["KeyX", "cw"],
    ["KeyZ", "ccw"],
    ["KeyC", "hold"],
    ["ShiftLeft", "hold"],
    ["ShiftRight", "hold"],
  ])("WEB-01: %s produce %s", (code, action) => {
    const keyboard = createKeyboard(DEFAULT_SETTINGS);
    keyboard.press(code);
    expect(keyboard.tick()).toEqual([action]);
  });

  test("WEB-01: Esc es la pausa y no llega al motor", () => {
    const keyboard = createKeyboard(DEFAULT_SETTINGS);
    expect(keyboard.controlFor("Escape")).toBe("pause");
    keyboard.press("Escape");
    expect(keyboard.tick()).toEqual([]);
  });

  test("WEB-02: DAS de 10 ticks y ARR de 2", () => {
    const keyboard = createKeyboard(DEFAULT_SETTINGS);
    expect(run(keyboard, 16, { 0: () => keyboard.press("ArrowLeft") })).toEqual(
      [
        [0, "left"],
        [10, "left"],
        [12, "left"],
        [14, "left"],
      ],
    );
  });

  test("WEB-03: soltar antes del DAS da una sola acción", () => {
    const keyboard = createKeyboard(DEFAULT_SETTINGS);
    expect(
      run(keyboard, 30, {
        0: () => keyboard.press("ArrowLeft"),
        9: () => keyboard.release("ArrowLeft"),
      }),
    ).toEqual([[0, "left"]]);
  });

  test("WEB-04: gana la última dirección, y la otra se reanuda con DAS", () => {
    const keyboard = createKeyboard(DEFAULT_SETTINGS);
    expect(
      run(keyboard, 33, {
        0: () => keyboard.press("ArrowLeft"),
        5: () => keyboard.press("ArrowRight"),
        20: () => keyboard.release("ArrowRight"),
      }),
    ).toEqual([
      [0, "left"],
      [5, "right"],
      [15, "right"],
      [17, "right"],
      [19, "right"],
      [30, "left"],
      [32, "left"],
    ]);
  });

  test("WEB-05: soft drop sostenido, con repetición del sistema", () => {
    const keyboard = createKeyboard(DEFAULT_SETTINGS);
    expect(
      run(keyboard, 10, {
        0: () => keyboard.press("ArrowDown"),
        2: () => keyboard.press("ArrowDown"),
        3: () => keyboard.press("ArrowDown"),
        6: () => keyboard.release("ArrowDown"),
      }),
    ).toEqual([
      [0, "softDropOn"],
      [6, "softDropOff"],
    ]);
  });

  test("WEB-06: los ajustes se guardan y se recuperan", () => {
    const store = newStore();
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS);
    const settings = {
      ...assignKey(DEFAULT_SETTINGS, "left", "KeyX"),
      das: 8,
      arr: 1,
    };
    saveSettings(store, settings);
    const loaded = loadSettings(store);
    expect([loaded.das, loaded.arr]).toEqual([8, 1]);
    expect(loaded.keys.left).toEqual(["KeyX"]);
    expect(loaded.keys.cw).toEqual(["ArrowUp"]);
  });

  test("WEB-06: los ajustes dañados vuelven a un valor válido", () => {
    const store = newStore();
    store.set("yt.settings", { das: 999, arr: "x", keys: { left: 3 } });
    expect(loadSettings(store)).toEqual({ ...DEFAULT_SETTINGS, das: 30 });
  });
});

describe("RF-04b: gestos", () => {
  const CELL = 30;
  // Contacto desde (100, 100) por los puntos [dx, dy, ms]; el último es al soltar.
  const gesture = (...points) => {
    const gestures = createGestures(() => CELL);
    gestures.down(1, 100, 100, 1000);
    points.forEach(([dx, dy, ms], i) => {
      const action = i === points.length - 1 ? "up" : "move";
      gestures[action](1, 100 + dx, 100 + dy, 1000 + ms);
    });
    return gestures.tick();
  };

  test.each([
    ["9 px y 249 ms", [9, 0, 249], ["cw"]],
    ["9 px y 250 ms", [9, 0, 250], []],
    ["10 px y 100 ms", [10, 0, 100], []],
  ])("WEB-07: contacto de %s", (_, point, expected) => {
    expect(gesture(point)).toEqual(expected);
  });

  test("WEB-08: el arrastre mueve una columna por celda", () => {
    expect(gesture([50, 0, 100], [105, 0, 200], [105, 0, 300])).toEqual([
      "right",
      "right",
      "right",
    ]);
    expect(gesture([-105, 0, 200], [-105, 0, 300])).toEqual([
      "left",
      "left",
      "left",
    ]);
    expect(gesture([60, 0, 100], [0, 0, 300])).toEqual([
      "right",
      "right",
      "left",
      "left",
    ]);
  });

  test("WEB-09: el eje no cambia durante el gesto", () => {
    expect(gesture([12, 0, 50], [35, 200, 100], [35, -200, 300])).toEqual([
      "right",
    ]);
  });

  test("WEB-10: deslizar abajo a 1 px/ms es hard drop", () => {
    expect(gesture([0, 20, 20], [0, 100, 100])).toEqual(["hardDrop"]);
  });

  test("WEB-10: a 0.99 px/ms es soft drop hasta soltar", () => {
    const gestures = createGestures(() => CELL);
    gestures.down(1, 100, 100, 1000);
    gestures.move(1, 100, 119.8, 1020);
    expect(gestures.tick()).toEqual(["softDropOn"]);
    gestures.move(1, 100, 199, 1100);
    expect(gestures.tick()).toEqual([]);
    gestures.up(1, 100, 199, 1500);
    expect(gestures.tick()).toEqual(["softDropOff"]);
  });

  test("WEB-10: un deslizamiento que arranca lento y se acelera", () => {
    expect(gesture([0, 10, 30], [0, 80, 60], [0, 90, 70])).toEqual([
      "softDropOn",
      "softDropOff",
      "hardDrop",
    ]);
    const late = GESTURE.FLICK_WINDOW_MS + 1;
    expect(gesture([0, 10, 30], [0, 400, late], [0, 400, 300])).toEqual([
      "softDropOn",
      "softDropOff",
    ]);
  });

  test("WEB-11: deslizar arriba 40 px guarda la pieza una vez", () => {
    expect(gesture([0, -40, 100], [0, -120, 200])).toEqual(["hold"]);
    expect(gesture([0, -39, 100], [0, -39, 200])).toEqual([]);
  });

  test("WEB-12: un segundo dedo no genera acciones", () => {
    const gestures = createGestures(() => CELL);
    gestures.down(1, 100, 100, 1000);
    gestures.down(2, 200, 100, 1010);
    gestures.move(2, 300, 100, 1050);
    gestures.up(2, 300, 100, 1060);
    expect(gestures.tick()).toEqual([]);
    gestures.up(1, 100, 100, 1100);
    expect(gestures.tick()).toEqual(["cw"]);
  });

  test("WEB-12: si el sistema cancela el contacto, el soft drop se apaga", () => {
    const gestures = createGestures(() => CELL);
    gestures.down(1, 100, 100, 1000);
    gestures.move(1, 100, 115, 1100);
    gestures.cancel(1);
    expect(gestures.tick()).toEqual(["softDropOn", "softDropOff"]);
  });
});
