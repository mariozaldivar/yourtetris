import {
  BOARD_WIDTH,
  PIECE_SHAPES,
  PIECE_TYPES,
  VISIBLE_HEIGHT,
  ghostPiece,
  pieceCells,
} from "@yourtetris/game-logic";
import { fillBlock, resizeCanvas } from "./canvas.js";
import { PIECE_COLORS } from "./colors.js";

// Filas del buffer que se ven sobre el tablero: las piezas aparecen ahí.
const BUFFER_ROWS = 2;
const ROWS = VISIBLE_HEIGHT + BUFFER_ROWS;
const WELL_COLOR = "#ffffff";
const GRID_COLOR = "#eceef1";

/**
 * Dibuja el tablero en un canvas que se ajusta a su contenedor.
 * @param {HTMLCanvasElement} canvas
 * @param {HTMLElement} container
 * @param {(size: { cell: number, width: number, height: number }) => void} [onResize]
 *   `height` incluye las filas de aparición, sobre el tablero.
 */
export function createBoardView(canvas, container, onResize = () => {}) {
  let context = null;
  let cell = 0;
  let drawn = null;

  const toY = (y) => (ROWS - 1 - y) * cell;

  const draw = (state, hidden = false) => {
    if (!context) return;
    drawn = { state, hidden };
    const top = BUFFER_ROWS * cell;
    const width = BOARD_WIDTH * cell;
    const height = VISIBLE_HEIGHT * cell;
    context.clearRect(0, 0, width, top + height);
    context.fillStyle = WELL_COLOR;
    context.beginPath();
    context.roundRect(0, top, width, height, cell * 0.25);
    context.fill();
    context.fillStyle = GRID_COLOR;
    for (let x = 1; x < BOARD_WIDTH; x++) {
      context.fillRect(x * cell, top, 1, height);
    }
    for (let y = 1; y < VISIBLE_HEIGHT; y++) {
      context.fillRect(0, top + y * cell, width, 1);
    }
    if (!state || hidden) return;

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < BOARD_WIDTH; x++) {
        const value = state.board[y * BOARD_WIDTH + x];
        if (value === 0) continue;
        const color = PIECE_COLORS[PIECE_TYPES[value - 1]];
        fillBlock(context, x * cell, toY(y), cell, color);
      }
    }
    if (!state.piece) return;
    const color = PIECE_COLORS[state.piece.type];
    context.globalAlpha = 0.22;
    for (const [x, y] of pieceCells(ghostPiece(state))) {
      fillBlock(context, x * cell, toY(y), cell, color);
    }
    context.globalAlpha = 1;
    for (const [x, y] of pieceCells(state.piece)) {
      fillBlock(context, x * cell, toY(y), cell, color);
    }
  };

  const fit = () => {
    const { width, height } = container.getBoundingClientRect();
    const size = Math.floor(
      Math.min(width / BOARD_WIDTH, height / (ROWS + BUFFER_ROWS)),
    );
    if (size <= 0) return;
    cell = size;
    // Compensa abajo las filas de aparición: lo que se centra es el tablero.
    canvas.parentElement.style.marginBottom = `${BUFFER_ROWS * cell}px`;
    const full = { width: cell * BOARD_WIDTH, height: cell * ROWS };
    context = resizeCanvas(canvas, full.width, full.height);
    draw(drawn?.state ?? null, drawn?.hidden);
    onResize({ cell, ...full });
  };
  new ResizeObserver(fit).observe(container);
  fit();

  return {
    draw,
    /** @returns {number} Ancho de una celda en px. */
    cellWidth: () => cell || 1,
  };
}

const PREVIEW_CELL = 12;

/**
 * Dibuja una pieza sola, para el hold y la cola.
 * @param {HTMLCanvasElement} canvas
 * @param {import("@yourtetris/game-logic").PieceType|null} type
 * @param {boolean} [dimmed] Si la pieza no está disponible.
 */
export function drawPreview(canvas, type, dimmed = false) {
  const width = 4 * PREVIEW_CELL;
  const height = 2 * PREVIEW_CELL;
  const context = resizeCanvas(canvas, width, height, 2);
  context.clearRect(0, 0, width, height);
  if (!type) return;
  const cells = PIECE_SHAPES[type]["0"];
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const columns = Math.max(...xs) - Math.min(...xs) + 1;
  const rows = Math.max(...ys) - Math.min(...ys) + 1;
  const left = (width - columns * PREVIEW_CELL) / 2;
  const bottom = (height + rows * PREVIEW_CELL) / 2;
  context.globalAlpha = dimmed ? 0.3 : 1;
  for (const [x, y] of cells) {
    fillBlock(
      context,
      left + (x - Math.min(...xs)) * PREVIEW_CELL,
      bottom - (y - Math.min(...ys) + 1) * PREVIEW_CELL,
      PREVIEW_CELL,
      PIECE_COLORS[type],
    );
  }
}
