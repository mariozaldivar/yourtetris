import {
  LIMITS,
  NICKNAME_PATTERN,
  REASONS,
} from "@yourtetris/game-logic/protocol";
import { z } from "zod";
import { Rejection } from "./http.js";

/** Identificador de un scoreboard o de una partida. */
export const idSchema = z.uuid();

/**
 * Cuerpo de la entrega. El log solo se revisa por forma: qué ticks y acciones son
 * válidos lo decide `replay()`.
 */
export const submitSchema = z.strictObject({
  nickname: z
    .string()
    .transform((value) => value.normalize("NFC"))
    .pipe(z.string().regex(NICKNAME_PATTERN)),
  ticks: z.int().min(1).max(LIMITS.TICKS_MAX),
  log: z.array(z.tuple([z.number(), z.string()])),
});

/** Cuerpo para crear o renombrar un scoreboard. */
export const nameSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .refine((value) => {
      const { length } = [...value];
      return (
        length >= LIMITS.SCOREBOARD_NAME_MIN &&
        length <= LIMITS.SCOREBOARD_NAME_MAX
      );
    }),
});

/**
 * Valida un valor o rechaza la petición.
 * @param {import("zod").ZodType} schema
 * @param {unknown} value
 * @param {import("@yourtetris/game-logic").Reason} [reason]
 */
export function parse(schema, value, reason = REASONS.INVALID_REQUEST) {
  const result = schema.safeParse(value);
  if (!result.success) throw new Rejection(reason);
  return result.data;
}
