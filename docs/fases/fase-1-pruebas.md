# Lista de pruebas de la fase 1

**Estado:** las secciones 2 a 5 y E2E-06 están escritas y pasan. Las de la web y los e2e se escriben en la fase 3, y las de la API, en la fase 4. Las pruebas de SRS están en `docs/srs-pruebas.md`.

Los resultados salen de la especificación, salvo donde dice **(Dn)**: esos dependen de una decisión de la sección 1.

## 1. Decisiones

La especificación no definía estos puntos. Se adoptó la recomendación en todos: D8 la aceptó Mario, y D1 a D7 quedaron adoptadas al cerrar la fase 2.

| # | Punto | Recomendación |
| --- | --- | --- |
| D1 | **Tabla de gravedad.** Faltan los valores | Los de la tabla de abajo: curva Guideline `(0.8 − (n−1) × 0.007)^(n−1)` segundos por fila, convertida a 1/65536 de fila por tick, redondeada hacia abajo y con tope de 20G. El nivel 19 de la curva ya pasa de 20G (20.23), así que 19 y 20 quedan iguales |
| D2 | **T-spin mini o completo.** Solo se dice "regla de las 3 esquinas" | Completo si están ocupadas las 2 esquinas del lado al que apunta la T y al menos 1 trasera. Mini si solo hay 1 de las delanteras y las 2 traseras. Si la rotación ganó con el test 5, siempre es completo. Paredes y piso cuentan como ocupados |
| D3 | **T-spin mini con 2 líneas.** No está en la tabla de puntuación | 400, como en la Guideline |
| D4 | **Combo.** No se dice desde cuándo cuenta | La primera limpieza seguida no suma; la segunda suma 50 × 1 × nivel, la tercera 50 × 2 × nivel. Fijar una pieza sin limpiar lo reinicia |
| D5 | **Back-to-back.** Faltan los bordes | Aplica a la base, no al combo. Lo rompe un Single, Double o Triple normal. Un T-spin sin línea ni lo rompe ni lo inicia |
| D6 | **Nivel que multiplica** | El nivel antes de limpiar. Los puntos de soft drop y hard drop no se multiplican por el nivel |
| D7 | **Lock delay.** Falta qué pasa al agotar los 15 reinicios y al caer | Agotados los 15, mover o rotar ya no reinicia el contador, que sigue hasta 30. Caer a una fila nueva para la pieza pone el contador en 0 sin gastar reinicio, y los 15 no se recuperan al caer |
| D8 | **Letras del nickname.** "Letras" no dice si incluye acentos y ñ | Sí: cualquier letra o número Unicode. Sin emojis |

Tabla propuesta en D1:

| Nivel | Valor | Nivel | Valor | Nivel | Valor | Nivel | Valor |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1092 | 6 | 4168 | 11 | 25415 | 16 | 256186 |
| 2 | 1377 | 7 | 5758 | 12 | 38708 | 17 | 433424 |
| 3 | 1768 | 8 | 8106 | 13 | 60168 | 18 | 749596 |
| 4 | 2310 | 9 | 11634 | 14 | 95483 | 19 | 1310720 |
| 5 | 3075 | 10 | 17026 | 15 | 154742 | 20 | 1310720 |

**Lo que decido yo**, por no afectar protocolo, datos, seguridad ni costo:

- DAS de 10 ticks (167 ms) y ARR de 2 ticks (33 ms) por defecto, configurables.
- 1 MB = 1,000,000 bytes.
- `game-logic` exporta `createScenario({ cells, piece, level, lines, hold, backToBack, combo })`, que construye un estado a medida. Sin esto, los escenarios pequeños no se podrían montar. La API nunca lo usa.
- `game-logic` exporta `scoreLock({ lines, tspin, level, backToBack, combo })`, con `tspin` igual a `"none"`, `"mini"` o `"full"`. `lineClearScore` se conserva, con sus 3 pruebas.

## 2. game-logic: tablas (RF-03)

