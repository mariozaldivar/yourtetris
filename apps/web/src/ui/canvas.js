/**
 * Ajusta un canvas a un tamaño en px de CSS, con la densidad de la pantalla.
 * @param {HTMLCanvasElement} canvas
 * @param {number} width
 * @param {number} height
 * @param {number} [detail] Más de 1 si el CSS lo amplía.
 * @returns {CanvasRenderingContext2D}
 */
export function resizeCanvas(canvas, width, height, detail = 1) {
  const ratio = (window.devicePixelRatio || 1) * detail;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const context = canvas.getContext("2d");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  return context;
}

/**
 * Dibuja un bloque con las esquinas redondeadas.
 * @param {CanvasRenderingContext2D} context
 * @param {number} x
 * @param {number} y
 * @param {number} size
 * @param {string} color
 */
export function fillBlock(context, x, y, size, color) {
  context.fillStyle = color;
  context.beginPath();
  context.roundRect(x + 0.75, y + 0.75, size - 1.5, size - 1.5, size * 0.16);
  context.fill();
}
