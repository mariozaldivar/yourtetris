import { Buffer } from "node:buffer";
import { REASONS, REASON_STATUS } from "@yourtetris/game-logic/protocol";

/** Petición que la API rechaza con un motivo del contrato. */
export class Rejection extends Error {
  /** @param {import("@yourtetris/game-logic").Reason} reason */
  constructor(reason) {
    super(reason);
    this.name = "Rejection";
    this.reason = reason;
  }
}

/** Falta la sesión o el token no es válido. */
export class Unauthorized extends Error {}

/**
 * Respuesta JSON para API Gateway (formato 2.0).
 * @param {number} statusCode
 * @param {unknown} body
 * @param {Record<string, string>} [headers]
 */
export function json(statusCode, body, headers) {
  return {
    statusCode,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
      ...headers,
    },
    body: JSON.stringify(body),
  };
}

/** Respuesta 204. */
export const noContent = () => ({
  statusCode: 204,
  headers: { "cache-control": "no-store" },
});

/**
 * Lee el cuerpo JSON de una petición.
 * @param {object} event
 * @param {number} maxBytes
 * @returns {unknown}
 */
export function readJson(event, maxBytes) {
  const bytes = Buffer.from(
    event.body ?? "",
    event.isBase64Encoded ? "base64" : "utf8",
  );
  if (bytes.length > maxBytes) throw new Rejection(REASONS.TOO_LARGE);
  try {
    return JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new Rejection(REASONS.INVALID_REQUEST);
  }
}

/**
 * Convierte los errores de un handler en respuestas. Los que no son del contrato dan
 * 500 sin detalles y quedan en el log.
 * @param {ReturnType<import("./telemetry.js").createTelemetry>} telemetry
 * @param {(event: object) => Promise<object>} handle
 * @returns {(event: object) => Promise<object>}
 */
export function withErrors(telemetry, handle) {
  return async (event) => {
    try {
      return await handle(event);
    } catch (error) {
      if (error instanceof Rejection) {
        const { reason } = error;
        return json(REASON_STATUS[reason], { status: "rejected", reason });
      }
      if (error instanceof Unauthorized) return json(401, { status: "error" });
      telemetry.error(error, {
        requestId: event.requestContext?.requestId,
        path: event.rawPath,
        gameId: event.pathParameters?.gameId,
        scoreboardId: event.pathParameters?.sid,
      });
      return json(500, { status: "error" });
    }
  };
}
