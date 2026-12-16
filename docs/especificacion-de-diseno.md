# YourTetris: especificación de reimplementación

> **Documento histórico.** Es la versión original del 14 de diciembre de 2026 y ya no se actualiza. La especificación vigente está en `docs/spec/` y `docs/fases/`.

Dec 14, 2026 · @Mario Andrés Zaldívar de la Cruz

## Resumen

YourTetris permite crear scoreboards propios de Tetris y compartirlos con amigos mediante un enlace. Quien abre el enlace juega al instante, sin crear cuenta, y al terminar firma su score con un nickname. Solo quien crea un scoreboard necesita cuenta, con inicio de sesión de Google.

El sistema se reimplementa desde cero en AWS, 100% serverless, con un costo mensual objetivo de \~$0 dentro de los niveles Always Free. El agente implementa todo lo que describe este documento.

**Conceptos**

- **Scoreboard:** un ranking con nombre, creado por un usuario con cuenta. Se identifica únicamente por un UUID v4, que va en su enlace: `https://<dominio>/s/<scoreboardId>`. Quien tenga el enlace puede jugar y ver el ranking; no hay otra forma de encontrarlo.
- **Creador:** usuario con cuenta de Google que crea y administra sus scoreboards.
- **Jugador:** cualquier persona con el enlace. Es anónimo y solo da un nickname al final de cada partida.
- **Partida:** se inicia siempre desde un scoreboard y su score solo cuenta en ese scoreboard.

El juego corre completamente en el cliente. El servidor interviene al iniciar la partida, para emitir una semilla, y al entregarla, para re-jugar el log de inputs con el mismo motor y registrar el score que calculó él mismo.

**Dentro del alcance**

- Motor de juego determinista en JavaScript vanilla, compartido entre el cliente y el backend.
- Cliente web: jugar desde un enlace, ver el ranking y panel del creador.
- Autenticación de creadores con Google mediante Amazon Cognito.
- API serverless para scoreboards, partidas y la cuenta del creador.
- Anti-cheat por re-juego del log en el servidor.
- Infraestructura como código en Terraform, pruebas y CI/CD con GitHub Actions.

**Fuera del alcance**

- Leaderboard global o un directorio público de scoreboards.
- Cuentas para jugadores.
- Modos de juego distintos a maratón.
- Cliente de escritorio en Java.
- Multijugador y cualquier comunicación en tiempo real.
- Detección de bots que juegan a ritmo humano.
- Migración de los datos del sistema actual en el homelab.

## Requisitos funcionales

Cada requisito tiene un ID para referenciarlo en pruebas, commits y PRs.

### Jugador (sin cuenta)

| ID | Requisito |
| --- | --- |
| RF-01 | Al abrir `/s/<scoreboardId>`, en escritorio o en móvil, el jugador ve el tablero listo para jugar como primera pantalla, sin menús ni pasos intermedios, igual que en tetris.com/play. El nombre del scoreboard y un acceso a su top 100 se muestran sin estorbar el juego. Si el scoreboard no existe o fue borrado, ve un mensaje claro. |
| RF-02 | El cliente pide la semilla (`POST /api/scoreboards/{sid}/games`) en segundo plano mientras carga la página, para que la partida empiece con un solo toque o tecla. No se pide registro ni ningún dato antes de jugar. Si la semilla aún no llega al iniciar, el cliente espera con un indicador breve. |
| RF-03 | El juego implementa las reglas de la sección Motor de juego: SRS, 7-bag, hold, cola de 5 siguientes, ghost piece, lock delay, gravedad por nivel y scoring. |
| RF-04 | **Escritorio:** teclado configurable con DAS y ARR. Por defecto: ← → mover, ↓ soft drop, espacio hard drop, ↑ o X rotación horaria, Z antihoraria, C o Shift hold, Esc pausa. **Móvil** (gestos sobre el área de juego): deslizar a la izquierda o derecha mueve la pieza una columna por cada ancho de celda que recorre el dedo; un toque rota en sentido horario; deslizar hacia arriba hace hold; deslizar hacia abajo rápido hace hard drop; deslizar hacia abajo de forma corta y lenta activa el soft drop mientras el dedo siga apoyado, y se desactiva al soltar. Un botón en pantalla pausa la partida. Ambos esquemas son capas de input intercambiables que producen las mismas acciones del core. Los ajustes se guardan en `localStorage`. |
| RF-04b | Reconocimiento de gestos (valores por defecto, ajustables en la fase 5): el eje del gesto se fija tras 10 px de movimiento. Un toque es un contacto con menos de 10 px de movimiento y menos de 250 ms. Un deslizamiento hacia abajo con velocidad ≥ 1 px/ms es hard drop; por debajo de esa velocidad es soft drop. Un deslizamiento hacia arriba de al menos 40 px es hold. Cada gesto produce una sola acción, salvo el arrastre horizontal (un movimiento por celda) y el soft drop (activo mientras dura el contacto). En móvil no hay rotación antihoraria. |
| RF-05 | La pausa (manual, o al perder el foco de la pestaña) detiene la simulación y oculta el tablero. |
| RF-06 | El HUD muestra score, nivel, líneas, pieza en hold y cola de siguientes. |
| RF-07 | Al terminar la partida, el jugador escribe un nickname de 1 a 16 caracteres y la envía. El cliente recuerda el último nickname usado y lo propone la siguiente vez. |
| RF-08 | Tras enviar, el jugador ve su score oficial y su posición en ese scoreboard, y puede volver a jugar con un toque o clic. |
| RF-09 | Si se pierde la conexión durante o después de la partida, el juego continúa. El cliente conserva la entrega en `localStorage` y la reintenta hasta que se acepte o caduque. |
| RF-10 | El cliente guarda en `localStorage` las partidas que el jugador envió desde ese navegador, para mostrarle sus resultados recientes por scoreboard. |
| RF-18 | Todo el flujo del jugador (jugar, pausar, escribir el nickname, enviar y ver el ranking) y el panel del creador funcionan por completo en móvil. Durante la partida, el tablero ocupa la pantalla y el teclado virtual solo aparece al escribir el nickname. |

### Creador (con cuenta)

| ID | Requisito |
| --- | --- |
| RF-11 | El creador inicia sesión con Google. No hay registro con correo y contraseña. |
| RF-12 | El creador crea un scoreboard con un nombre de 1 a 50 caracteres y recibe su enlace para copiar y compartir. |
| RF-13 | El creador ve la lista de sus scoreboards con nombre, fecha de creación, número de partidas y mejor score. |
| RF-14 | El creador puede renombrar un scoreboard, quitar entradas concretas del ranking y borrar el scoreboard completo. |
| RF-15 | Si el creador juega con la sesión iniciada, sus partidas se vinculan a su cuenta además de al nickname. |
| RF-16 | El creador ve su historial de partidas vinculadas (scoreboard, score, líneas, nivel, fecha) y su mejor score personal, en total y por scoreboard. |
| RF-17 | Un creador puede tener como máximo 20 scoreboards activos. |

