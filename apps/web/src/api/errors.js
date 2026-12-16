/** Respuesta de error de la API, con su código HTTP y su motivo. */
export class ApiError extends Error {
  /**
   * @param {number} status
   * @param {import("@yourtetris/game-logic").Reason} [reason]
   */
  constructor(status, reason) {
    super(reason ?? `HTTP ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.reason = reason;
  }
}

/** La petición no llegó al servidor o no hubo respuesta. */
export class NetworkError extends Error {
  /** @param {string} [message] */
  constructor(message = "Sin conexión") {
    super(message);
    this.name = "NetworkError";
  }
}

/**
 * Indica si conviene repetir la petición más tarde.
 * @param {unknown} error
 * @returns {boolean}
 */
export function isRetryable(error) {
  return (
    error instanceof NetworkError ||
    (error instanceof ApiError && (error.status === 429 || error.status >= 500))
  );
}
