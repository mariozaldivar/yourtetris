import { nextRandom } from "./prng.js";

/** Tipos de pieza, en el orden que tiene cada bolsa antes de barajarse. */
export const PIECE_TYPES = Object.freeze(["I", "J", "L", "O", "S", "T", "Z"]);

/**
 * Baraja una bolsa de 7 piezas con Fisher–Yates, de la última a la primera.
 * @param {number} rng Estado uint32 del PRNG.
 * @returns {{ bag: string[], rng: number }}
 */
export function shuffleBag(rng) {
  const bag = [...PIECE_TYPES];
  for (let i = bag.length - 1; i > 0; i--) {
    const random = nextRandom(rng);
    rng = random.state;
    const j = random.value % (i + 1);
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return { bag, rng };
}