| ID | Prueba | Esperado |
| --- | --- | --- |
| GL-T01 | Puntos base a nivel 1, una prueba por jugada | Single 100, Double 300, Triple 500, Tetris 800; mini 100 y mini Single 200; T-spin 400, Single 800, Double 1200, Triple 1600; mini Double 400 (D3); sin líneas ni T-spin, 0 |
| GL-T02 | Multiplicador de nivel | Single a nivel 3: 300. Tetris a nivel 20: 16000 |
| GL-T03 | Back-to-back | Tetris 1200; T-spin Single 1200; T-spin Double 1800; mini Single 300 |
| GL-T04 | Combo (D4) | Single a nivel 1 con contador 0: 100; con 1: 150; con 2: 200. A nivel 2 con contador 1: 300 |
| GL-T05 | Back-to-back más combo (D5) | Tetris a nivel 1 con contador 2: 1200 + 100 = 1300 |
| GL-T06 | Tabla de gravedad, los 20 niveles (D1) | Igual a la tabla |
| GL-T07 | Constantes | Lock delay 30, 15 reinicios, soft drop × 20, cola de 5, tablero de 10 × 40 |

## 3. game-logic: escenarios pequeños (RF-03)

Coordenadas de `docs/srs-pruebas.md`: `x` de izquierda a derecha, `y` de abajo hacia arriba.

**Movimiento y caída**

| ID | Dado y acción | Esperado |
| --- | --- | --- |
| GL-E01 | T en (3, 19), tablero vacío, `left` × 4 | x = 0; la cuarta no tiene efecto |
| GL-E02 | T en (3, 19), tablero vacío, `right` × 5 | x = 7; la quinta no tiene efecto |
| GL-E03 | T en (3, 19) con la celda (2, 20) ocupada, `left` | No se mueve |
| GL-E04 | T en (3, 19), tablero vacío, `hardDrop` | Se fija en (3,0) (4,0) (5,0) (4,1); 40 puntos |
| GL-E05 | I en (3, 18), nivel 1, sin acciones | Tras 60 ticks no ha bajado; en el tick 61 baja 1 fila (61 × 1092 > 65536) (D1) |
| GL-E06 | Igual que GL-E05 con `softDropOn` | Baja 1 fila en 4 ticks (4 × 21840 > 65536) y suma 1 punto (D1) |
| GL-E07 | Igual, con `softDropOff` antes de bajar | Vuelve a la gravedad normal, sin puntos |
| GL-E08 | T a nivel 20, tablero vacío, 1 tick | Llega al piso en ese tick |
| GL-E32 | T en (3, 19) con la celda (4, 6) ocupada | La ghost piece queda en (3, 6) |

**Hold**

| ID | Dado y acción | Esperado |
| --- | --- | --- |
| GL-E09 | `hold` con el hold vacío | La pieza se guarda y entra la primera de la cola en su aparición |
| GL-E10 | `hold` dos veces con la misma pieza | `filterLegal` descarta la segunda |
| GL-E11 | `hold`, `hardDrop`, `hold` | El segundo `hold` es legal e intercambia las piezas |
| GL-E12 | `hold` con la pieza rotada | La guardada vuelve a entrar en estado `0` |

**Lock delay**

| ID | Dado y acción | Esperado |
| --- | --- | --- |
| GL-E13 | T apoyada en el piso, sin acciones | Sigue activa tras 29 ticks y se fija en el 30 |
| GL-E14 | Igual, con `left` en el tick 20 | El contador se reinicia |
| GL-E15 | Igual, con un `left` sin efecto contra la pared | El contador no se reinicia |
| GL-E16 | 16 movimientos seguidos en el piso | El 16 mueve la pieza, pero no reinicia el contador (D7) |
| GL-E17 | `hardDrop` | Se fija al instante, y la pieza siguiente aparece en el mismo tick |
| GL-E31 | T apoyada en el piso, `cw` en cada tick durante 600 ticks | La pieza se fija: girar no alarga la partida sin fin |

**Líneas y nivel.** I en estado `R` y posición (7, 0), que ocupa la columna 9; las filas indicadas están llenas salvo esa columna. Acción: `hardDrop`, que no baja ninguna celda.

| ID | Dado | Esperado |
| --- | --- | --- |
| GL-E18 | Filas 0 a n−1, con n de 1 a 4, nivel 1 | 100, 300, 500 y 800 puntos; n líneas; quedan 4−n celdas en la columna 9, desde y = 0 |
| GL-E19 | Fila 0, nivel 1, 9 líneas previas | 100 puntos, 10 líneas y nivel 2 (D6) |
| GL-E20 | Fila 0, nivel 20, 199 líneas previas | 2000 puntos y sigue en nivel 20 |
| GL-E21 | Filas 0 y 2 | Limpia las 2. De la I quedan (9,0) y (9,1) |

**T-spin.** T en posición (3, 0). Las filas 0 y 1 están llenas salvo los huecos indicados. Acción: `cw` y luego `hardDrop`, que no baja ninguna celda.

