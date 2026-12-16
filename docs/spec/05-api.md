# API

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

## GET /api/scoreboards/{sid}

```json
200 OK
{ "scoreboardId": "uuid", "name": "Oficina", "createdAt": 1765700000000,
  "entries": [ { "rank": 1, "gameId": "uuid", "nickname": "mario", "score": 184200, "lines": 152, "level": 16, "finishedAt": 1765703600000 } ] }
```

Responde 404 `SCOREBOARD_NOT_FOUND` si no existe. CloudFront la cachea 15 segundos.

## POST /api/scoreboards/{sid}/games

Sin cuerpo. El servidor genera la semilla con `crypto.getRandomValues` (uint32) y el `gameId` con `crypto.randomUUID()`.

```json
201 Created
{ "gameId": "uuid", "seed": 3735928559, "startedAt": 1765700000000, "expiresAt": 1765786400 }
```

Responde 404 `SCOREBOARD_NOT_FOUND` si el scoreboard no existe.

## POST /api/games/{gameId}/submit

```json
{ "nickname": "mario", "ticks": 5400, "log": [[0, "left"], [14, "cw"], [31, "hardDrop"]] }
```

`ticks`: tick final de la partida, entero de 1 a 5,184,000 (las 24 horas de vigencia a 60 ticks por segundo). Su significado está en la sección Tick final de `03-game-logic.md`. El esquema es estricto: un cuerpo con campos adicionales (por ejemplo piezas, tablero o score) responde 400.

| Código | Cuándo | Cuerpo |
| --- | --- | --- |
| 200 | Aceptada, o reintento de una ya aceptada | `{ "status": "accepted", "score", "lines", "level", "rank" }` |
| 400 | El cuerpo no cumple el esquema | `{ "status": "rejected", "reason": "INVALID_REQUEST" }` |
| 404 | La partida no existe, o su scoreboard fue borrado | `reason`: `NOT_FOUND` o `SCOREBOARD_NOT_FOUND` |
| 410 | La partida caducó | `reason`: `EXPIRED` |
| 413 | Cuerpo de más de 1 MB o log de más de 100,000 entradas | `reason`: `TOO_LARGE` |
| 422 | Falla el re-juego o una regla anti-cheat | `reason`: `INVALID_LOG`, `ILLEGAL_ACTION`, `NOT_GAME_OVER` o `TOO_FAST` |

`nickname`: de 1 a 16 caracteres; letras Unicode (incluye acentos y ñ, no emojis), números, `_`, `-` y espacio, sin espacios al inicio ni al final. No es único ni identifica a nadie.

## Rutas del creador

- `GET /api/me/scoreboards` → `{ "scoreboards": [ { "scoreboardId", "name", "url", "createdAt", "gamesCount", "bestScore" } ] }`, de más reciente a más antiguo.
- `POST /api/me/scoreboards` con `{ "name" }` → 201 `{ "scoreboardId", "name", "url" }`. Responde 409 `LIMIT_REACHED` si el creador ya tiene 20.
- `PATCH /api/me/scoreboards/{sid}` con `{ "name" }` → 200 con el scoreboard actualizado.
- `DELETE /api/me/scoreboards/{sid}` → 204. Borra el scoreboard y todas sus entradas.
- `DELETE /api/me/scoreboards/{sid}/entries/{gameId}` → 204. Si la entrada no pertenece a ese scoreboard, responde 404.
- `GET /api/me/games?cursor=<opaco>` → `{ "games": [ … 50 por página, más recientes primero ], "nextCursor", "bests": { "overall", "byScoreboard": { "<sid>": score } } }`.
