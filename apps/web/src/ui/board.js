import {
  BOARD_WIDTH,
  PIECE_SHAPES,
  PIECE_TYPES,
  VISIBLE_HEIGHT,
  ghostPiece,
  pieceCells,
} from "@yourtetris/game-logic";

// Filas del buffer que se ven sobre el tablero: las piezas aparecen ahí.
const BUFFER_ROWS = 2;
const ROWS = VISIBLE_HEIGHT + BUFFER_ROWS;
const GRID_COLOR = "#222a35";
const WELL_COLOR = "#171c24";

const COLORS = {
  I: "#45c4e6",
  J: "#5b80f0",
  L: "#f09a3e",
  O: "#f0cf45",
  S: "#5fcb63",
  T: "#b565e8",
  Z: "#ec5a5f",
};

function resizeCanvas(canvas, width, height) {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const context = canvas.getContext("2d");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  return context;
}

function fillCell(context, x, y, size, color) {
  context.fillStyle = color;
  context.fillRect(x + 1, y + 1, size - 2, size - 2);
  context.fillStyle = "rgb(255 255 255 / 0.22)";
  context.fillRect(x + 1, y + 1, size - 2, Math.max(2, size / 8));
}

/**
 * Dibuja el tablero en un canvas que se ajusta a su contenedor.
 * @param {HTMLCanvasElement} canvas
 * @param {HTMLElement} container
 */
export function createBoardView(canvas, container) {
  let context = null;
  let cell = 0;
  let drawn = null;

  const draw = (state, hidden = false) => {
    if (!context) return;
    drawn = { state, hidden };
    const top = BUFFER_ROWS * cell;
    const width = BOARD_WIDTH * cell;
    const height = VISIBLE_HEIGHT * cell;
    context.clearRect(0, 0, width, top + height);
    context.fillStyle = WELL_COLOR;
    context.fillRect(0, top, width, height);
    context.fillStyle = GRID_COLOR;
    for (let x = 1; x < BOARD_WIDTH; x++) {
      context.fillRect(x * cell, top, 1, height);
    }
    for (let y = 0; y < VISIBLE_HEIGHT; y++) {
      context.fillRect(0, top + y * cell, width, 1);
    }
    if (!state || hidden) return;

    const toY = (y) => (ROWS - 1 - y) * cell;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < BOARD_WIDTH; x++) {
        const value = state.board[y * BOARD_WIDTH + x];
        if (value === 0) continue;
        fillCell(
          context,
          x * cell,
          toY(y),
          cell,
          COLORS[PIECE_TYPES[value - 1]],
        );
      }
    }
    if (!state.piece) return;
    const color = COLORS[state.piece.type];
    context.strokeStyle = color;
    context.lineWidth = 2;
    for (const [x, y] of pieceCells(ghostPiece(state))) {
      context.strokeRect(x * cell + 3, toY(y) + 3, cell - 6, cell - 6);
    }
    for (const [x, y] of pieceCells(state.piece)) {
      fillCell(context, x * cell, toY(y), cell, color);
    }
  };

  const fit = () => {
    const { width, height } = container.getBoundingClientRect();
    const size = Math.floor(Math.min(width / BOARD_WIDTH, height / ROWS));
    if (size <= 0) return;
    cell = size;
    context = resizeCanvas(canvas, cell * BOARD_WIDTH, cell * ROWS);
    draw(drawn?.state ?? null, drawn?.hidden);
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
  const context = resizeCanvas(canvas, width, height);
  context.clearRect(0, 0, width, height);
  if (!type) return;
  const cells = PIECE_SHAPES[type]["0"];
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const columns = Math.max(...xs) - Math.min(...xs) + 1;
  const rows = Math.max(...ys) - Math.min(...ys) + 1;
  const left = (width - columns * PREVIEW_CELL) / 2;
  const bottom = (height + rows * PREVIEW_CELL) / 2;
  context.globalAlpha = dimmed ? 0.35 : 1;
  for (const [x, y] of cells) {
    fillCell(
      context,
      left + (x - Math.min(...xs)) * PREVIEW_CELL,
      bottom - (y - Math.min(...ys) + 1) * PREVIEW_CELL,
      PREVIEW_CELL,
      COLORS[type],
    );
  }
}
