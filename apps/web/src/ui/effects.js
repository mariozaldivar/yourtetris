import {
  BOARD_WIDTH,
  PIECE_TYPES,
  VISIBLE_HEIGHT,
  pieceCells,
} from "@yourtetris/game-logic";
import { fillBlock, resizeCanvas } from "./canvas.js";
import { PIECE_COLORS } from "./colors.js";
import { formatNumber, h } from "./dom.js";

const LOCK_MS = 160;
const TRAIL_MS = 260;
const SWEEP_MS = 420;
const PARTICLE_MS = 850;
const CURTAIN_MS = 700;
const GRAVITY_CELLS = 38; // Celdas por segundo al cuadrado.

const LINES = ["", "Simple", "Doble", "Triple", "Tetris"];
const TSPINS = { mini: "T-Spin mini", full: "T-Spin" };

/**
 * Textos que anuncian una pieza fijada.
 * @param {import("@yourtetris/game-logic").LockResult} lock
 * @returns {{ title: string, points: string, extras: string[], big: boolean } | null}
 *   `null` si no dio puntos.
 */
export function describeLock({ rows, tspin, points, combo, backToBack }) {
  if (points === 0) return null;
  const lines = rows.length;
  return {
    title: [TSPINS[tspin], LINES[lines]].filter(Boolean).join(" "),
    points: `+${formatNumber(points)}`,
    extras: [
      backToBack && "Back-to-back",
      combo > 1 && `Combo ×${combo - 1}`,
    ].filter(Boolean),
    big: lines === 4 || (tspin === "full" && lines > 0),
  };
}

const easeOut = (t) => 1 - (1 - t) ** 3;
// Reinicia una animación de CSS en un elemento que ya la tiene.
const replay = (element, name) => {
  element.classList.remove(name);
  void element.offsetWidth;
  element.classList.add(name);
};

/**
 * Efectos sobre el tablero: barridos, partículas y textos. Van en su propia capa, así
 * que nunca retrasan ni alteran el juego.
 * @param {HTMLElement} well Contenedor del tablero y de los efectos.
 */
