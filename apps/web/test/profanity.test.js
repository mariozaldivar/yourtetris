import { describe, expect, test } from "vitest";
import { isOffensive } from "../src/profanity.js";

describe("filtro de firmas", () => {
  test.each([
    "nigger",
    "N1GGA",
    "n_i_g_g_a",
    "n i g g e r",
    "xXniggaXx",
    "Niiiigga",
    "puta",
    "PUTO",
    "Putamadre",
    "p-u-t-a",
    "puuuta",
    "pendejo",
    "p3nd3j0",
    "Mierda",
    "verga",
    "vergas",
    "Culero",
    "cabrón",
    "coño",
    "zorra",
    "maricón",
    "faggot",
    "Hitler",
    "joto",
    "fuck you",
    "shit_lord",
    "nazi",
  ])("RF-07: rechaza «%s»", (nickname) => {
    expect(isOffensive(nickname)).toBe(true);
  });

  test.each([
    "mario",
    "Vergara",
    "Kike",
    "La Pulga",
    "Niger",
    "Nigeria",
    "computadora",
    "Disputa",
    "cálculo",
    "Zora",
    "Nazim",
    "TERESA_M",
    "Íñigo",
    "marce_07",
    "Pito Pérez Jr",
    "Spice",
    "Dickens",
    "Cocktail",
    "Scunthorpe",
    "retardo",
  ])("RF-07: acepta «%s»", (nickname) => {
    expect(isOffensive(nickname)).toBe(false);
  });

  // Pendiente: un sistema más estricto, por ejemplo validado también en el servidor
  // (ver docs/spec/11-decisiones.md, Preguntas abiertas).
  test.todo("RF-07: el servidor también rechaza las firmas ofensivas");
});