## Requisitos no funcionales

| ID | Requisito |
| --- | --- |
| RNF-01 Costo | Con tráfico personal (cientos de partidas al día), el costo mensual se mantiene dentro de Always Free, sin contar el dominio. No se usan recursos con cobro por hora: nada de RDS, ElastiCache, EC2, NAT Gateway ni VPC. |
| RNF-02 Techo de costo | Ante un ataque, el gasto tiene un techo acotado por la concurrencia reservada de Lambda y el throttling, y AWS Budgets avisa al pasar de $1. |
| RNF-03 Determinismo | Con la misma semilla y el mismo log, el core produce el mismo estado final, bit por bit, en el navegador y en Node. |
| RNF-04 Tolerancia a la red | Ninguna falla de red interrumpe una partida en curso. |
| RNF-05 Latencia | `POST /api/scoreboards/{sid}/games` y `GET /api/scoreboards/{sid}` responden en p95 < 500 ms. `POST /api/games/{gameId}/submit` responde en p95 < 2 s para una partida de 30 minutos. |
| RNF-06 Rendimiento del cliente | El juego renderiza a 60 FPS estables en navegadores de escritorio modernos y en teléfonos de gama media de 2022 en adelante. La simulación corre a 60 ticks por segundo, independiente del refresco de la pantalla. |
| RNF-07 Seguridad | El servidor no confía en ningún dato del cliente salvo el log de inputs y el nickname. Toda entrada se valida contra un esquema y tiene tamaño máximo. |
| RNF-08 Idempotencia | Reintentar cualquier petición de escritura es seguro y devuelve el mismo resultado. |
| RNF-09 Observabilidad | Logs estructurados en JSON en CloudWatch, con retención de 14 días, y métricas de partidas aceptadas y rechazadas por motivo. |
| RNF-10 Mantenibilidad | JavaScript vanilla con módulos ES en todo el monorepo y JSDoc en todas las funciones públicas. Lint y pruebas obligatorios en CI antes de cualquier deploy. |
| RNF-11 Navegadores | Últimas dos versiones de Chrome, Firefox y Safari en escritorio, y de Safari en iOS y Chrome en Android. El móvil es una plataforma de primera clase, no una versión reducida. |
| RNF-12 Inicio instantáneo | Desde abrir el enlace hasta poder jugar pasan menos de 2 s en una conexión 4G (LCP p75). El JavaScript inicial pesa menos de 150 KB comprimido, sin frameworks ni recursos externos que bloqueen el render. |
| RNF-13 Diseño móvil | Orientación vertical como prioridad en móvil. El tablero se escala para caber sin scroll y respeta las safe areas (notch). Durante la partida no hay zoom por doble toque o pellizco, rebote de scroll, selección de texto ni menú contextual. La latencia del toque a la acción es menor a un frame. |

## Stack y estructura del repositorio

Todo el sistema está en JavaScript vanilla dentro de un monorepo con pnpm workspaces. Así el paquete game-logic se escribe una sola vez y lo importan el cliente y la API.

| Capa | Tecnología |
| --- | --- |
| Lenguaje | JavaScript vanilla (ES2022+) con módulos ES, sin TypeScript ni paso de compilación |
| Monorepo | pnpm workspaces |
| Lógica del juego | Paquete propio sin dependencias en runtime |
| Cliente web | Vite, Canvas 2D para el tablero y DOM sin framework para menús y HUD |
| API | AWS Lambda en Node.js (la LTS más reciente que ofrezca Lambda, en arm64), empaquetada con esbuild |
| Validación de entrada | zod |
| Acceso a datos | AWS SDK v3 (`@aws-sdk/lib-dynamodb`) |
| Base de datos | DynamoDB en modo on-demand |
| Entrega y borde | CloudFront con S3 (Origin Access Control) y AWS WAF |
| API HTTP | API Gateway HTTP API, detrás de CloudFront |
| Autenticación | Amazon Cognito con Google como proveedor (OAuth 2.0 con PKCE); aws-jwt-verify en las Lambdas con autenticación opcional |
| Infraestructura | Terraform, con estado en S3 y bloqueo nativo de S3 |
| CI/CD | GitHub Actions con OIDC hacia AWS, sin llaves de acceso de larga duración |
| Pruebas | Vitest (unitarias e integración), DynamoDB Local y Playwright (e2e) |
| Calidad | ESLint y Prettier |

Estructura del repositorio:

```
yourtetris/
├─ packages/
│  └─ game-logic/   # motor determinista: reglas, PRNG, step(), replay() y constantes del protocolo
├─ apps/
│  ├─ web/          # cliente: input de teclado y táctil, render, UI, cliente de API
│  └─ api/          # handlers de Lambda, esquemas zod, repositorio DynamoDB
├─ infra/
│  ├─ modules/      # módulos Terraform reutilizables
│  └─ envs/
│     ├─ dev/
│     └─ prod/
├─ fixtures/        # logs de partidas grabadas para pruebas de determinismo
├─ .github/workflows/
└─ pnpm-workspace.yaml   # workspaces: packages/* y apps/*
```

Reglas de dependencias: `packages/game-logic` no importa nada de `apps/`, no tiene dependencias en runtime y no usa APIs del navegador ni de Node. `apps/web` y `apps/api` dependen de `game-logic`, pero nunca una app de la otra. El contrato de la API que comparten las dos apps (nombres de acciones, límites, códigos de rechazo y la forma de requests y responses documentada con JSDoc) vive en `packages/game-logic/src/protocol.js`, sin dependencias. Los esquemas zod que validan las peticiones se construyen a partir de esas constantes y viven solo en `apps/api`.

## Motor de juego (game-logic)

El core es una función pura `step(estado, acciones) → estado` que avanza un tick. Sigue las reglas de un Tetris moderno (estilo Guideline) y es determinista por construcción.

### Reglas de determinismo (obligatorias)

- El tiempo es un contador entero de ticks, a 60 ticks por segundo. El core nunca lee relojes (`Date.now`, `performance.now`) ni deltas de frame.
- Toda la aritmética del core es entera. La gravedad usa punto fijo (1/65536 de fila por tick) con una tabla de constantes precalculadas por nivel. Están prohibidos `Math.pow`, `Math.random` y cualquier función trascendente en runtime, porque su resultado puede variar entre motores de JavaScript.
- El PRNG es mulberry32 sobre una semilla `uint32`, implementado con `Math.imul` y operaciones de bits.
- El estado es un objeto serializable sin clases, `Map`, `Set` ni funciones, para poder compararlo y guardarlo en fixtures.
- La entrada del jugador llega al core como acciones discretas. DAS y ARR son responsabilidad del cliente, que convierte las teclas sostenidas en acciones `left` y `right` en ticks concretos.

