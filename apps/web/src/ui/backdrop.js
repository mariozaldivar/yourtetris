import { PIECE_SHAPES, PIECE_TYPES } from "@yourtetris/game-logic";
import { h } from "./dom.js";

/**
 * Piezas que caen despacio detrás de un menú. Solo decora.
 * @returns {HTMLElement}
 */
export function backdrop() {
  return h(
    "div",
    { class: "backdrop", "aria-hidden": "true" },
    ...PIECE_TYPES.map((type) => {
      const piece = h("div", { class: "falling" });
      for (const [x, y] of PIECE_SHAPES[type]["0"]) {
        const block = h("i");
        block.style.gridArea = `${4 - y} / ${x + 1}`;
        piece.append(block);
      }
      return piece;
    }),
  );
}