| ID | Dado | Esperado a nivel 1 |
| --- | --- | --- |
| GL-E22 | Estado `R`; huecos: (4,0) y (3,1) (4,1) (5,1); ocupada (3,2) | T-spin Double: 1200, 2 líneas |
| GL-E23 | Como GL-E22, con un hueco extra en (0,1) | T-spin Single: 800 |
| GL-E24 | Como GL-E22, con huecos extra en (0,0) y (0,1) | T-spin sin línea: 400 |
| GL-E25 | Como GL-E22, sin la celda (3,2) | Solo 2 esquinas: Double normal, 300 |
| GL-E26 | Como GL-E22, con la T ya en estado `2` y solo `hardDrop` | El último movimiento no fue rotación: 300 |
| GL-E27 | Estado `L`; huecos: (4,0) y (3,1) (4,1) (5,1); ocupada (3,2) | T-spin mini Single: 200 (D2) |

**Fin de partida**

| ID | Dado y acción | Esperado |
| --- | --- | --- |
| GL-E28 | Ocupadas las columnas 3 a 6 de las filas 20 y 21; I en estado `R` y posición (7, 0), `hardDrop` | Block out: `gameOver` |
| GL-E29 | Columnas 3 a 5 ocupadas de y = 0 a 19; T en (3, 19), `hardDrop` | Lock out: se fija completa por encima de la fila 19 |
| GL-E30 | Columna 9 ocupada de y = 0 a 17; I en estado `R` y posición (7, 18), `hardDrop` | Queda en parte visible: no hay game over |

## 4. game-logic: generador, partidas y re-juego (RF-03, RNF-03)

Las salidas esperadas están en `fixtures/` y se verificaron con un segundo motor, escrito aparte en otro lenguaje. No hay entradas aleatorias. GL-P05, P06 y P07 se retiraron: los puntos de control de GL-P03 ya fijan tablero, pieza, score, líneas y nivel, y GL-E10 cubre `filterLegal`.

| ID | Prueba | Esperado |
| --- | --- | --- |
| GL-P01 | mulberry32 con 4 semillas | Los 5 primeros valores de `fixtures/random.json` |
| GL-P02 | 21 piezas repartidas con 4 semillas | La secuencia de `fixtures/random.json` |
| GL-P03 | Cada partida de `fixtures/games/` | Sus 10 puntos de control: tablero, pieza, hold, cola, score, líneas y nivel |
| GL-P04 | Una partida con el estado congelado y pasado por JSON en cada tick | El mismo resultado: `step` no modifica el estado, que es serializable |
| GL-P08 | `replay` de cada partida de `fixtures/games/` | El score, líneas, nivel y ticks grabados |
| GL-R01 | Log con tick decreciente, tick negativo o decimal, acción desconocida o tick ≥ `ticks` | `ok: false`, `INVALID_LOG` |
| GL-R02 | Log con dos `hold` para la misma pieza | `ok: false`, `ILLEGAL_ACTION` |
| GL-R03 | Log vacío y tick final de un game over por gravedad | `ok: true`, `gameOver: true` |
| GL-R04 | Lo mismo con un tick menos | `ok: true`, `gameOver: false` |
| GL-R05 | Lo mismo con un tick más | `ok: false`, `INVALID_LOG` |
| GL-R06 | Acción después del game over, en el mismo tick | `ok: false`, `INVALID_LOG` |
| GL-R07 | 200 movimientos contra la pared | El log sigue siendo válido |
| GL-R08 | Cada fixture de `fixtures/anti-cheat/` | El motivo de rechazo del fixture. `TOO_FAST` lo comprueba la API en la fase 4 |

## 5. Contrato compartido

| ID | Prueba | Cubre |
| --- | --- | --- |
| PR-01 | Acciones, límites, motivos y códigos HTTP de `protocol.js` son los de la especificación | RNF-07 |
| PR-02 | ESLint rechaza `Math.random`, `Math.pow`, `**`, `Date.now`, `performance.now` e imports prohibidos, y acepta código válido | RNF-03, RNF-10 |

## 6. API: contrato (en `skip` hasta la fase 4)

Contra DynamoDB Local. Las marcadas con † usan los fixtures de la fase 2.