### Reglas del juego

| Elemento | Regla |
| --- | --- |
| Tablero | 10 columnas × 40 filas: 20 visibles y 20 de buffer oculto |
| Generador | 7-bag: cada bolsa es una permutación de las 7 piezas, barajada con Fisher–Yates usando el PRNG |
| Aparición | Filas 21–22, centrada; I y O en el centro exacto, las demás cargadas a la izquierda |
| Rotación | SRS con las tablas estándar de wall kicks (JLSTZ e I); sin rotación de 180° |
| Hold | Una vez por pieza; se reactiva al fijar la siguiente |
| Cola | 5 piezas siguientes visibles |
| Gravedad | Curva Guideline, nivel 1 a 20, convertida a la tabla de punto fijo; nivel 20 = 20G |
| Soft drop | Gravedad × 20 mientras esté activo; 1 punto por celda |
| Hard drop | Fija la pieza al instante; 2 puntos por celda |
| Lock delay | 30 ticks (0.5 s); se reinicia al mover o rotar, hasta 15 reinicios por pieza |
| Retrasos | Sin ARE ni retraso por línea limpiada |
| Nivel | Empieza en 1; sube cada 10 líneas; máximo 20 |
| Fin de partida | Block out (la pieza nueva aparece encimada) o lock out (una pieza se fija completamente fuera del área visible) |

### Puntuación (multiplicada por el nivel)

| Jugada | Puntos |
| --- | --- |
| Single / Double / Triple / Tetris | 100 / 300 / 500 / 800 |
| T-spin mini sin línea / con 1 línea | 100 / 200 |
| T-spin sin línea / Single / Double / Triple | 400 / 800 / 1200 / 1600 |
| Back-to-back (Tetris o T-spin con línea seguidos) | × 1.5, calculado como `x * 3 / 2` entero |
| Combo | 50 × contador de combo |

El T-spin se detecta con la regla de las 3 esquinas, y el último movimiento tiene que haber sido una rotación.

### Log y orden dentro de un tick

El log es un arreglo de pares `[tick, acción]`, con ticks enteros, no negativos y en orden no decreciente. Acciones válidas: `left`, `right`, `cw`, `ccw`, `hold`, `hardDrop`, `softDropOn`, `softDropOff`.

En cada tick, `step()` aplica las acciones de ese tick en el orden del log, luego la gravedad y al final el lock delay.

### API pública del paquete

- `createGame(seed) → GameState`
- `step(state, actions) → GameState`
- `replay(seed, log) → ReplayResult` → `{ ok, score, lines, level, ticks, gameOver, reason? }`. Devuelve `ok: false` con un `reason` ante cualquier entrada inválida: tick fuera de orden, acción desconocida o acciones después del game over.

## Arquitectura

Una sola distribución de CloudFront sirve el sitio desde S3 y enruta `/api/*` a API Gateway, que reparte entre cuatro Lambdas y una tabla de DynamoDB. Cognito solo participa cuando un creador inicia sesión; los jugadores nunca pasan por él. No hay VPC, servidores encendidos ni recursos con cobro por hora.

*Diagram: Jugar no requiere cuenta: solo el creador inicia sesión con Google (arquitectura en AWS · jugadores anónimos, creadores con Google)*

El core compartido es la pieza central: el navegador lo usa para jugar y la Lambda `submitGame` para re-jugar y validar cada partida.

## API

Todas las rutas cuelgan de `/api` y las sirve la misma distribución de CloudFront que el sitio, así que no hace falta CORS. Los cuerpos son JSON. Sus esquemas zod viven en `apps/api/src/schemas.js` y se construyen a partir de las constantes de `packages/game-logic/src/protocol.js`.

| Método y ruta | Autenticación | Propósito |
| --- | --- | --- |
| `GET /api/scoreboards/{sid}` | Ninguna | Nombre y top 100 de un scoreboard |
| `POST /api/scoreboards/{sid}/games` | Opcional | Iniciar una partida en ese scoreboard |
| `POST /api/games/{gameId}/submit` | Ninguna | Entregar una partida terminada |
| `GET /api/me/scoreboards` | Obligatoria | Listar mis scoreboards |
| `POST /api/me/scoreboards` | Obligatoria | Crear un scoreboard |
| `PATCH /api/me/scoreboards/{sid}` | Obligatoria | Renombrar un scoreboard |
| `DELETE /api/me/scoreboards/{sid}` | Obligatoria | Borrar un scoreboard y sus entradas |
| `DELETE /api/me/scoreboards/{sid}/entries/{gameId}` | Obligatoria | Quitar una entrada del ranking |
| `GET /api/me/games` | Obligatoria | Mi historial y mis mejores scores |

**Autenticación.** Las rutas `/api/me/*` usan el JWT authorizer de API Gateway con el user pool de Cognito: issuer del pool y audience igual al client ID de la app. El `sub` del token es el `userId`. En `POST /api/scoreboards/{sid}/games` la autenticación es opcional: si llega un `Authorization: Bearer` válido, la Lambda lo verifica con `aws-jwt-verify` y vincula la partida al usuario; si el token es inválido, responde 401; si no llega, la partida es anónima.

**Propiedad.** En toda ruta `/api/me/scoreboards/{sid}`, si el scoreboard no existe o pertenece a otro usuario, la respuesta es 404, para no revelar que existe.

### GET /api/scoreboards/{sid}

```json
200 OK
{ "scoreboardId": "uuid", "name": "Oficina", "createdAt": 1765700000000,
  "entries": [ { "rank": 1, "gameId": "uuid", "nickname": "mario", "score": 184200, "lines": 152, "level": 16, "finishedAt": 1765703600000 } ] }
```

Responde 404 `SCOREBOARD_NOT_FOUND` si no existe. CloudFront la cachea 15 segundos.

### POST /api/scoreboards/{sid}/games

Sin cuerpo. El servidor genera la semilla con `crypto.getRandomValues` (uint32) y el `gameId` con `crypto.randomUUID()`.

```json
201 Created
{ "gameId": "uuid", "seed": 3735928559, "startedAt": 1765700000000, "expiresAt": 1765786400 }
```

Responde 404 `SCOREBOARD_NOT_FOUND` si el scoreboard no existe.

### POST /api/games/{gameId}/submit

```json
{ "nickname": "mario", "log": [[0, "left"], [14, "cw"], [31, "hardDrop"]] }
```

