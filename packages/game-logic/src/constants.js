/** Constantes de las reglas del juego (docs/spec/03-game-logic.md). */

/** Columnas del tablero. */
export const BOARD_WIDTH = 10;

/** Filas del tablero, incluido el buffer oculto. */
export const BOARD_HEIGHT = 40;

/** Filas visibles: de `y = 0` a `y = 19`. */
export const VISIBLE_HEIGHT = 20;

/** Piezas siguientes que se muestran. */
export const QUEUE_SIZE = 5;

/** Una fila en el punto fijo de la gravedad. */
export const GRAVITY_ONE = 65536;

/**
 * Gravedad por tick en 1/65536 de fila; el índice 0 es el nivel 1. Los niveles
 * posteriores al último usan la de este.
 */
export const GRAVITY = Object.freeze([
  1092, 1377, 1768, 2310, 3075, 4168, 5758, 8106, 11634, 17026, 25415, 38708,
  60168, 95483, 154742, 256186, 433424, 749596, 1310720, 1310720,
]);

/** Factor del soft drop sobre la gravedad. */
export const SOFT_DROP_FACTOR = 20;

/** Ticks apoyada antes de fijarse, hasta el nivel de `FULL_SPEED_LEVEL`. */
export const LOCK_DELAY_TICKS = 30;

/**
 * Nivel en que la gravedad ya no aumenta. Desde el siguiente se acorta el lock delay,
 * y los puntos se siguen multiplicando por este nivel.
 */
export const FULL_SPEED_LEVEL = 20;

/** Ticks de lock delay que quita cada nivel posterior a `FULL_SPEED_LEVEL`. */
export const LOCK_DELAY_STEP = 2;

/** Reinicios del lock delay por pieza. */
export const MAX_LOCK_RESETS = 15;

/** Líneas para subir de nivel. */
export const LINES_PER_LEVEL = 10;

/** Nivel máximo, con un lock delay de 12 ticks: menos no dejaría deslizar la pieza. */
export const MAX_LEVEL = 29;
