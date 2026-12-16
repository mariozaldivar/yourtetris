import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import jsdoc from "eslint-plugin-jsdoc";
import globals from "globals";

const ENGINE = "packages/game-logic/src/**/*.js";

// Única parte de Math con resultado exacto e idéntico en todos los motores.
const SAFE_MATH = "/^(abs|floor|imul|max|min|trunc)$/";
const DETERMINISM = "RNF-03: rompe el determinismo de game-logic.";

const noImportsFrom = (regex, message) => [
  "error",
  { patterns: [{ regex, message }] },
];

export default [
  {
    ignores: [
      "**/node_modules/",
      "**/dist/",
      "**/dist-*/",
      "coverage/",
      "**/.terraform/",
    ],
  },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: "latest", sourceType: "module" },
    linterOptions: { reportUnusedDisableDirectives: "error" },
  },
  {
    files: [
      "*.config.js",
      "**/*.test.js",
      "e2e/**/*.js",
      "scripts/**/*.js",
      "apps/api/**/*.js",
      "packages/game-logic/harness/server.js",
    ],
    languageOptions: { globals: globals.node },
  },
  {
    // Las funciones de `page.evaluate` corren en el navegador.
    files: ["e2e/**/*.js"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["apps/web/**/*.js", "packages/game-logic/harness/harness.js"],
    languageOptions: { globals: globals.browser },
  },
  {
    // RNF-10: JSDoc en todas las funciones públicas.
    files: ["{packages,apps}/*/src/**/*.js"],
    plugins: { jsdoc },
    rules: {
      "jsdoc/require-jsdoc": [
        "error",
        {
          publicOnly: true,
          require: {
            ArrowFunctionExpression: true,
            ClassDeclaration: true,
            FunctionDeclaration: true,
            FunctionExpression: true,
            MethodDefinition: true,
          },
        },
      ],
    },
  },
  {
    // RNF-03: sin declarar globals de navegador ni de Node, `no-undef` rechaza
    // cualquier API de esos entornos.
    files: [ENGINE],
    rules: {
      "no-restricted-globals": [
        "error",
        ...["Date", "Intl", "globalThis"].map((name) => ({
          name,
          message: DETERMINISM,
        })),
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: `MemberExpression[object.name='Math']:not([computed=false][property.name=${SAFE_MATH}])`,
          message: DETERMINISM,
        },
        {
          selector: ":not(MemberExpression) > Identifier[name='Math']",
          message: `${DETERMINISM} Usa Math.<función> directamente.`,
        },
        {
          selector:
            ":matches(BinaryExpression, AssignmentExpression)[operator=/^\\*\\*=?$/]",
          message: DETERMINISM,
        },
        {
          selector: "ImportExpression",
          message: "game-logic no usa imports dinámicos.",
        },
      ],
      "no-restricted-imports": noImportsFrom(
        "^(?!\\.\\.?/)|(^|/)apps/",
        "game-logic no tiene dependencias ni importa nada de apps/.",
      ),
    },
  },
  {
    files: ["apps/web/**/*.js"],
    rules: {
      "no-restricted-imports": noImportsFrom(
        "^@yourtetris/api|/api/src/",
        "apps/web no importa nada de apps/api.",
      ),
    },
  },
  {
    files: ["apps/api/**/*.js"],
    rules: {
      "no-restricted-imports": noImportsFrom(
        "^@yourtetris/web|/web/src/",
        "apps/api no importa nada de apps/web.",
      ),
    },
  },
  prettier,
];
