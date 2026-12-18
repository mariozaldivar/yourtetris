# Motor de juego (game-logic)

El core es una función pura `step(estado, acciones) → estado` que avanza un tick. Sigue las reglas de un Tetris moderno (estilo Guideline) y es determinista por construcción.

## Reglas de determinismo (obligatorias)

- El tiempo es un contador entero de ticks, a 60 ticks por segundo. El core nunca lee relojes (`Date.now`, `performance.now`) ni deltas de frame.
- Toda la aritmética del core es entera. La gravedad usa punto fijo (1/65536 de fila por tick) con una tabla de constantes precalculadas por nivel. Están prohibidos `Math.pow`, `Math.random` y cualquier función trascendente en runtime, porque su resultado puede variar entre motores de JavaScript.
- El PRNG es mulberry32 sobre una semilla `uint32`, implementado con `Math.imul` y operaciones de bits.
- El estado es un objeto serializable sin clases, `Map`, `Set` ni funciones, para poder compararlo y guardarlo en fixtures.
- La entrada del jugador llega al core como acciones discretas. DAS y ARR son responsabilidad del cliente, que convierte las teclas sostenidas en acciones `left` y `right` en ticks concretos.

## Reglas del juego

| Elemento | Regla |
| --- | --- |
| Tablero | 10 columnas × 40 filas: 20 visibles y 20 de buffer oculto |
| Generador | 7-bag: cada bolsa es una permutación de las 7 piezas, barajada con Fisher–Yates usando el PRNG. La bolsa parte del orden I, J, L, O, S, T, Z y se recorre de la última posición a la segunda, intercambiando `i` con `valor % (i + 1)` |
| Aparición | Filas 21–22, centrada; I y O en el centro exacto, las demás cargadas a la izquierda |
| Rotación | SRS con las tablas estándar de wall kicks (JLSTZ e I); sin rotación de 180°. Las formas, posiciones de aparición, tablas de kicks, coordenadas y exports de rotación (`tryRotate`, `pieceCells`, etc.) están definidos en `docs/srs-pruebas.md`, secciones 1 a 3 |
| Hold | Una vez por pieza; se reactiva al fijar la siguiente |
| Cola | 5 piezas siguientes visibles |
| Gravedad | Curva Guideline, nivel 1 a 20, convertida a la tabla de punto fijo; nivel 20 = 20G. Los niveles 21 a 29 usan la del 20. Los valores están en la sección Tabla de gravedad |
| Soft drop | Gravedad × 20 mientras esté activo; 1 punto por celda |
| Hard drop | Fija la pieza al instante; 2 puntos por celda |
| Lock delay | 30 ticks (0.5 s) hasta el nivel 20; después, 2 ticks menos por nivel, hasta 12 (0.2 s) en el 29. Se reinicia al mover o rotar, hasta 15 reinicios por pieza. Agotados, la pieza aún se mueve, pero el contador sigue. Caer a una fila a la que la pieza no había llegado también lo reinicia, sin gastar reinicio. Un movimiento sin efecto no lo reinicia |
| Retrasos | Sin ARE ni retraso por línea limpiada |
| Nivel | Empieza en 1; sube cada 10 líneas; máximo 29 |
| Fin de partida | Block out (la pieza nueva aparece encimada) o lock out (una pieza se fija completamente fuera del área visible) |

## Tabla de gravedad

En 1/65536 de fila por tick. Sale de la curva Guideline, `(0.8 − (n − 1) × 0.007)^(n − 1)` segundos por fila, redondeada hacia abajo y con tope de 20G (1310720).

| Nivel | Valor | Nivel | Valor | Nivel | Valor | Nivel | Valor |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1092 | 6 | 4168 | 11 | 25415 | 16 | 256186 |
| 2 | 1377 | 7 | 5758 | 12 | 38708 | 17 | 433424 |
| 3 | 1768 | 8 | 8106 | 13 | 60168 | 18 | 749596 |
| 4 | 2310 | 9 | 11634 | 14 | 95483 | 19 | 1310720 |
| 5 | 3075 | 10 | 17026 | 15 | 154742 | 20 | 1310720 |

## Puntuación (multiplicada por el nivel)

| Jugada | Puntos |
| --- | --- |
| Single / Double / Triple / Tetris | 100 / 300 / 500 / 800 |
| T-spin mini sin línea / con 1 línea / con 2 líneas | 100 / 200 / 400 |
| T-spin sin línea / Single / Double / Triple | 400 / 800 / 1200 / 1600 |
| Back-to-back (Tetris o T-spin con línea seguidos) | × 1.5, calculado como `x * 3 / 2` entero |
| Combo | 50 × contador de combo |

