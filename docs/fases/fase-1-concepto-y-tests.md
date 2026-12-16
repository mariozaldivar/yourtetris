# Fase 1: concepto y tests

**Estado:** cerrada por Mario el 16 de diciembre de 2026. Lo que quedó pendiente está en la sección Pendientes de la fase 1 de [fase-2-game-logic.md](fase-2-game-logic.md).

**Lee:** Todo `docs/spec/`, en especial `00-resumen.md`, `01-requisitos.md`, `10-pruebas-y-aceptacion.md` y `11-decisiones.md`; de `03-game-logic.md` y `05-api.md`, los contratos.

El objetivo es fijar el concepto y convertir cada requisito en una prueba antes de escribir código de producto. Todo lo que se implemente después se mide contra esta suite.

**Primero se discuten las pruebas:** el agente propone a Mario la lista de pruebas de cada suite, con su ID, escenario y resultado esperado. Solo se escriben las que Mario aprueba.

**Entregables**

- Monorepo con pnpm: `packages/game-logic`, `apps/web` y `apps/api` vacíos, ESLint, Prettier, Vitest, Playwright y CI con lint y pruebas. Vitest y pnpm sustituyen a `node --test` y npm, incluida la prueba de puntuación que ya existe.
- Revisar el `CLAUDE.md` incluido en la raíz y completarlo si la fase descubre reglas nuevas.
- Verificar que `docs/spec/` (ya incluido) está completo y que los IDs de RF, RNF y criterios coinciden con las pruebas.
- `packages/game-logic/src/protocol.js` con las constantes del contrato: acciones, límites, códigos de rechazo y la forma de requests y responses en JSDoc.
- Reglas de ESLint que hacen cumplir las reglas mecánicas: sin `Math.random`, `Math.pow`, `Date.now` ni `performance.now` en `game-logic`, y sin imports entre `apps/web` y `apps/api` ni de `game-logic` hacia `apps/`.

**Pruebas que se escriben en esta fase**

En esta fase solo se escriben pruebas cuyo resultado esperado no hay que inventar: datos copiados de las tablas de la especificación, escenarios tan pequeños que se verifican a simple vista y propiedades que no necesitan un resultado concreto. No se escriben partidas largas con resultados calculados a mano: esas se graban en la fase 2.

| Suite | Contenido | Por qué es difícil de alucinar | Estado al cerrar la fase |
| --- | --- | --- | --- |
| game-logic: tablas | Kicks de SRS (JLSTZ e I, cada orientación y sentido), tabla de puntuación, tabla de gravedad por nivel y constantes de lock delay | Compara contra las tablas de la especificación, no calcula nada. Las pruebas de SRS están definidas en `docs/srs-pruebas.md`. La gravedad espera a que sus valores estén en `03-game-logic.md`; el agente no los inventa | En rojo |
| game-logic: escenarios pequeños | Tableros de pocas celdas y 1 a 3 acciones: mover contra la pared, rotar con kick, hold dos veces seguidas (`ILLEGAL_ACTION`), limpiar 1 a 4 líneas en un nivel dado, un T-spin con 3 esquinas ocupadas, block out al aparecer | El resultado se ve a simple vista y Mario lo revisa | En rojo |
| game-logic: generador, partidas y re-juego | Semillas, partidas y logs fijos con su salida grabada; logs inválidos dan `ok: false` | Compara con fixtures verificados por un segundo motor | Se escribió en la fase 2 |
| API: contrato | Una prueba por ruta, código de respuesta y regla de propiedad. Las que necesitan partidas reales usarán los fixtures de la fase 2 | Describe el contrato, no resultados de juego | Escritas y en `skip` hasta la fase 4 |
| Web: unidades | DAS y ARR con tiempos sintéticos; reconocedor de gestos con trazas de toque sintéticas para cada umbral de RF-04b; `ApiClient`; reintentos con `localStorage` | Entradas y umbrales definidos en la especificación | En rojo |
| E2E | Un escenario por criterio de aceptación, descrito en texto y sin selectores, en escritorio y con emulación móvil | No asume nada de la interfaz que aún no existe | Como `test.fixme`, con el ID del criterio |

Cada prueba lleva en su nombre el ID que cubre (por ejemplo, `RF-07`), para poder rastrear qué requisito valida.

**Listo cuando:** cada RF, RNF y criterio de aceptación tiene al menos una prueba asociada; CI corre lint y pruebas (con las rojas marcadas como esperadas), las tablas de kicks y de gravedad están en la especificación, y Mario revisó y aprobó la suite.
