const SVG = "http://www.w3.org/2000/svg";

const PATHS = {
  pause: ["M8 6v12M9 6v12", "M15 6v12M16 6v12"],
  controls: [
    "M4 7h9M19 7h1M4 17h1M11 17h9",
    "M16 4.5a2.5 2.5 0 1 1 0 5a2.5 2.5 0 1 1 0-5z",
    "M8 14.5a2.5 2.5 0 1 1 0 5a2.5 2.5 0 1 1 0-5z",
  ],
  soundOn: [
    "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z",
    "M15.5 9a4 4 0 0 1 0 6",
    "M18 6.5a8 8 0 0 1 0 11",
  ],
  soundOff: ["M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z", "M16 9.5l5 5M21 9.5l-5 5"],
};

/**
 * Icono decorativo: el nombre accesible va en el botón.
 * @param {keyof typeof PATHS} name
 * @returns {SVGElement}
 */
export function icon(name) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  for (const d of PATHS[name]) {
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}
