# Concurrencia, idempotencia y errores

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
4. **El resultado guardado es el único que cuenta.** Un reintento con otro log o con otro nickname recibe 200 con el resultado ya guardado; la entrega nueva se descarta y no se reemplaza nada. Si la primera lectura ya encuentra la partida en `finished`, responde así sin re-jugar.
5. **Rutas del creador:** `DELETE` es idempotente (un segundo `DELETE` de algo ya borrado responde 404 sin efectos). Crear un scoreboard no es idempotente; el cliente deshabilita el botón mientras espera la respuesta.

## Cliente

- Solo entrega partidas terminadas en game over y firmadas con un nickname. Las abandonadas no se envían; su registro caduca por `expiresAt`.
- Antes de enviar, guarda `{ gameId, scoreboardId, nickname, ticks, log }` en `localStorage`. Lo borra solo al recibir 200, 404, 410 o 422.
- Ante un error de red, 5xx o 429, reintenta con backoff exponencial y jitter (1 s, 2 s, 4 s… hasta 60 s) durante un máximo de 24 horas.
- Al abrir la app, reintenta las entregas pendientes de `localStorage`.

## Errores del servidor

Cualquier excepción no controlada responde 500 con `{ "status": "error" }`, sin stack traces, y se registra en CloudWatch con `gameId` o `scoreboardId` y un `requestId`.