export function createEffects(well) {
  const canvas = h("canvas", { class: "fx", "aria-hidden": "true" });
  const callouts = h("div", { class: "callouts", "aria-hidden": "true" });
  well.append(canvas, callouts);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  let context = null;
  let size = { cell: 0, width: 0, height: 0 };
  let active = [];
  let dirty = false;

  const toY = (y) => size.height - (y + 1) * size.cell;

  // `paint` recibe el avance de 0 a 1 y los segundos desde el inicio.
  const add = (duration, paint, delay = 0) =>
    active.push({ duration, paint, delay, start: null });

  const announce = (className, parts, atPercent) => {
    callouts.querySelector(`.${className.split(" ")[0]}`)?.remove();
    const element = h(
      "div",
      { class: className, onanimationend: () => element.remove() },
      ...parts,
    );
    element.style.top = `${atPercent}%`;
    callouts.append(element);
  };

  const flashPiece = (piece) => {
    const cells = pieceCells(piece);
    add(LOCK_MS, (t) => {
      context.globalAlpha = 0.75 * (1 - t);
      for (const [x, y] of cells) {
        fillBlock(context, x * size.cell, toY(y), size.cell, "#ffffff");
      }
    });
  };

  const trail = (piece, distance) => {
    const tops = new Map();
    for (const [x, y] of pieceCells(piece)) {
      tops.set(x, Math.max(y, tops.get(x) ?? 0));
    }
    const color = PIECE_COLORS[piece.type];
    add(TRAIL_MS, (t) => {
      for (const [x, y] of tops) {
        const bottom = toY(y);
        const length = distance * size.cell * (1 - easeOut(t));
        const gradient = context.createLinearGradient(
          0,
          bottom - length,
          0,
          bottom,
        );
        gradient.addColorStop(0, `${color}00`);
        gradient.addColorStop(1, `${color}66`);
        context.globalAlpha = 1 - t;
        context.fillStyle = gradient;
        context.fillRect(
          x * size.cell + 1,
          bottom - length,
          size.cell - 2,
          length,
        );
      }
    });
  };

  const sweep = (rows, big) => {
    for (const [i, y] of rows.entries()) {
      add(
        SWEEP_MS,
        (t) => {
          const width = size.width * easeOut(Math.min(1, t * 2));
          context.globalAlpha = 1 - t;
          context.fillStyle = big ? "#1238ff" : "#15181d";
          context.fillRect(
            (size.width - width) / 2,
            toY(y) + (size.cell * t) / 2,
            width,
            size.cell * (1 - t),
          );
        },
        i * 35,
      );
    }
  };

  const burst = (rows, before, piece, big) => {
    const placed = new Set(pieceCells(piece).map(([x, y]) => `${x},${y}`));
    const particles = rows.flatMap((y) =>
      Array.from({ length: BOARD_WIDTH }, (_, x) => {
        const value = before.board[y * BOARD_WIDTH + x];
        const type = placed.has(`${x},${y}`)
          ? piece.type
          : PIECE_TYPES[value - 1];
        return Array.from({ length: big ? 4 : 2 }, () => ({
          color: PIECE_COLORS[type],
          x: x + Math.random(),
          y: y + Math.random(),
          vx: (x - BOARD_WIDTH / 2 + 0.5) * 1.6 + (Math.random() - 0.5) * 8,
          vy: 5 + Math.random() * (big ? 15 : 9),
          size: 0.14 + Math.random() * 0.24,
        }));
      }).flat(),
    );
    add(PARTICLE_MS, (t, seconds) => {
      context.globalAlpha = 1 - t ** 2;
      for (const { color, x, y, vx, vy, size: scale } of particles) {
        const left = x + vx * seconds;
        const up = y + vy * seconds - (GRAVITY_CELLS * seconds ** 2) / 2;
        const side = scale * size.cell;
        context.fillStyle = color;
        context.fillRect(
          left * size.cell,
          size.height - up * size.cell,
          side,
          side,
        );
      }
    });
  };

  return {
    /** Ajusta la capa al tamaño del tablero. */
    resize(next) {
      size = next;
      context = resizeCanvas(canvas, size.width, size.height);
      callouts.style.width = `${size.width}px`;
      callouts.style.height = `${size.height}px`;
    },

    /**
     * Anima una pieza recién fijada.
     * @param {import("@yourtetris/game-logic").LockResult} lock
     * @param {import("@yourtetris/game-logic").GameState} before
     */
    lock(lock, before) {
      const { piece, rows } = lock;
      const text = describeLock(lock);
      const dropped = (before.piece?.y ?? piece.y) - piece.y;
      if (!calm.matches) {
        flashPiece(piece);
        if (dropped > 1) {
          trail(piece, dropped);
          replay(well, "thud");
        }
        if (rows.length > 0) {
          sweep(rows, text.big);
          burst(rows, before, piece, text.big);
        }
        if (text?.big) replay(well, "quake");
      }
      if (!text) return;
      // Cerca de lo que se limpió, pero siempre dentro del tablero.
      const row = rows[0] ?? piece.y;
      const percent = 100 - ((row + 4) / VISIBLE_HEIGHT) * 100;
      announce(
        `callout${text.big ? " big" : ""}`,
        [
          h("span", { class: "callout-title" }, text.title),
          h("strong", null, text.points),
          ...text.extras.map((extra) =>
            h("span", { class: "callout-extra" }, extra),
          ),
        ],
        Math.min(70, Math.max(22, percent)),
      );
    },

    /** @param {number} level */
    levelUp(level) {
      announce("level-up", [`Nivel ${level}`], 14);
    },

    /** Cubre el tablero de abajo hacia arriba al terminar la partida. */
    gameOver() {
      if (calm.matches) return;
      add(CURTAIN_MS, (t) => {
        const rows = Math.floor(easeOut(Math.min(1, t * 1.6)) * VISIBLE_HEIGHT);
        context.globalAlpha = t < 0.7 ? 0.85 : (0.85 * (1 - t)) / 0.3;
        context.fillStyle = "#dfe3e8";
        const height = rows * size.cell;
        context.fillRect(0, size.height - height, size.width, height);
      });
    },

    /** Quita todos los efectos. */
    clear() {
      active = [];
      callouts.replaceChildren();
    },

    /** @param {number} now Hora del cuadro en ms. */
    frame(now) {
      if (!context || (active.length === 0 && !dirty)) return;
      context.clearRect(0, 0, size.width, size.height);
      for (const effect of active) {
        effect.start ??= now + effect.delay;
        const elapsed = now - effect.start;
        if (elapsed < 0) continue;
        const t = elapsed / effect.duration;
        if (t < 1) effect.paint(t, elapsed / 1000);
      }
      context.globalAlpha = 1;
      active = active.filter(({ start, duration }) => now - start < duration);
      dirty = active.length > 0;
    },
  };
}