| Código | Cuándo | Cuerpo |
| --- | --- | --- |
| 200 | Aceptada, o reintento de una ya aceptada | `{ "status": "accepted", "score", "lines", "level", "rank" }` |
| 400 | El cuerpo no cumple el esquema | `{ "status": "rejected", "reason": "INVALID_REQUEST" }` |
| 404 | La partida no existe, o su scoreboard fue borrado | `reason`: `NOT_FOUND` o `SCOREBOARD_NOT_FOUND` |
| 410 | La partida caducó | `reason`: `EXPIRED` |
| 413 | Cuerpo de más de 1 MB o log de más de 100,000 entradas | `reason`: `TOO_LARGE` |
| 422 | Falla el re-juego o una regla anti-cheat | `reason`: `INVALID_LOG`, `ILLEGAL_ACTION`, `NOT_GAME_OVER` o `TOO_FAST` |

`nickname`: de 1 a 16 caracteres; letras, números, `_`, `-` y espacio, sin espacios al inicio ni al final. No es único ni identifica a nadie.

### Rutas del creador

- `GET /api/me/scoreboards` → `{ "scoreboards": [ { "scoreboardId", "name", "url", "createdAt", "gamesCount", "bestScore" } ] }`, de más reciente a más antiguo.
- `POST /api/me/scoreboards` con `{ "name" }` → 201 `{ "scoreboardId", "name", "url" }`. Responde 409 `LIMIT_REACHED` si el creador ya tiene 20.
- `PATCH /api/me/scoreboards/{sid}` con `{ "name" }` → 200 con el scoreboard actualizado.
- `DELETE /api/me/scoreboards/{sid}` → 204. Borra el scoreboard y todas sus entradas.
- `DELETE /api/me/scoreboards/{sid}/entries/{gameId}` → 204. Si la entrada no pertenece a ese scoreboard, responde 404.
- `GET /api/me/games?cursor=<opaco>` → `{ "games": [ … 50 por página, más recientes primero ], "nextCursor", "bests": { "overall", "byScoreboard": { "<sid>": score } } }`.

## Modelo de datos

Una sola tabla de DynamoDB, `yourtetris-<env>-main`, en modo on-demand y con diseño de tabla única: llave de partición `pk` (S) y llave de orden `sk` (S). Guarda dos tipos de ítem, scoreboards y partidas, de unos 200 bytes cada uno. Los usuarios no tienen ítem propio: su identidad vive en Cognito y en la tabla solo aparece su `sub`.

### Scoreboard

| Atributo | Valor |
| --- | --- |
| `pk` / `sk` | `SB#<scoreboardId>` / `META` |
| `name` | 1 a 50 caracteres |
| `ownerId` | `sub` de Cognito del creador |
| `createdAt` | epoch ms, reloj del servidor |
| `gsi1pk` / `gsi1sk` | `USER#<ownerId>` / `SB#<createdAt con 13 dígitos>` |

### Partida

| Atributo | Cuándo existe | Valor |
| --- | --- | --- |
| `pk` / `sk` | Siempre | `GAME#<gameId>` / `META` |
| `scoreboardId` | Siempre | Scoreboard donde se inició |
| `seed` | Siempre | uint32 del servidor |
| `status` | Siempre | `open` o `finished` |
| `startedAt` | Siempre | epoch ms, reloj del servidor |
| `userId` | Si se inició con sesión | `sub` de Cognito |
| `expiresAt` | Solo con `status = open` | Atributo TTL, en epoch s: inicio + 24 h |
| `finishedAt`, `nickname`, `score`, `lines`, `level`, `ticks` | Al terminar | Calculados o validados por el servidor |
| `gsi2pk` / `gsi2sk` | Al terminar | `SB#<scoreboardId>` / `score` (N) |
| `gsi1pk` / `gsi1sk` | Al terminar, si tiene `userId` | `USER#<userId>` / `GAME#<finishedAt con 13 dígitos>` |

### Índices

| Índice | Llaves | Proyección | Consultas |
| --- | --- | --- | --- |
| `byUser` (GSI1) | `gsi1pk` (S), `gsi1sk` (S) | ALL | Mis scoreboards (`begins_with(gsi1sk, "SB#")`) y mi historial (`begins_with(gsi1sk, "GAME#")`), más recientes primero |
| `ranking` (GSI2) | `gsi2pk` (S), `gsi2sk` (N) | INCLUDE `nickname`, `lines`, `level`, `finishedAt` | Top N de un scoreboard y posición de un score |

Ambos índices son dispersos: una partida solo aparece en ellos cuando termina, porque solo entonces tiene esas llaves.

### Operaciones clave

- **Top N:** `Query` en `ranking` con `gsi2pk = SB#<sid>`, `ScanIndexForward = false` y `Limit = N`.
- **Posición al entregar:** `Query` en `ranking` con `gsi2pk = SB#<sid> AND gsi2sk > :score` y `Select = COUNT`, más 1. Los empates comparten posición.
- **Número de partidas y mejor score de cada scoreboard** (para `GET /api/me/scoreboards`): se calculan al leer, con un `COUNT` y un `Limit = 1` sobre `ranking`. No se guardan contadores, para no tener una segunda escritura en la entrega.
- **Mejores scores personales:** se calculan recorriendo el historial del usuario en `byUser`.
- **Borrar un scoreboard:** primero se consultan sus entradas en `ranking` y se borran con `BatchWriteItem` en lotes de 25; al final se borra el ítem `META`. Si la Lambda se corta a la mitad, el creador repite el `DELETE` y el proceso continúa, porque el `META` sigue existiendo. Las partidas abiertas de ese scoreboard caducan solas por TTL.
- **Quitar una entrada:** `DeleteItem` de `GAME#<gameId>` con la condición `scoreboardId = :sid`.

**TTL:** activo sobre `expiresAt`. DynamoDB borra las partidas abandonadas sin costo. Como el borrado puede tardar días, el código nunca asume que un registro que existe está vigente: siempre compara `expiresAt` contra la hora actual.

## Anti-cheat

Un score entra a un scoreboard solo si viene de una partida legal iniciada en ese scoreboard, jugada con piezas que no se conocían antes de empezar y en un tiempo que midió el servidor. La validación ocurre una vez, al entregar; nunca jugada por jugada.

La Lambda de entrega aplica estas reglas en orden y rechaza en la primera que falle:

| # | Regla | Comprobación | Qué bloquea |
| --- | --- | --- | --- |
| 1 | Esquema y tamaño | zod; cuerpo ≤ 1 MB; log ≤ 100,000 entradas | Peticiones malformadas y logs gigantes que serían cómputo gratis para un atacante |
| 2 | Partida vigente | El registro existe, `status = open` y `expiresAt > ahora` | Partidas inventadas, reentregas y partidas caducadas |
| 3 | Scoreboard vivo | Existe el `META` del `scoreboardId` guardado en la partida | Entregas a scoreboards borrados |
| 4 | Semilla del servidor | El re-juego usa el `seed` del registro; el cliente nunca la envía | Partidas prefabricadas antes de empezar |
| 5 | Log legal | `replay()` termina con `ok: true` | Tableros, piezas o jugadas imposibles |
| 6 | Partida terminada | `replay()` termina en game over | Entregas de partidas a medias |
| 7 | Sin aceleración | `ticks / 60 ≤ (ahora − startedAt) / 1000 × 1.02 + 2` | Partidas simuladas más rápido que el tiempo real |
| 8 | Score del servidor | Se guarda el resultado de `replay()`; el cliente no envía score | Scores manipulados |