| ID | Prueba | Esperado | Cubre |
| --- | --- | --- | --- |
| API-01 | `GET /scoreboards/{sid}` con entradas | 200; orden por score, máximo 100, empates con el mismo `rank`, `Cache-Control` de 15 s | RF-01 |
| API-02 | `GET` de uno inexistente | 404 `SCOREBOARD_NOT_FOUND` | RF-01 |
| API-03 | `POST …/games` anónimo | 201; semilla uint32 y `expiresAt` a 24 h | RF-02 |
| API-04 | `POST …/games` en uno inexistente | 404 `SCOREBOARD_NOT_FOUND` | RF-02 |
| API-05 | `POST …/games` con token válido, y con uno inválido | Vinculada al usuario; 401 | RF-15 |
| API-06 † | Entrega válida | 200 con score, líneas, nivel y posición calculados por el servidor | RF-07, RF-08, CA-06 |
| API-07 † | Entrega que termina por gravedad | 200 | RF-07, CA-10 |
| API-08 | Nickname vacío, de 17 caracteres, con espacios en los extremos o con símbolos | 400 `INVALID_REQUEST` | RF-07, RNF-07 |
| API-09 | Nickname con acentos o ñ (D8) | Pasa la validación | RF-07 |
| API-10 | `ticks` en 0, decimal o 5,184,001; campo extra `score` | 400 `INVALID_REQUEST` | RNF-07, CA-07 |
| API-11 | Cuerpo de más de 1 MB; log de 100,001 entradas | 413 `TOO_LARGE` | RNF-07 |
| API-12 | Partida inexistente; scoreboard borrado | 404 `NOT_FOUND`; 404 `SCOREBOARD_NOT_FOUND` | CA-03 |
| API-13 † | Partida caducada cuyo registro aún existe | 410 `EXPIRED` | CA-13 |
| API-14 † | Los fixtures de `fixtures/anti-cheat/` | 422 con el motivo de cada fixture | CA-08, CA-09, CA-11, CA-12 |
| API-15 † | Segunda entrega con otro log y otro nickname | 200 con el resultado guardado; nada cambia | RNF-08 |
| API-16 † | Dos entregas simultáneas | Una sola entrada; ambas 200 con el mismo resultado | RNF-08, CA-14 |
| API-17 † | La misma partida no aparece en otro scoreboard | Solo está en el suyo | CA-02 |
| API-18 | Rutas `/me` sin token | 401 | RF-11 |
| API-19 | Crear con nombre de 1, 50, 0 y 51 caracteres | 201, 201, 400 y 400 | RF-12 |
| API-20 | Crear el número 21; borrar uno y reintentar | 409 `LIMIT_REACHED`; 201 | RF-17 |
| API-21 | Listar mis scoreboards | Más reciente primero, con partidas y mejor score; solo los míos | RF-13 |
| API-22 | Renombrar | 200, y el nombre nuevo se ve en el `GET` público | RF-14 |
| API-23 | Quitar una entrada; quitar una de otro scoreboard | 204; 404 | RF-14 |
| API-24 | Borrar un scoreboard con 30 entradas | 204; no queda ninguna; el segundo `DELETE` da 404 | RF-14, CA-03 |
| API-25 | Cada ruta `/me/scoreboards/{sid}` con el de otro usuario | 404 | CA-04 |
| API-26 | Historial con 51 partidas | 50 y `nextCursor`, luego 1; mejores scores en total y por scoreboard | RF-16, CA-05 |
| API-27 | Excepción no controlada | 500 `{ "status": "error" }`, sin stack trace, y log JSON con `requestId` | RNF-09 |
| API-28 | Métricas de partidas aceptadas y rechazadas | Se emiten, con el motivo | RNF-09 |

## 7. Web: unidades

