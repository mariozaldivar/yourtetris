/**
 * Avanza mulberry32 un paso.
 * @param {number} state Estado uint32.
 * @returns {{ value: number, state: number }} Valor uint32 y estado siguiente.
 */
export function nextRandom(state) {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = Math.imul(next ^ (next >>> 15), next | 1);
  t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
  return { value: (t ^ (t >>> 14)) >>> 0, state: next };
}
