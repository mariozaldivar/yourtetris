// Filtro sencillo de insultos para las firmas. Solo corre en el cliente: es una
// barrera para el uso normal, no una garantía. Si alguien lo salta, el creador
// quita la entrada (docs/spec/07-anti-cheat.md).

// Números que se usan en lugar de letras: «n1gg3r», «p3nd3j0».
const LEET = {
  0: "o",
  1: "i",
  3: "e",
  4: "a",
  5: "s",
  6: "g",
  7: "t",
  8: "b",
  9: "g",
};

// Cada letra admite repetirse: «puuuta», «niiigga».
const loose = (word) => [...word].map((letter) => `${letter}+`).join("");
const anyOf = (words) => words.map(loose).join("|");

// En cualquier parte del nickname, aunque se separe con espacios, guiones o
// guiones bajos: estos nunca aparecen dentro de una palabra inocente.
const ANYWHERE = new RegExp(
  anyOf([
    "nigger",
    "nigga",
    "niggu",
    "nigge",
    "negrata",
    "faggot",
    "maricon",
    "sudaca",
    "hitler",
    "heilhitler",
    "siegheil",
  ]),
);

// Al inicio de una palabra: «pendejo», «putamadre», «chingadera».
const START = new RegExp(
  `^(${anyOf([
    "puta",
    "puto",
    "pendej",
    "mierd",
    "chingad",
    "chingas",
    "chingue",
    "culer",
    "cabron",
    "malparid",
    "gilipolla",
    "fuck",
    "shit",
    "bitch",
    "cunt",
    "whore",
  ])})`,
);

// La palabra completa, también en plural: dentro de otras son inocentes («Vergara», «cálculo», «Zora»).
const WHOLE = new RegExp(
  `^(${anyOf([
    "verga",
    "culo",
    "cono",
    "zorra",
    "marica",
    "joto",
    "polla",
    "dick",
    "cock",
    "pussy",
    "fag",
    "kkk",
    "retard",
    "chink",
    "spic",
    "nazi",
  ])})s*$`,
);

/**
 * Lleva el texto a minúsculas sin acentos y cambia los números por letras.
 * @param {string} text
 */
const normalize = (text) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[0-9]/g, (digit) => LEET[digit] ?? digit);

/**
 * Indica si un nickname contiene una mala palabra o un insulto. La lista es corta a
 * propósito: prefiere dejar pasar un insulto raro a rechazar un nombre legítimo.
 * @param {string} nickname
 * @returns {boolean}
 */
export function isOffensive(nickname) {
  const text = normalize(nickname);
  const words = text.split(/[\s_-]+/).filter(Boolean);
  // «p u t a» o «p-u-t-a» también cuentan como una sola palabra.
  const joined = words.join("");
  return (
    ANYWHERE.test(joined) ||
    [...words, joined].some((word) => START.test(word) || WHOLE.test(word))
  );
}