El scoreboard de una partida lo fija el servidor al iniciarla. El cliente no puede mover un score a otro scoreboard.

La regla 7 usa solo el reloj del servidor en los dos lados de la comparación. Las pausas solo hacen crecer el tiempo real, así que una partida honesta siempre la cumple. El margen de 2% más 2 segundos cubre la deriva del reloj del navegador y la latencia.

Cualquier divergencia en el re-juego se trata como trampa. Por eso el determinismo del core (RNF-03) es un requisito de seguridad: un core no determinista rechazaría a jugadores honestos.

**Límites aceptados:**

- Un bot que juega a ritmo humano produce un log legal y no se detecta.
- Cualquiera puede usar cualquier nickname, porque los jugadores son anónimos. Si alguien abusa, el creador quita esa entrada.
- El enlace es la única protección de un scoreboard. Quien lo tenga puede jugar en él, y si se filtra, el creador puede borrar el scoreboard y crear otro.
- No se defiende el seed shopping, porque con 7-bag la ventaja es mínima.

## Concurrencia, idempotencia y errores

La entrega primero hace todo el trabajo sin efectos secundarios (leer la partida y el scoreboard, re-jugar) y termina con un solo commit atómico. No hay locks, estados intermedios ni transacciones.

El commit es una escritura condicional sobre el ítem de la partida:

```
UpdateItem  pk = GAME#<gameId>, sk = META
  SET    #status = :finished, score = :score, lines = :lines, #level = :level,
         ticks = :ticks, finishedAt = :now, nickname = :nickname,
         gsi2pk = :sbKey, gsi2sk = :score
         [, gsi1pk = :userKey, gsi1sk = :gameKey   solo si la partida tiene userId]
  REMOVE expiresAt
  CONDITION #status = :open AND expiresAt > :nowEpochSeconds
```

Comportamiento obligatorio:

1. **Dos entregas simultáneas** de la misma partida: ambas re-juegan, solo una escritura gana y la otra recibe `ConditionalCheckFailedException`.
2. **Ante `ConditionalCheckFailedException`**, la Lambda vuelve a leer la partida. Si está en `finished`, responde 200 con el resultado guardado y la posición actual, igual que en una primera entrega. Si caducó, responde 410.
3. **Si la Lambda falla antes del commit**, la partida sigue en `open` y el reintento es seguro.
4. **El resultado guardado es el único que cuenta.** Un reintento con otro log o con otro nickname recibe el resultado ya guardado; no se reemplaza.
5. **Rutas del creador:** `DELETE` es idempotente (un segundo `DELETE` de algo ya borrado responde 404 sin efectos). Crear un scoreboard no es idempotente; el cliente deshabilita el botón mientras espera la respuesta.

### Cliente

- Antes de enviar, guarda `{ gameId, scoreboardId, nickname, log }` en `localStorage`. Lo borra solo al recibir 200, 404, 410 o 422.
- Ante un error de red, 5xx o 429, reintenta con backoff exponencial y jitter (1 s, 2 s, 4 s… hasta 60 s) durante un máximo de 24 horas.
- Al abrir la app, reintenta las entregas pendientes de `localStorage`.

### Errores del servidor

Cualquier excepción no controlada responde 500 con `{ "status": "error" }`, sin stack traces, y se registra en CloudWatch con `gameId` o `scoreboardId` y un `requestId`.

## Infraestructura, CI/CD y control de costos

Toda la infraestructura se define en Terraform y se despliega en la cuenta miembro de la OU Projects de la organización de AWS. El estado de Terraform vive en un bucket S3 de la cuenta de administración.

### Entornos

| Entorno | Propósito | Deploy |
| --- | --- | --- |
| `dev` | Integración y pruebas e2e | Automático en cada merge a `main` |
| `prod` | Público | Manual, con aprobación en el environment de GitHub `prod` |

Cada entorno tiene su propio user pool de Cognito y su propio cliente OAuth de Google. Todos los recursos llevan el prefijo `yourtetris-<env>-` y las etiquetas `project=yourtetris` y `env=<env>`.

### Recursos por entorno

- **Cognito:** user pool en el plan Essentials con Google como único proveedor de identidad y login administrado en un dominio de Cognito. El app client es público (sin secreto), con authorization code + PKCE y los scopes `openid`, `email` y `profile`. La callback es `https://<dominio>/auth/callback`. El secreto del cliente de Google vive en SSM Parameter Store (SecureString) y Terraform lo lee de ahí.
- **Tokens en el cliente:** el access token se guarda solo en memoria; el refresh token, en `localStorage`. La CSP estricta reduce el riesgo de XSS.
- **S3:** bucket privado para el sitio, accesible solo desde CloudFront con Origin Access Control.
- **CloudFront:** una distribución con estos comportamientos:
  - `/api/scoreboards/*`: hacia API Gateway; cachea los `GET` según `Cache-Control` (15 s).
  - `/api/*`: hacia API Gateway, sin caché y reenviando el header `Authorization`.
  - `/*`: hacia S3. Una CloudFront Function reescribe a `/index.html` toda ruta sin extensión (`/s/<id>`, `/me`, `/auth/callback`), así los 404 reales de la API no se convierten en la SPA.
  - Response headers policy con HSTS, CSP estricta (permitiendo el dominio de Cognito para el login), `X-Content-Type-Options` y `Referrer-Policy`.
- **AWS WAF** sobre CloudFront: regla rate-based de 300 peticiones por IP cada 5 minutos para `/api/*`, y el grupo de reglas administrado común de AWS.
- **API Gateway HTTP API:** JWT authorizer de Cognito en `/api/me/*`. Throttling por ruta: `POST /games` 20 rps (burst 40), `POST /submit` 10 rps (burst 20), `GET /scoreboards/{sid}` 20 rps (burst 40) y `/api/me/*` 5 rps (burst 10).
- **Lambdas** (Node.js, arm64):

  | Lambda | Rutas | Memoria / timeout | Concurrencia reservada | Permisos en DynamoDB |
  | --- | --- | --- | --- | --- |
  | `getScoreboard` | `GET /api/scoreboards/{sid}` | 256 MB / 3 s | 3 | `GetItem`; `Query` en `ranking` |
  | `startGame` | `POST /api/scoreboards/{sid}/games` | 256 MB / 3 s | 3 | `GetItem`, `PutItem` |
  | `submitGame` | `POST /api/games/{gameId}/submit` | 512 MB / 10 s | 5 | `GetItem`, `UpdateItem`; `Query` en `ranking` |
  | `creator` | `/api/me/*` | 256 MB / 30 s | 2 | `GetItem`, `PutItem`, `UpdateItem`, `DeleteItem`, `BatchWriteItem`; `Query` en ambos índices |
