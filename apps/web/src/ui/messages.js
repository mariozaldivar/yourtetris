import { NetworkError } from "../api/errors.js";

const BY_REASON = {
  SCOREBOARD_NOT_FOUND: "Este scoreboard no existe o fue borrado.",
  NOT_FOUND: "La partida ya no existe.",
  EXPIRED: "La partida caducó: pasaron más de 24 horas desde que empezó.",
  LIMIT_REACHED: "Ya tienes 20 scoreboards. Borra uno para crear otro.",
  TOO_LARGE: "La partida es demasiado larga para enviarse.",
  INVALID_REQUEST: "Los datos no son válidos.",
  INVALID_LOG: "El servidor no pudo validar la partida.",
  ILLEGAL_ACTION: "El servidor no pudo validar la partida.",
  NOT_GAME_OVER: "El servidor no pudo validar la partida.",
  TOO_FAST: "El servidor no pudo validar la partida.",
};

/**
 * Mensaje para mostrar un error de la API.
 * @param {Error} error
 * @returns {string}
 */
export function errorMessage(error) {
  if (error instanceof NetworkError) {
    return "No hay conexión. Revisa tu red e inténtalo de nuevo.";
  }
  return BY_REASON[error.reason] ?? "Algo falló. Inténtalo de nuevo.";
}
