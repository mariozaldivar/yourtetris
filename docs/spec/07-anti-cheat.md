# Anti-cheat

Un score entra a un scoreboard solo si viene de una partida legal iniciada en ese scoreboard, jugada con piezas que no se conocían antes de empezar y en un tiempo que midió el servidor. La validación ocurre una vez, al entregar; nunca jugada por jugada.

La Lambda de entrega aplica estas reglas en orden y rechaza en la primera que falle:

| # | Regla | Comprobación | Qué bloquea |
| --- | --- | --- | --- |
| 1 | Esquema y tamaño | zod estricto, sin campos adicionales; `ticks` entre 1 y 5,184,000; cuerpo ≤ 1 MB; log ≤ 100,000 entradas | Peticiones malformadas y logs gigantes que serían cómputo gratis para un atacante |
| 2 | Partida vigente | El registro existe, `status = open` y `expiresAt > ahora` | Partidas inventadas, partidas caducadas y segundas entregas sobre una partida ya registrada (ver abajo) |
| 3 | Scoreboard vivo | Existe el `META` del `scoreboardId` guardado en la partida | Entregas a scoreboards borrados |
| 4 | Semilla del servidor | El re-juego usa el `seed` del registro; el cliente nunca la envía | Partidas prefabricadas antes de empezar |
| 5 | Log legal | `replay()` termina con `ok: true` | Acciones que un jugador no podría realizar en ese estado (`ILLEGAL_ACTION`), y logs mal formados o que no coinciden con su tick final (`INVALID_LOG`) |
| 6 | Partida terminada | `replay()` llega al game over exactamente en el tick final entregado, con o sin inputs recientes | Entregas de partidas a medias (`NOT_GAME_OVER`) |
| 7 | Sin aceleración | `ticks / 60 ≤ (ahora − startedAt) / 1000 × 1.02 + 2` | Partidas simuladas más rápido que el tiempo real |
| 8 | Score del servidor | Se guarda el resultado de `replay()`; el cliente no envía score | Scores manipulados |

**Segunda entrega sobre el mismo `gameId`:** si la partida ya está en `finished`, el servidor responde 200 con el resultado guardado, pero descarta la entrega nueva: no la re-juega, no escribe nada y no cambia score ni nickname. Así un tramposo no puede registrar dos partidas en una misma entrada, y un reintento honesto por una falla de red recibe su resultado. El detalle está en `08-concurrencia-e-idempotencia.md`.

Las piezas y el tablero nunca viajan en la entrega: el servidor los deriva de su semilla, así que no se puede inyectar una pieza ni un tablero. La definición de acción ilegal está en `03-game-logic.md`.

El scoreboard de una partida lo fija el servidor al iniciarla. El cliente no puede mover un score a otro scoreboard.

La regla 7 usa solo el reloj del servidor en los dos lados de la comparación. Las pausas solo hacen crecer el tiempo real, así que una partida honesta siempre la cumple. El margen de 2% más 2 segundos cubre la deriva del reloj del navegador y la latencia.

Cualquier divergencia en el re-juego se trata como trampa. Por eso el determinismo del core (RNF-03) es un requisito de seguridad: un core no determinista rechazaría a jugadores honestos.

**Límites aceptados:**

- Un bot que juega a ritmo humano produce un log legal y no se detecta.
- Cualquiera puede usar cualquier nickname, porque los jugadores son anónimos. Si alguien abusa, el creador quita esa entrada.
- El enlace es la única protección de un scoreboard. Quien lo tenga puede jugar en él, y si se filtra, el creador puede borrar el scoreboard y crear otro.
- No se defiende el seed shopping, porque con 7-bag la ventaja es mínima.