- **CloudWatch:** logs en JSON con retención de 14 días, métricas con Embedded Metric Format (`GamesStarted`, `GamesAccepted`, `GamesRejected` por `reason`, `ScoreboardsCreated`) y una alarma por errores 5xx.
- **AWS Budgets:** alerta por correo al pasar de $1 de gasto real en el mes y al pronosticar más de $5.

**Costo esperado:** S3, CloudFront, Lambda y DynamoDB se mantienen dentro de Always Free a esta escala. Cognito también: el nivel gratuito de los planes Lite y Essentials cubre 10,000 usuarios activos al mes con inicio de sesión social, y solo los creadores cuentan, porque los jugadores no inician sesión. El único costo fijo posible es WAF (ver Preguntas abiertas).

### Pipeline de GitHub Actions

1. **En cada PR:** instalación con pnpm, lint, pruebas unitarias y de integración (con DynamoDB Local), build y `terraform plan` de `dev`, publicado como comentario del PR.
2. **En cada merge a `main`:** todo lo anterior, `terraform apply` en `dev`, deploy del sitio a S3 con invalidación de CloudFront y pruebas e2e con Playwright contra `dev`.
3. **Promoción a `prod`:** workflow manual que reutiliza los artefactos ya construidos, aplica Terraform en `prod` y despliega el sitio.

La autenticación hacia AWS es por OIDC, con un rol por entorno limitado al repositorio y a la rama o environment correspondiente. Las pruebas e2e del flujo de creador usan un usuario de prueba creado directamente en el user pool de `dev`, sin pasar por Google.

## Pruebas y criterios de aceptación

### Estrategia de pruebas

| Nivel | Qué cubre | Herramienta |
| --- | --- | --- |
| Unitarias del core | Cada regla: kicks de SRS por pieza y orientación, 7-bag, hold, lock delay y sus reinicios, T-spin, puntuación, back-to-back, combo y fin de partida | Vitest |
| Propiedades del core | Para semillas y logs aleatorios, dos ejecuciones de `replay` dan exactamente el mismo estado | Vitest con fast-check |
| Determinismo entre entornos | Los fixtures de `fixtures/` (logs grabados con su resultado esperado) dan el mismo resultado en Node y en el navegador | Vitest y Playwright |
| Integración de la API | Handlers contra DynamoDB Local: todos los códigos de respuesta, entregas simultáneas, reintento idempotente, propiedad de scoreboards, límite de 20 y borrado en cascada | Vitest y DynamoDB Local |
| End to end | Un creador crea un scoreboard; un jugador sin sesión abre el enlace, juega una partida corta con inputs automatizados, la entrega y la ve en el ranking | Playwright contra `dev` |

Cobertura mínima del paquete `game-logic`: 90% de líneas y ramas.

### Criterios de aceptación

- [ ] Un creador inicia sesión con Google, crea un scoreboard y copia su enlace.
- [ ] Un jugador sin cuenta abre el enlace en otro navegador, juega, firma con un nickname y aparece en el ranking de ese scoreboard, y solo en ese.
- [ ] El creador renombra el scoreboard, quita una entrada y lo borra; después de borrarlo, el enlace muestra que no existe y las entregas pendientes reciben 404.
- [ ] Un usuario no puede ver, modificar ni borrar scoreboards de otro: recibe 404.
- [ ] El creador ve su historial y sus mejores scores de las partidas que jugó con sesión iniciada.
- [ ] Un log grabado en el navegador y re-jugado en Lambda produce exactamente el mismo score en todos los fixtures.
- [ ] Un score alterado en el cliente no cambia el score guardado.
- [ ] Un log con una acción imposible se rechaza con 422 `ILLEGAL_ACTION` o `INVALID_LOG`.
- [ ] Una partida simulada al doble de velocidad se rechaza con 422 `TOO_FAST`.
- [ ] Una partida entregada después de 24 horas se rechaza con 410.
- [ ] Dos entregas simultáneas de la misma partida producen una sola entrada, y ambas reciben 200 con el mismo resultado.
- [ ] Cortar la red a mitad de partida no la interrumpe, y la entrega se completa al volver la conexión.
- [ ] Con 1,000 peticiones por segundo contra `/api/*` durante un minuto, la concurrencia de Lambda nunca supera la reservada.
- [ ] El costo de `prod` en su primer mes completo es de $0, sin contar el dominio.
- [ ] Ningún secreto ni llave de AWS está en el repositorio ni en las variables de GitHub.
- [ ] En un teléfono (Safari en iOS y Chrome en Android), abrir el enlace muestra el tablero listo en menos de 2 s en 4G, y una partida completa se juega y se entrega solo con controles táctiles, sin zoom ni scroll accidental.

## Fases de implementación

La implementación se divide en cinco fases. Cada una termina en un MVP que se puede probar por sí solo y se apoya en la anterior sin romper lo que ya funciona. El agente trabaja una fase por sesión y solo lee las secciones de esta especificación que su fase indica.

| Fase | MVP que se puede probar | Se despliega | Secciones de la especificación |
| --- | --- | --- | --- |
| 1. Concepto y tests | Repo con los documentos para el agente y la suite base de pruebas (tablas, escenarios pequeños y propiedades), en rojo | No | Resumen, Requisitos, Pruebas y criterios, Decisiones; contratos de Motor de juego y API |
| 2. game-logic | El motor pasa todas sus pruebas y es determinista en Node y en el navegador | No | Motor de juego, RNF-03 |
| 3. Frontend sin backend | El juego completo en el navegador, con una API simulada, publicado en CloudFront | Sí, en dev y prod | Requisitos del jugador y del creador (UI), RNF del cliente, parte de Infraestructura |
| 4. Backend | El sistema completo: semillas reales, validación, rankings compartidos y cuentas de creador | Sí, en dev y prod | API, Modelo de datos, Anti-cheat, Concurrencia, resto de Infraestructura |
| 5. Afinación y diseño | El producto terminado: todos los criterios de aceptación cumplidos y el diseño visual final | Sí, en prod | Pruebas y criterios de aceptación, WAF, diseño del frontend |

Dos decisiones de este reparto conviene revisar:

- **Las protecciones de costo van en la fase 4, no en la 5.** El throttling, la concurrencia reservada y AWS Budgets se activan en cuanto el backend queda público; esperar a la fase 5 dejaría una ventana sin techo de costo. WAF y la prueba de carga sí quedan en la fase 5.
- **La fase 3 usa una API simulada.** El frontend habla con una interfaz `ApiClient`. En la fase 3 la implementa `MockApi` (semillas locales y rankings en `localStorage`); en la fase 4 se cambia por `HttpApi` sin tocar la UI.