El nivel que multiplica es el anterior a limpiar las líneas, con un máximo de 20. Los puntos de soft drop y hard drop no se multiplican.

- **T-spin:** se detecta con la regla de las 3 esquinas, y el último movimiento tiene que haber sido una rotación. Paredes y piso cuentan como ocupados. Es completo si están ocupadas las 2 esquinas del lado al que apunta la T y al menos 1 trasera, o si la rotación ganó con el test 5. Si no, es mini.
- **Back-to-back:** multiplica los puntos de la jugada, no el combo. Lo rompe un Single, Double o Triple sin T-spin. Una pieza que no limpia líneas, sea o no T-spin, ni lo rompe ni lo inicia.
- **Combo:** el contador es el número de piezas anteriores seguidas que limpiaron líneas, así que la primera limpieza no suma. Fijar una pieza sin limpiar lo pone en 0.

## Log y orden dentro de un tick

El log es un arreglo de pares `[tick, acción]`, con ticks enteros, no negativos y en orden no decreciente. Acciones válidas: `left`, `right`, `cw`, `ccw`, `hold`, `hardDrop`, `softDropOn`, `softDropOff`.

En cada tick, `step()` aplica las acciones de ese tick en el orden del log, luego la gravedad y al final el lock delay.

## Tick final

Una partida se entrega como `log` más `ticks`, el número total de ticks simulados. Los ticks se numeran desde 0, así que el game over ocurre al procesar el tick `ticks - 1`, y toda entrada del log tiene un tick menor que `ticks`.

El tick final hace falta porque una partida puede terminar mucho después del último input, cuando la gravedad apila las piezas. `replay()` sigue simulando después de la última entrada del log, pero nunca más allá de `ticks`:

| Al re-jugar | Resultado |
| --- | --- |
| El game over ocurre exactamente en el tick `ticks - 1` | Partida terminada |
| Se llega a `ticks` sin game over | `ok: true` con `gameOver: false`; el servidor la rechaza con `NOT_GAME_OVER` |
| El game over ocurre antes del tick `ticks - 1`, o quedan acciones después de él | `ok: false` con `INVALID_LOG` |

## Acciones ilegales

Una acción es ilegal si, dado el estado de la partida en ese momento, un jugador no podría realizarla de forma natural. Hay que distinguirla de una acción sin efecto:

| Caso | Tratamiento |
| --- | --- |
| Segundo `hold` antes de fijar la pieza actual | Ilegal: `ILLEGAL_ACTION` |
| Mover contra la pared o contra otra pieza, o rotar cuando ningún kick cabe | Sin efecto: el estado no cambia y el log sigue siendo válido |
| `softDropOn` con el soft drop ya activo, o `softDropOff` con el soft drop inactivo | Sin efecto |
| Tick fuera de orden, acción desconocida o acción después del game over | `INVALID_LOG` |

Inyectar una pieza que no está en el hold ni es la siguiente de la bolsa, o presentar un tablero inconsistente entre un movimiento y otro, es imposible por construcción: el log solo contiene acciones, y las piezas y el tablero los deriva siempre el servidor a partir de su semilla. Si un cliente manipulado juega con otras piezas u otro tablero, sus acciones se re-juegan sobre la partida real: se rechazan si no son consistentes con ella y, si lo son, solo cuenta el score de la partida real.

`filterLegal` es la única definición de qué es legal, y la usan los dos lados. El cliente descarta con ella las acciones ilegales antes de llamar a `step()` y de escribirlas en el log, de modo que pulsar hold dos veces nunca invalida una partida honesta. `replay()` aplica la misma regla para detectarlas y rechazar el log.

## API pública del paquete

- `createGame(seed) → GameState`
- `step(state, actions) → GameState`
- `filterLegal(state, actions) → actions`: devuelve, en orden, las acciones del tick que son legales, teniendo en cuenta el efecto de las anteriores dentro del mismo tick.
- `replay(seed, log, ticks) → ReplayResult` → `{ ok, score, lines, level, ticks, gameOver, reason? }`. Devuelve `ok: false` con `reason` `INVALID_LOG` o `ILLEGAL_ACTION` según las dos secciones anteriores.
- `ghostPiece(state) → Piece | null`: dónde caería la pieza activa.
- `createScenario({ seed, cells, piece, level, lines, hold, backToBack, combo }) → GameState`: estado a medida, solo para pruebas y depuración.
- `scoreLock`, `lineClearScore`, `detectTSpin`, `nextRandom`, las constantes y las funciones de `docs/srs-pruebas.md`.