| ID | Prueba | Esperado | Cubre |
| --- | --- | --- | --- |
| WEB-01 | Teclas por defecto de RF-04 | Cada una produce su acción | RF-04 |
| WEB-02 | Tecla sostenida con DAS 10 y ARR 2 | Acciones en los ticks 0, 10, 12 y 14 | RF-04 |
| WEB-03 | Soltar antes del DAS | Una sola acción | RF-04 |
| WEB-04 | Derecha mientras izquierda sigue sostenida | Gana la última; al soltarla, izquierda se reanuda con DAS nuevo | RF-04 |
| WEB-05 | ↓ sostenida, con repetición del sistema | Un `softDropOn` y, al soltar, un `softDropOff` | RF-04 |
| WEB-06 | Cambiar teclas, DAS y ARR | Se guardan en `localStorage` y se recuperan | RF-04 |
| WEB-07 | Toque de 9 px y 249 ms; de 9 px y 250 ms | `cw`; nada | RF-04b |
| WEB-08 | Arrastre horizontal de 3.5 celdas | 3 acciones; volver atrás da las contrarias | RF-04b |
| WEB-09 | Arrastre horizontal que se desvía en vertical | El eje no cambia | RF-04b |
| WEB-10 | Abajo a velocidad constante de 1 px/ms; de 0.99 px/ms | `hardDrop`; `softDropOn` y, al soltar, `softDropOff` | RF-04b |
| WEB-11 | Arriba 40 px; 39 px | Un solo `hold`; nada | RF-04b |
| WEB-12 | Segundo dedo durante un gesto, y toque cancelado por el sistema | No hay acciones extra y el soft drop se apaga | RF-04b |
| WEB-13 | Pausa y pérdida de foco | La simulación no avanza, también con el soft drop activo | RF-05 |
| WEB-14 | Bucle a 60, 120 y 30 Hz durante 1 s | 60 ticks en los tres casos | RNF-06 |
| WEB-15 | `ApiClient`: éxito y cada error del contrato | Forma documentada en `protocol.js` | RF-02 |
| WEB-16 | La semilla tarda en llegar | La partida espera y empieza al recibirla | RF-02 |
| WEB-17 | Entrega firmada | Se guarda en `localStorage` antes de enviarse | RF-09 |
| WEB-18 | Respuesta 200, 404, 410 o 422; error de red, 5xx o 429 | Se borra; se conserva y se reintenta | RF-09, RNF-04 |
| WEB-19 | Reintentos con reloj simulado | Esperas de 1, 2, 4… hasta 60 s con jitter; se abandona a las 24 h | RF-09 |
| WEB-20 | Abrir la app con una entrega pendiente | Se reintenta | RF-09 |
| WEB-21 | Partida abandonada o sin firmar | Nunca se envía | RF-07, CA-11 |
| WEB-22 | Último nickname y partidas enviadas | Se recuerdan, por scoreboard en el caso de las partidas | RF-07, RF-10 |
| WEB-23 | Doble `hold` del jugador | El segundo no llega al log | RF-04 |

## 8. E2E (como `test.fixme`)

En escritorio, Android e iOS emulados, salvo que se indique.

| ID | Escenario | Cubre |
| --- | --- | --- |
| E2E-01 | El creador inicia sesión, crea un scoreboard y copia su enlace | CA-01, RF-11, RF-12 |
| E2E-02 | Un jugador sin cuenta abre el enlace, juega, firma y aparece en ese ranking | CA-02, RF-01, RF-07, RF-08 |
| E2E-03 | El creador renombra, quita una entrada y borra; el enlace muestra que no existe | CA-03, RF-14 |
| E2E-04 | Otro usuario no puede ver ni tocar ese scoreboard | CA-04 |
| E2E-05 | El creador juega con sesión y ve su historial y sus mejores scores | CA-05, RF-13, RF-15, RF-16 |
| E2E-06 | Los fixtures dan el mismo resultado en Chrome, Firefox y Safari que en Node | CA-06, RNF-03, RNF-11 |
| E2E-07 | Se altera el score en la página: se guarda el del servidor | CA-07, RNF-07 |
| E2E-08 | La partida termina por gravedad, se firma y se acepta | CA-10 |
| E2E-09 | Se corta la red a mitad de partida: sigue, y se entrega al volver | CA-15, RNF-04 |
| E2E-10 | HUD completo; la pausa y la pérdida de foco ocultan el tablero | RF-05, RF-06 |
| E2E-11 | Solo móvil: partida completa con gestos, sin zoom ni scroll, y teclado virtual solo en el nickname | CA-20, RF-18, RNF-13 |
| E2E-12 | Con 4G simulado, tablero listo en menos de 2 s y JavaScript inicial de menos de 150 KB comprimido | CA-20, RNF-12 |

## 9. Lo que no se puede automatizar en la suite

Se verifica a mano o con un script, y se registra en la fase indicada.

| Cubre | Verificación | Fase |
| --- | --- | --- |
| CA-16, RNF-02 | Prueba de carga de 1,000 peticiones por segundo | 5 |
| CA-17, RNF-01 | Factura del primer mes completo; revisión de que `infra/` no tenga recursos por hora | 5 |
| CA-18 | Ruleset de `main` con `test` e `infra` obligatorios | 1 |
| CA-19 | Búsqueda de secretos en el repositorio y en las variables de GitHub | 1 y 5 |
| CA-20 | Ronda en un iPhone y un Android reales | 5 |
| CA-01 | Login real con Google | 4 |
| RNF-05 | Latencia p95 en producción y tiempo de `replay` de una partida de 30 minutos | 4 |