### Fase 1: concepto y tests

El objetivo es fijar el concepto y convertir cada requisito en una prueba antes de escribir código de producto. Todo lo que se implemente después se mide contra esta suite.

**Entregables**

- Monorepo con pnpm: `packages/game-logic`, `apps/web` y `apps/api` vacíos, ESLint, Prettier, Vitest, Playwright y CI con lint y pruebas.
- `CLAUDE.md` en la raíz: concepto en un párrafo, las reglas no negociables (JS vanilla, determinismo, dependencias entre paquetes, el servidor calcula el score, commit único condicional, cuándo preguntar) y un índice de `docs/spec/`.
- `docs/spec/`: esta especificación dividida en un archivo por sección, con los IDs de RF, RNF y criterios intactos.
- `packages/game-logic/src/protocol.js` con las constantes del contrato: acciones, límites, códigos de rechazo y la forma de requests y responses en JSDoc.
- Reglas de ESLint que hacen cumplir las reglas mecánicas: sin `Math.random`, `Math.pow`, `Date.now` ni `performance.now` en `game-logic`, y sin imports entre `apps/web` y `apps/api` ni de `game-logic` hacia `apps/`.

**Pruebas que se escriben en esta fase**

En esta fase solo se escriben pruebas cuyo resultado esperado no hay que inventar: datos copiados de las tablas de la especificación, escenarios tan pequeños que se verifican a simple vista y propiedades que no necesitan un resultado concreto. No se escriben partidas largas con resultados calculados a mano: esas se graban en la fase 2.

| Suite | Contenido | Por qué es difícil de alucinar | Estado al cerrar la fase |
| --- | --- | --- | --- |
| game-logic: tablas | Kicks de SRS (JLSTZ e I, cada orientación y sentido), tabla de puntuación, tabla de gravedad por nivel y constantes de lock delay | Compara contra las tablas de la especificación, no calcula nada | En rojo |
| game-logic: escenarios pequeños | Tableros de pocas celdas y 1 a 3 acciones: mover contra la pared, rotar con kick, hold dos veces seguidas, limpiar 1 a 4 líneas en un nivel dado, un T-spin con 3 esquinas ocupadas, block out al aparecer | El resultado se ve a simple vista y Mario lo revisa | En rojo |
| game-logic: propiedades | Cada bolsa trae las 7 piezas; misma semilla y mismo log dan el mismo estado; nunca hay celdas encimadas; score y líneas nunca bajan; logs inválidos (tick decreciente, acción desconocida) dan `ok: false` | No requieren un resultado esperado (fast-check) | En rojo |
| API: contrato | Una prueba por ruta, código de respuesta y regla de propiedad. Las que necesitan partidas reales usarán los fixtures de la fase 2 | Describe el contrato, no resultados de juego | Escritas y en `skip` hasta la fase 4 |
| Web: unidades | DAS y ARR con tiempos sintéticos; reconocedor de gestos con trazas de toque sintéticas para cada umbral de RF-04b; `ApiClient`; reintentos con `localStorage` | Entradas y umbrales definidos en la especificación | En rojo |
| E2E | Un escenario por criterio de aceptación, descrito en texto y sin selectores, en escritorio y con emulación móvil | No asume nada de la interfaz que aún no existe | Como `test.fixme`, con el ID del criterio |

Cada prueba lleva en su nombre el ID que cubre (por ejemplo, `RF-07`), para poder rastrear qué requisito valida.

**Listo cuando:** cada RF, RNF y criterio de aceptación tiene al menos una prueba asociada; CI corre lint y pruebas (con las rojas marcadas como esperadas), y Mario revisó y aprobó la suite.

### Fase 2: game-logic determinista

El objetivo es un motor de juego que pase toda la suite de la fase 1 sin modificarla y que dé resultados idénticos en Node y en el navegador.

**Lee:** Motor de juego completo, RF-03 y RNF-03.

**Entregables**

- `packages/game-logic` con `createGame`, `step` y `replay`, el PRNG mulberry32, el 7-bag, las tablas de SRS, la tabla de gravedad en punto fijo y la puntuación, todo con JSDoc.
- Un harness mínimo de depuración (página HTML sin estilos o script de Node) que reproduce un log y muestra el tablero tick a tick, y que permite grabar partidas jugadas a mano.
- **Fixtures de partidas** en `fixtures/games/`: al menos 5 partidas largas jugadas en el harness, cada una con semilla, log y resultado final (score, líneas, nivel, ticks). Sirven como pruebas de regresión y de determinismo entre Node y el navegador.
- **Fixtures de anti-cheat** en `fixtures/anti-cheat/`, derivados automáticamente de las partidas anteriores, cada uno con el código de rechazo esperado:
  - log con una acción imposible insertada a mitad de partida → `ILLEGAL_ACTION`;
  - log con un tick fuera de orden o una acción desconocida → `INVALID_LOG`;
  - log cortado antes del game over → `NOT_GAME_OVER`;
  - la partida original con un tiempo de servidor simulado menor que `ticks / 60` → `TOO_FAST`;
  - la partida original sin alterar y con su tiempo real → aceptada.
- Los fixtures de anti-cheat son la entrada de las pruebas de contrato de `submitGame` en la fase 4.

**Reglas de la fase**

- Las pruebas de la fase 1 no se editan. Si una está mal, el agente lo señala y Mario decide.
- Cero dependencias en runtime.

**Listo cuando:** todas las pruebas de `game-logic` pasan, la cobertura es ≥ 90%, los fixtures dan el mismo resultado en Node y en Chrome, Firefox y Safari (Playwright), y las reglas de ESLint de determinismo pasan sin excepciones.

### Fase 3: frontend desplegado, sin backend

El objetivo es el juego completo en el navegador, en escritorio y móvil, publicado en CloudFront desde S3. Todas las llamadas a la API pasan por `ApiClient`, que en esta fase implementa `MockApi`.

**Lee:** Resumen, requisitos del jugador (RF-01 a RF-10 y RF-18), requisitos del creador solo en su parte de interfaz (RF-12 a RF-16), RNF-04, RNF-06, RNF-11, RNF-12 y RNF-13, y de Infraestructura solo S3, CloudFront y el pipeline.

**Entregables**

- `apps/web`: render en Canvas, input de teclado con DAS y ARR, capa táctil intercambiable, layout móvil, HUD, pausa, ajustes, pantalla de nickname, pantalla de ranking, reintentos de entrega con `localStorage` y las pantallas del creador (mis scoreboards e historial).
- `MockApi`: implementa todo el contrato de la API en el navegador. Genera semillas locales, guarda rankings en `localStorage`, simula una sesión de creador y puede inyectar fallos de red y códigos de error (por ejemplo con `?mock=offline` o `?mock=410`) para probar RF-09.
- Un scoreboard de demostración accesible en `/s/demo`.
- Terraform: bucket S3 privado, CloudFront con Origin Access Control, la CloudFront Function que reescribe rutas de la SPA, la response headers policy (HSTS y CSP), el rol de OIDC para GitHub Actions y AWS Budgets.
- Pipeline: deploy automático a `dev` en cada merge a `main` y promoción manual a `prod`.

