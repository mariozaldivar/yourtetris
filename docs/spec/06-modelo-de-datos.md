# Modelo de datos

Una sola tabla de DynamoDB, `yourtetris-main`, en modo on-demand y con diseño de tabla única: llave de partición `pk` (S) y llave de orden `sk` (S). Guarda dos tipos de ítem, scoreboards y partidas, de unos 200 bytes cada uno. Los usuarios no tienen ítem propio: su identidad vive en Cognito y en la tabla solo aparece su `sub`.

## Scoreboard

| Atributo | Valor |
| --- | --- |
| `pk` / `sk` | `SB#<scoreboardId>` / `META` |
| `name` | 1 a 50 caracteres |
| `ownerId` | `sub` de Cognito del creador |
| `createdAt` | epoch ms, reloj del servidor |
| `gsi1pk` / `gsi1sk` | `USER#<ownerId>` / `SB#<createdAt con 13 dígitos>` |

## Partida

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

## Índices

| Índice | Llaves | Proyección | Consultas |
| --- | --- | --- | --- |
| `byUser` (GSI1) | `gsi1pk` (S), `gsi1sk` (S) | ALL | Mis scoreboards (`begins_with(gsi1sk, "SB#")`) y mi historial (`begins_with(gsi1sk, "GAME#")`), más recientes primero |
| `ranking` (GSI2) | `gsi2pk` (S), `gsi2sk` (N) | INCLUDE `nickname`, `lines`, `level`, `finishedAt` | Top N de un scoreboard y posición de un score |

Ambos índices son dispersos: una partida solo aparece en ellos cuando termina, porque solo entonces tiene esas llaves.

## Operaciones clave

- **Top N:** `Query` en `ranking` con `gsi2pk = SB#<sid>`, `ScanIndexForward = false` y `Limit = N`.
- **Posición al entregar:** `Query` en `ranking` con `gsi2pk = SB#<sid> AND gsi2sk > :score` y `Select = COUNT`, más 1. Los empates comparten posición.
- **Número de partidas y mejor score de cada scoreboard** (para `GET /api/me/scoreboards`): se calculan al leer, con un `COUNT` y un `Limit = 1` sobre `ranking`. No se guardan contadores, para no tener una segunda escritura en la entrega.
- **Mejores scores personales:** se calculan recorriendo el historial del usuario en `byUser`.
- **Borrar un scoreboard:** primero se consultan sus entradas en `ranking` y se borran con `BatchWriteItem` en lotes de 25; al final se borra el ítem `META`. Si la Lambda se corta a la mitad, el creador repite el `DELETE` y el proceso continúa, porque el `META` sigue existiendo. Las partidas abiertas de ese scoreboard caducan solas por TTL.
- **Quitar una entrada:** `DeleteItem` de `GAME#<gameId>` con la condición `scoreboardId = :sid`.

**TTL:** activo sobre `expiresAt`. DynamoDB borra las partidas abandonadas sin costo. Como el borrado puede tardar días, el código nunca asume que un registro que existe está vigente: siempre compara `expiresAt` contra la hora actual.
