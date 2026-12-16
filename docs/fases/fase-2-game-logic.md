# Fase 2: game-logic determinista

**Estado:** cerrada por Mario el 16 de diciembre de 2026. Falta comprobar en CI que Safari da el mismo resultado.

El objetivo es un motor de juego que pase toda la suite de la fase 1 sin modificarla y que dé resultados idénticos en Node y en el navegador.

**Lee:** `docs/spec/03-game-logic.md` completo; de `01-requisitos.md`, RF-03 y RNF-03.

**Entregables**

- `packages/game-logic` con `createGame`, `step`, `filterLegal` y `replay`, el PRNG mulberry32, el 7-bag, las tablas de SRS, la tabla de gravedad en punto fijo y la puntuación, todo con JSDoc.
- Un harness mínimo de depuración (página HTML sin estilos o script de Node) que reproduce un log y muestra el tablero tick a tick, y que permite grabar partidas jugadas a mano.
- **Fixtures de partidas** en `fixtures/games/`: al menos 5 partidas completas generadas por un bot, cada una con semilla, log y resultado final (score, líneas, nivel, ticks). Sirven como pruebas de regresión y de determinismo entre Node y el navegador.
- **Fixtures de anti-cheat** en `fixtures/anti-cheat/`, derivados automáticamente de las partidas anteriores, cada uno con el código de rechazo esperado:
  - log con un segundo `hold` insertado antes de fijar la misma pieza → `ILLEGAL_ACTION`;
  - log con un tick fuera de orden o una acción desconocida → `INVALID_LOG`;
  - log y tick final cortados antes del game over → `NOT_GAME_OVER`;
  - tick final mayor que el del game over → `INVALID_LOG`;
  - partida que termina por gravedad, sin inputs al final → aceptada;
  - la partida original con un tiempo de servidor simulado menor que `ticks / 60` → `TOO_FAST`;
  - la partida original sin alterar y con su tiempo real → aceptada.
- Los fixtures de anti-cheat son la entrada de las pruebas de contrato de `submitGame` en la fase 4.

**Pendientes de la fase 1**

Los IDs son los de [fase-1-pruebas.md](fase-1-pruebas.md).

- [x] Pruebas del motor: GL-T, GL-E, GL-P y GL-R.
- [x] Contrato compartido: PR-01 y PR-02.
- [x] Determinismo entre navegadores: E2E-06.
- [x] Decisiones D1 a D8.
- Pasan a la fase 3: WEB-01 a WEB-23 y los e2e.
- Pasan a la fase 4: API-01 a API-28.

**Estado de los fixtures**

- [x] 6 partidas generadas por un bot en `fixtures/games/` (`origin: "bot"`).
- [x] Fixtures de anti-cheat, derivados con `node scripts/derive-anti-cheat.js bot-6.json`.

Las partidas jugadas a mano pasaron a la fase 3.

**Reglas de la fase**

- Las pruebas de la fase 1 no se editan. Si una está mal, el agente lo señala y Mario decide.
- Cero dependencias en runtime.

**Listo cuando:** todas las pruebas de `game-logic` pasan, la cobertura es ≥ 90%, los fixtures dan el mismo resultado en Node y en Chrome, Firefox y Safari (Playwright), y las reglas de ESLint de determinismo pasan sin excepciones.
