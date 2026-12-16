# SRS: especificación de pruebas

Este documento define, en lenguaje natural y con datos exactos, todas las pruebas del sistema de rotación (SRS) de `packages/game-logic`. Se entrega al agente para convertir cada caso en una prueba de Vitest **sin calcular nada**: los datos y los resultados esperados ya están aquí y en `srs-cases.json`, que contiene exactamente lo mismo en formato máquina.

Las tablas de kicks vienen del artículo SRS de Hard Drop (https://harddrop.com/wiki/SRS). Los escenarios se generaron con una implementación de referencia de esas mismas tablas y se verificaron uno por uno.

## Reglas para el agente

- Cada caso de este documento es exactamente una prueba (o un `test.each` cuando el caso lo indica). El nombre de la prueba empieza con el ID del caso, por ejemplo `SRS-S07: T contra la pared derecha`.
- Los datos se leen de `fixtures/srs/srs-cases.json` y `fixtures/srs/rotation-cases.json`. No se copian a mano en el código de las pruebas.
- Si un resultado de este documento parece incorrecto, la prueba no se cambia: se reporta a Mario.
- Las pruebas no calculan resultados: dan una entrada fija al motor y comparan su salida con la del fixture.

## 1. Convenciones

- **Tablero:** 10 columnas × 40 filas. `x` va de 0 a 9, de izquierda a derecha. `y` va de 0 a 39, de abajo hacia arriba: la fila 0 es el fondo.
- **Posición de una pieza:** la esquina inferior izquierda de su caja (3×3 para J, L, S, T y Z; 4×4 para I; 2×2 para O). Puede ser negativa o quedar fuera del tablero, siempre que las 4 celdas de la pieza queden dentro.
- **Celdas de una pieza** = posición + cada celda de su forma en el estado actual.
- **Estados:** `0` (al aparecer), `R`, `2` y `L`. Horario (`cw`): `0 → R → 2 → L → 0`. Antihorario (`ccw`): al revés. No existe rotación de 180°.
- **Offsets de kick:** `(dx, dy)` con `y` positiva hacia arriba; se suman tal cual a la posición.
- **Diagramas:** cada fila muestra `y=<n>` y las columnas 0 a 9 de izquierda a derecha. `X` es una celda ocupada del tablero, `P` es la pieza (no forma parte del tablero) y `.` está vacía. Las filas que no aparecen están vacías.

## 2. API que asumen estas pruebas

`packages/game-logic` exporta, además de `createGame`, `step` y `replay`:

| Export | Forma |
| --- | --- |
| `PIECE_SHAPES` | `{ [tipo]: { "0" | "R" | "2" | "L": [[x, y], …] } }`, celdas relativas a la caja |
| `KICKS` | `{ JLSTZ: { "0->R": [[dx, dy] × 5], … }, I: { … } }` |
| `SPAWN_POSITIONS` | `{ [tipo]: [x, y] }` |
| `boardFromCells(cells)` | Crea un tablero vacío y marca como ocupadas las celdas `[[x, y], …]` |
| `pieceCells(piece)` | Devuelve las 4 celdas absolutas de `{ type, state, x, y }` |
| `tryRotate(board, piece, dir)` | `dir` es `"cw"` o `"ccw"`. Devuelve `{ piece: { type, state, x, y }, kickTest }` si la rotación ocurre, o `null` si se cancela. `kickTest` va de 1 a 5, y es `null` para la O |

La representación interna del tablero es libre; las pruebas solo usan estas funciones.

## 3. Datos

### Formas por estado (filas de la caja de arriba hacia abajo)

| Pieza | 0 | R | 2 | L |
| --- | --- | --- | --- | --- |
| T | `.X. / XXX / ...` | `.X. / .XX / .X.` | `... / XXX / .X.` | `.X. / XX. / .X.` |
| J | `X.. / XXX / ...` | `.XX / .X. / .X.` | `... / XXX / ..X` | `.X. / .X. / XX.` |
| L | `..X / XXX / ...` | `.X. / .X. / .XX` | `... / XXX / X..` | `XX. / .X. / .X.` |
| S | `.XX / XX. / ...` | `.X. / .XX / ..X` | `... / .XX / XX.` | `X.. / XX. / .X.` |
| Z | `XX. / .XX / ...` | `..X / .XX / .X.` | `... / XX. / .XX` | `.X. / XX. / X..` |
| I | `.... / XXXX / .... / ....` | `..X. / ..X. / ..X. / ..X.` | `.... / .... / XXXX / ....` | `.X.. / .X.. / .X.. / .X..` |
| O | `XX / XX` | `XX / XX` | `XX / XX` | `XX / XX` |

### Posiciones de aparición (estado 0)

| Pieza | Posición | Celdas resultantes |
| --- | --- | --- |
| I | (3, 18) | (3,20) (4,20) (5,20) (6,20) |
| O | (4, 20) | (4,20) (4,21) (5,20) (5,21) |
| T | (3, 19) | (3,20) (4,20) (4,21) (5,20) |
| J | (3, 19) | (3,20) (3,21) (4,20) (5,20) |
| L | (3, 19) | (3,20) (4,20) (5,20) (5,21) |
| S | (3, 19) | (3,20) (4,20) (4,21) (5,21) |
| Z | (3, 19) | (3,21) (4,20) (4,21) (5,20) |

### Kicks de J, L, S, T y Z

| Transición | Test 1 | Test 2 | Test 3 | Test 4 | Test 5 |
| --- | --- | --- | --- | --- | --- |
| 0 → R | (0, 0) | (−1, 0) | (−1, +1) | (0, −2) | (−1, −2) |
| R → 0 | (0, 0) | (+1, 0) | (+1, −1) | (0, +2) | (+1, +2) |
| R → 2 | (0, 0) | (+1, 0) | (+1, −1) | (0, +2) | (+1, +2) |
| 2 → R | (0, 0) | (−1, 0) | (−1, +1) | (0, −2) | (−1, −2) |
| 2 → L | (0, 0) | (+1, 0) | (+1, +1) | (0, −2) | (+1, −2) |
| L → 2 | (0, 0) | (−1, 0) | (−1, −1) | (0, +2) | (−1, +2) |
| L → 0 | (0, 0) | (−1, 0) | (−1, −1) | (0, +2) | (−1, +2) |
| 0 → L | (0, 0) | (+1, 0) | (+1, +1) | (0, −2) | (+1, −2) |

### Kicks de I

| Transición | Test 1 | Test 2 | Test 3 | Test 4 | Test 5 |
| --- | --- | --- | --- | --- | --- |
| 0 → R | (0, 0) | (−2, 0) | (+1, 0) | (−2, −1) | (+1, +2) |
| R → 0 | (0, 0) | (+2, 0) | (−1, 0) | (+2, +1) | (−1, −2) |
| R → 2 | (0, 0) | (−1, 0) | (+2, 0) | (−1, +2) | (+2, −1) |
| 2 → R | (0, 0) | (+1, 0) | (−2, 0) | (+1, −2) | (−2, +1) |
| 2 → L | (0, 0) | (+2, 0) | (−1, 0) | (+2, +1) | (−1, −2) |
| L → 2 | (0, 0) | (−2, 0) | (+1, 0) | (−2, −1) | (+1, +2) |
| L → 0 | (0, 0) | (+1, 0) | (−2, 0) | (+1, −2) | (−2, +1) |
| 0 → L | (0, 0) | (−1, 0) | (+2, 0) | (−1, +2) | (+2, −1) |

## 4. Pruebas de datos

| ID | Prueba |
| --- | --- |
| SRS-D01 | `test.each` sobre las 7 piezas y sus 4 estados: `PIECE_SHAPES[tipo][estado]`, como conjunto de celdas, es igual a `shapes[tipo][estado]` del JSON |
| SRS-D02 | `KICKS.JLSTZ` es igual a `kicks.JLSTZ` del JSON, transición por transición y en el mismo orden |
| SRS-D03 | `KICKS.I` es igual a `kicks.I` del JSON, transición por transición y en el mismo orden |
| SRS-D04 | `KICKS` solo contiene las 8 transiciones de un cuarto de giro; no hay ninguna entrada de 180° (`0->2`, `R->L`, etc.) |
| SRS-D05 | `test.each` sobre las 7 piezas: `SPAWN_POSITIONS[tipo]` es igual a `spawn[tipo]` del JSON, y `pieceCells` en esa posición da las celdas de `spawnCells[tipo]` |

## 5. Pruebas de entrada y salida

Cada caso de `fixtures/srs/rotation-cases.json` tiene una entrada (tablero, pieza, estado, posición y sentido) y la salida exacta que debe dar `tryRotate`: estado, posición, test ganador y celdas, o `null` si la rotación se cancela. En todos se comprueba también que la pieza de entrada no se modifique.

| ID | Casos | Clave del JSON |
| --- | --- | --- |
| SRS-P04 | 4 giros horarios desde la aparición en un tablero vacío, con la salida de cada giro; una secuencia por pieza (7) | `fourTurns` |
| SRS-P05 | Un giro horario y uno antihorario desde la aparición; una secuencia por pieza (7) | `roundTrip` |
| SRS-P06 | Rotaciones de T, J, L, S, Z e I: un caso por pieza, estado, sentido y test ganador del 1 al 5 (236), más uno por pieza en el que el techo del tablero decide el resultado (6) | `rotations` |
| SRS-P07 | Rotaciones canceladas: un caso por pieza, estado y sentido (48) | `blocked` |
| SRS-P08 | La O rodeada de celdas ocupadas, en cada estado y sentido: cambia de estado sin moverse, con `kickTest: null` (8) | `oRotations` |

- A SRS-P06 le faltan 4 de las 240 combinaciones porque son imposibles: con la T, el test 4 no puede ganar en `0 → R` ni `0 → L`, ni el test 3 en `2 → R` ni `2 → L`. Si ese test cabe, ya cabía uno anterior.
- Cada tablero tiene solo las celdas necesarias para que gane ese test.
- Los resultados se calcularon con dos implementaciones independientes que coincidieron en todos los casos: una usa las tablas de la sección 3; la otra gira la forma inicial y deriva los kicks de los offsets por estado.
- SRS-P01, P02 y P03 se retiraron: describían propiedades de las tablas, que SRS-D01, D02 y D03 ya comparan valor por valor.

## 6. Escenarios

Cada escenario construye el tablero con `boardFromCells(board)`, llama a `tryRotate(board, { type, state, x, y }, dir)` y comprueba **todo** lo esperado: si rota, el estado final, la posición final, el test ganador y las celdas finales (con `pieceCells`). Los datos completos están en `scenarios` del JSON.

### SRS-S01: T sin obstáculos, horario

- **Dado:** pieza T en estado `0` y posición (3, 19).
- **Cuando:** gira en sentido horario (`cw`).
- **Entonces:** queda en estado `R` y posición (3, 19), gana el test 1, con celdas (4,19) (4,20) (4,21) (5,20).

```
      antes        después
y=21  ....P.....   ....P.....
y=20  ...PPP....   ....PP....
y=19  ..........   ....P.....
```

### SRS-S02: T sin obstáculos, antihorario

- **Dado:** pieza T en estado `0` y posición (3, 19).
- **Cuando:** gira en sentido antihorario (`ccw`).
- **Entonces:** queda en estado `L` y posición (3, 19), gana el test 1, con celdas (3,20) (4,19) (4,20) (4,21).

```
      antes        después
y=21  ....P.....   ....P.....
y=20  ...PPP....   ...PP.....
y=19  ..........   ....P.....
```

### SRS-S03: I sin obstáculos, horario

- **Dado:** pieza I en estado `0` y posición (3, 18).
- **Cuando:** gira en sentido horario (`cw`).
- **Entonces:** queda en estado `R` y posición (3, 18), gana el test 1, con celdas (5,18) (5,19) (5,20) (5,21).

```
      antes        después
y=21  ..........   .....P....
y=20  ...PPPP...   .....P....
y=19  ..........   .....P....
y=18  ..........   .....P....
```

### SRS-S04: I sin obstáculos, antihorario

- **Dado:** pieza I en estado `0` y posición (3, 18).
- **Cuando:** gira en sentido antihorario (`ccw`).
- **Entonces:** queda en estado `L` y posición (3, 18), gana el test 1, con celdas (4,18) (4,19) (4,20) (4,21).

```
      antes        después
y=21  ..........   ....P.....
y=20  ...PPPP...   ....P.....
y=19  ..........   ....P.....
y=18  ..........   ....P.....
```

### SRS-S05: I vertical contra la pared izquierda

- **Dado:** pieza I en estado `L` y posición (-1, 0).
- **Cuando:** gira en sentido horario (`cw`).
- **Entonces:** queda en estado `0` y posición (0, 0), gana el test 2, con celdas (0,2) (1,2) (2,2) (3,2).

```
      antes        después
y= 3  P.........   ..........
y= 2  P.........   PPPP......
y= 1  P.........   ..........
y= 0  P.........   ..........
```

### SRS-S06: I vertical contra la pared derecha

- **Dado:** pieza I en estado `R` y posición (7, 0).
- **Cuando:** gira en sentido antihorario (`ccw`).
- **Entonces:** queda en estado `0` y posición (6, 0), gana el test 3, con celdas (6,2) (7,2) (8,2) (9,2).

```
      antes        después
y= 3  .........P   ..........
y= 2  .........P   ......PPPP
y= 1  .........P   ..........
y= 0  .........P   ..........
```

### SRS-S07: T contra la pared derecha

- **Dado:** pieza T en estado `L` y posición (8, 0).
- **Cuando:** gira en sentido horario (`cw`).
- **Entonces:** queda en estado `0` y posición (7, 0), gana el test 2, con celdas (7,1) (8,1) (8,2) (9,1).

```
      antes        después
y= 2  .........P   ........P.
y= 1  ........PP   .......PPP
y= 0  .........P   ..........
```

### SRS-S08: T contra la pared izquierda

- **Dado:** pieza T en estado `R` y posición (-1, 0).
- **Cuando:** gira en sentido antihorario (`ccw`).
- **Entonces:** queda en estado `0` y posición (0, 0), gana el test 2, con celdas (0,1) (1,1) (1,2) (2,1).

```
      antes        después
y= 2  P.........   .P........
y= 1  PP........   PPP.......
y= 0  P.........   ..........
```

### SRS-S09: T contra el piso, test 3

- **Dado:** pieza T en estado `0` y posición (3, -1).
- **Cuando:** gira en sentido horario (`cw`).
- **Entonces:** queda en estado `R` y posición (2, 0), gana el test 3, con celdas (3,0) (3,1) (3,2) (4,1).

```
      antes        después
y= 2  ..........   ...P......
y= 1  ....P.....   ...PP.....
y= 0  ...PPP....   ...P......
```

### SRS-S10: T sin espacio: rotación cancelada

- **Dado:** pieza T en estado `0` y posición (0, 0), con 36 celdas ocupadas en el tablero.
- **Cuando:** gira en sentido horario (`cw`).
- **Entonces:** `tryRotate` devuelve `null` y la pieza sigue en estado `0` y posición (0, 0).

```
      antes        después
y= 3  XXXXXXXXXX   XXXXXXXXXX
y= 2  XPXXXXXXXX   XPXXXXXXXX
y= 1  PPPXXXXXXX   PPPXXXXXXX
y= 0  XXXXXXXXXX   XXXXXXXXXX
```

### SRS-S11: O horario: cambia de estado sin moverse

- **Dado:** pieza O en estado `0` y posición (4, 0).
- **Cuando:** gira en sentido horario (`cw`).
- **Entonces:** queda en estado `R` y posición (4, 0), sin kick (`kickTest: null`), con celdas (4,0) (4,1) (5,0) (5,1).

```
      antes        después
y= 1  ....PP....   ....PP....
y= 0  ....PP....   ....PP....
```

### SRS-S12: O antihorario: cambia de estado sin moverse

- **Dado:** pieza O en estado `0` y posición (4, 0).
- **Cuando:** gira en sentido antihorario (`ccw`).
- **Entonces:** queda en estado `L` y posición (4, 0), sin kick (`kickTest: null`), con celdas (4,0) (4,1) (5,0) (5,1).

```
      antes        después
y= 1  ....PP....   ....PP....
y= 0  ....PP....   ....PP....
```

### SRS-S13: Z, gana el test 4 (horario)

- **Dado:** pieza Z en estado `2` y posición (0, 3), con 15 celdas ocupadas en el tablero.
- **Cuando:** gira en sentido horario (`cw`).
- **Entonces:** queda en estado `L` y posición (0, 1), gana el test 4, con celdas (0,1) (0,2) (1,2) (1,3).

```
      antes        después
y= 7  ..........   ..........
y= 6  XXX.X.....   XXX.X.....
y= 5  ..X.......   ..X.......
y= 4  PPX.......   ..X.......
y= 3  XPP.X.....   XP..X.....
y= 2  ..........   PP........
y= 1  .X.XX.....   PX.XX.....
y= 0  ..XXXX....   ..XXXX....
```

### SRS-S14: S, gana el test 5 (horario)

- **Dado:** pieza S en estado `L` y posición (1, 2), con 16 celdas ocupadas en el tablero.
- **Cuando:** gira en sentido horario (`cw`).
- **Entonces:** queda en estado `0` y posición (0, 4), gana el test 5, con celdas (0,5) (1,5) (1,6) (2,6).

```
      antes        después
y= 7  ..........   ..........
y= 6  .....X....   .PP..X....
y= 5  ..XX.X....   PPXX.X....
y= 4  XP.X.X....   X..X.X....
y= 3  XPP.X.....   X...X.....
y= 2  XXP..X....   XX...X....
y= 1  .X........   .X........
y= 0  ..XX.X....   ..XX.X....
```

### SRS-S15: J, gana el test 4 (antihorario)

- **Dado:** pieza J en estado `L` y posición (0, 3), con 14 celdas ocupadas en el tablero.
- **Cuando:** gira en sentido antihorario (`ccw`).
- **Entonces:** queda en estado `2` y posición (0, 5), gana el test 4, con celdas (0,6) (1,6) (2,5) (2,6).

```
      antes        después
y= 7  ..........   ..........
y= 6  ..........   PPP.......
y= 5  .P.XX.....   ..PXX.....
y= 4  .P..X.....   ....X.....
y= 3  PPXXXX....   ..XXXX....
y= 2  .X.XX.....   .X.XX.....
y= 1  .XXX......   .XXX......
y= 0  .....X....   .....X....
```

### SRS-S16: L, gana el test 5 (antihorario)

- **Dado:** pieza L en estado `2` y posición (2, 3), con 15 celdas ocupadas en el tablero.
- **Cuando:** gira en sentido antihorario (`ccw`).
- **Entonces:** queda en estado `R` y posición (1, 1), gana el test 5, con celdas (2,1) (2,2) (2,3) (3,1).

```
      antes        después
y= 7  ..........   ..........
y= 6  .XX.X.....   .XX.X.....
y= 5  X..X......   X..X......
y= 4  .XPPP.....   .X........
y= 3  XXPXX.....   XXPXX.....
y= 2  XX...X....   XXP..X....
y= 1  .....X....   ..PP.X....
y= 0  ..X.......   ..X.......
```

### SRS-S17: I, gana el test 3 (horario)

- **Dado:** pieza I en estado `0` y posición (0, 2), con 17 celdas ocupadas en el tablero.
- **Cuando:** gira en sentido horario (`cw`).
- **Entonces:** queda en estado `R` y posición (1, 2), gana el test 3, con celdas (3,2) (3,3) (3,4) (3,5).

```
      antes        después
y= 7  ..........   ..........
y= 6  .X.X......   .X.X......
y= 5  X...X.....   X..PX.....
y= 4  PPPPXX....   ...PXX....
y= 3  XXX.XX....   XXXPXX....
y= 2  .....X....   ...P.X....
y= 1  X...X.....   X...X.....
y= 0  XXX.......   XXX.......
```

### SRS-S18: I, gana el test 4 (horario)

- **Dado:** pieza I en estado `R` y posición (1, 1), con 11 celdas ocupadas en el tablero.
- **Cuando:** gira en sentido horario (`cw`).
- **Entonces:** queda en estado `2` y posición (0, 3), gana el test 4, con celdas (0,4) (1,4) (2,4) (3,4).

```
      antes        después
y= 7  ..........   ..........
y= 6  ...XXX....   ...XXX....
y= 5  ..X.X.....   ..X.X.....
y= 4  ...P......   PPPP......
y= 3  ...P......   ..........
y= 2  ..XP.X....   ..X..X....
y= 1  ...P......   ..........
y= 0  X.XXX.....   X.XXX.....
```

### SRS-S19: I, gana el test 5 (horario)

- **Dado:** pieza I en estado `R` y posición (2, 2), con 11 celdas ocupadas en el tablero.
- **Cuando:** gira en sentido horario (`cw`).
- **Entonces:** queda en estado `2` y posición (4, 1), gana el test 5, con celdas (4,2) (5,2) (6,2) (7,2).

```
      antes        después
y= 7  ..........   ..........
y= 6  ....X.....   ....X.....
y= 5  ..X.P.....   ..X.......
y= 4  .X..P.....   .X........
y= 3  ..X.PX....   ..X..X....
y= 2  ..X.P.....   ..X.PPPP..
y= 1  X.X.......   X.X.......
y= 0  XX...X....   XX...X....
```

### SRS-S20: I, gana el test 4 (antihorario)

- **Dado:** pieza I en estado `0` y posición (2, 3), con 19 celdas ocupadas en el tablero.
- **Cuando:** gira en sentido antihorario (`ccw`).
- **Entonces:** queda en estado `L` y posición (1, 5), gana el test 4, con celdas (2,5) (2,6) (2,7) (2,8).

```
      antes        después
y= 7  ..........   ..P.......
y= 6  ....XX....   ..P.XX....
y= 5  .XPPPP....   .XP.......
y= 4  ....X.....   ....X.....
y= 3  X.XXXX....   X.XXXX....
y= 2  .XX.......   .XX.......
y= 1  ...XXX....   ...XXX....
y= 0  .XXXXX....   .XXXXX....
```

### SRS-S21: I, gana el test 5 (antihorario)

- **Dado:** pieza I en estado `R` y posición (1, 1), con 17 celdas ocupadas en el tablero.
- **Cuando:** gira en sentido antihorario (`ccw`).
- **Entonces:** queda en estado `0` y posición (0, -1), gana el test 5, con celdas (0,1) (1,1) (2,1) (3,1).

```
      antes        después
y= 7  ..........   ..........
y= 6  .X...X....   .X...X....
y= 5  XX..XX....   XX..XX....
y= 4  ...PX.....   ....X.....
y= 3  XX.P.X....   XX...X....
y= 2  XXXPX.....   XXX.X.....
y= 1  ...P......   PPPP......
y= 0  X.X.X.....   X.X.X.....
```