**Dominio:** cada entorno usa el dominio por defecto de su distribución (`dxxxxxxxx.cloudfront.net`), que Terraform expone como output. Las callbacks de Cognito y del cliente OAuth de Google se construyen a partir de ese output.

**Listo cuando:** `/s/demo` se abre en un teléfono y en escritorio, el juego empieza con un toque o tecla, se completa una partida y aparece en el ranking simulado; el LCP es < 2 s en 4G; las pruebas unitarias de `apps/web` pasan, y los e2e del jugador pasan contra `MockApi` en `dev`.

### Fase 4: backend, conexión y despliegue

El objetivo es el sistema completo de punta a punta. Se implementa la API real, se cambia `MockApi` por `HttpApi` sin tocar la UI y se despliega todo.

**Lee:** Arquitectura, API, Modelo de datos, Anti-cheat, Concurrencia, Infraestructura completa salvo WAF, RF-02, RF-08, RF-09, RF-11 a RF-17, y RNF-01, RNF-02, RNF-05, RNF-07, RNF-08 y RNF-09.

**Orden interno**

1. **API pública:** `getScoreboard`, `startGame` y `submitGame` con todas las reglas anti-cheat, la escritura condicional y el reintento idempotente, contra DynamoDB Local. Se activan las pruebas de contrato de la fase 1 que les corresponden.
2. **Cuentas de creador:** Cognito con Google, JWT authorizer, la Lambda `creator` con todas las rutas `/api/me/*`, autenticación opcional en `startGame` y borrado en cascada. Se activan el resto de pruebas de contrato.
3. **Infraestructura:** Terraform para DynamoDB (tabla, índices y TTL), las cuatro Lambdas con sus roles, API Gateway, el comportamiento `/api/*` en CloudFront, Cognito y SSM. Incluye desde el inicio el throttling por ruta, la concurrencia reservada, las métricas y la alarma de errores 5xx.
4. **Conexión:** `HttpApi` reemplaza a `MockApi` en los builds de `dev` y `prod`, y el login real con Google reemplaza la sesión simulada. `MockApi` se conserva solo para pruebas.

**Listo cuando:** ninguna prueba de contrato queda en `skip` y todas pasan, incluidas las de entregas simultáneas, propiedad y borrado en cascada; el e2e completo (un creador crea un scoreboard y un jugador anónimo juega y aparece en el ranking) pasa en `dev`; y el sistema está promovido a `prod`.

### Fase 5: afinación, integración total y diseño

El objetivo es cerrar el producto: cumplir y verificar todos los criterios de aceptación, terminar el endurecimiento y darle al frontend su diseño visual final.

**Lee:** Pruebas y criterios de aceptación, WAF en Infraestructura, Decisiones y preguntas abiertas.

**Entregables**

- **Integración total:** todos los e2e de criterios de aceptación activos (ningún `test.fixme`) y pasando en `dev`, en escritorio y con emulación móvil, más una ronda manual en un iPhone y un Android reales.
- **Endurecimiento:** WAF si se resolvió su costo, la prueba de carga de 1,000 peticiones por segundo, y la revisión del costo del primer mes completo en `prod`.
- **Afinación:** ajustar la tolerancia de la regla de aceleración con datos reales de `dev`, y medir y optimizar el LCP y el tamaño del bundle.
- **Diseño del frontend:** identidad visual, paleta y tipografía, animaciones de línea limpiada y de fin de partida, estados vacíos y de error, accesibilidad básica (contraste y foco visible). El diseño no cambia la lógica ni los flujos: solo la presentación.
- **Revisión independiente:** una sesión distinta a la que implementó recorre cada sección de `docs/spec/` contra el código y lista las discrepancias.

**Listo cuando:** todos los criterios de aceptación están marcados con su prueba en verde, la revisión independiente no deja discrepancias abiertas y Mario aprueba el diseño final en `prod`.

## Decisiones y preguntas abiertas

### Decisiones tomadas por defecto

Estas decisiones están fijadas para que el agente no se bloquee. Cualquiera se puede cambiar antes de empezar la fase que la usa.

| Decisión | Valor por defecto | Alternativa |
| --- | --- | --- |
| Entradas por jugador en un ranking | Cada partida es una entrada; un nickname puede aparecer varias veces | Mostrar solo el mejor score por nickname |
| Historial de jugadores anónimos | Solo local, en `localStorage` del navegador | Ninguna; no hay cuentas de jugador |
| Rotar el enlace de un scoreboard | No existe; el creador borra y crea otro | Endpoint para regenerar el UUID conservando el ranking |
| Límite de scoreboards por creador | 20 activos | Otro valor |
| Modo práctica sin scoreboard | No existe; siempre se juega desde un enlace | Modo libre sin entrega |
| Caducidad de una partida | 24 horas | Otro valor en `expiresAt` |
| Tolerancia de la regla de aceleración | 2% + 2 s | Ajustar con datos reales de `dev` |
| Entrega de partidas a medias | Se rechaza (`NOT_GAME_OVER`) | Permitir abandonar y registrar el score parcial |
| Logs de partidas | No se guardan tras validar | Guardarlos comprimidos en S3 para análisis futuro |
| PRNG | mulberry32 | Cualquier PRNG entero de 32 bits documentado |
| PITR de DynamoDB | Desactivado (tiene costo) | Activarlo si los rankings se vuelven valiosos |
| Dominio | El dominio por defecto de CloudFront en cada entorno; Terraform no gestiona DNS. Mario vinculará más adelante un subdominio de mariozaldivar.com desde Cloudflare. | Dominio propio en Terraform: alternate domain name y certificado ACM (us-east-1) en CloudFront, más el CNAME con el provider de Cloudflare |

### Preguntas abiertas

- [ ] **Costo de WAF:** confirmar si la distribución usa un plan de CloudFront que incluye WAF sin costo. Si no, WAF tiene un costo mensual fijo que rompe RNF-01; en ese caso se quita y la protección queda en throttling y concurrencia reservada.
- [ ] **Moderación de nicknames y nombres de scoreboards:** ¿se filtra lenguaje ofensivo o basta con que el creador quite entradas?

### Regla para el agente

Si algo no está cubierto por este documento y la decisión afecta el protocolo, el modelo de datos, la seguridad o el costo, el agente pregunta antes de implementar. Para cualquier otra cosa, decide, lo documenta en el PR y sigue.
