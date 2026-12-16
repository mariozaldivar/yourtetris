# Pruebas y criterios de aceptación

## Estrategia de pruebas

| Nivel | Qué cubre | Herramienta |
| --- | --- | --- |
| Unitarias del core | Cada regla: kicks de SRS por pieza y orientación, 7-bag, hold, lock delay y sus reinicios, T-spin, puntuación, back-to-back, combo y fin de partida | Vitest |
| Partidas completas del core | Las partidas de `fixtures/games/` dan los puntos de control y el resultado grabados | Vitest |
| Determinismo entre entornos | Los fixtures de `fixtures/` (logs grabados con su resultado esperado) dan el mismo resultado en Node y en el navegador | Vitest y Playwright |
| Integración de la API | Handlers contra DynamoDB Local: todos los códigos de respuesta, entregas simultáneas, reintento idempotente, propiedad de scoreboards, límite de 20 y borrado en cascada | Vitest y DynamoDB Local |
| End to end | Un creador crea un scoreboard; un jugador sin sesión abre el enlace, juega una partida corta con inputs automatizados, la entrega y la ve en el ranking | Playwright contra el entorno local de e2e (ver `09-infraestructura.md`), antes de cada merge a `main` |

Las pruebas de cada fase se discuten con Mario antes de escribirse.

Cobertura mínima del paquete `game-logic`: 90% de líneas y ramas.

## Criterios de aceptación

- [ ] **CA-01:** Un creador inicia sesión con Google, crea un scoreboard y copia su enlace.
- [ ] **CA-02:** Un jugador sin cuenta abre el enlace en otro navegador, juega, firma con un nickname y aparece en el ranking de ese scoreboard, y solo en ese.
- [ ] **CA-03:** El creador renombra el scoreboard, quita una entrada y lo borra; después de borrarlo, el enlace muestra que no existe y las entregas pendientes reciben 404.
- [ ] **CA-04:** Un usuario no puede ver, modificar ni borrar scoreboards de otro: recibe 404.
- [ ] **CA-05:** El creador ve su historial y sus mejores scores de las partidas que jugó con sesión iniciada.
- [ ] **CA-06:** Un log grabado en el navegador y re-jugado en Lambda produce exactamente el mismo score en todos los fixtures.
- [ ] **CA-07:** Un score alterado en el cliente no cambia el score guardado.
- [ ] **CA-08:** Un log con una acción que el jugador no podría realizar en ese estado, como un segundo hold con la misma pieza, se rechaza con 422 `ILLEGAL_ACTION`.
- [ ] **CA-09:** Un log mal formado, o cuyo game over ocurre antes del tick final entregado, se rechaza con 422 `INVALID_LOG`.
- [ ] **CA-10:** Una partida que termina por gravedad, sin inputs después de la última acción, se acepta al firmarla.
- [ ] **CA-11:** Una partida que no llega al game over en su tick final se rechaza con 422 `NOT_GAME_OVER`, y el cliente nunca envía partidas abandonadas o sin firmar.
- [ ] **CA-12:** Una partida simulada al doble de velocidad se rechaza con 422 `TOO_FAST`.
- [ ] **CA-13:** Una partida entregada después de 24 horas se rechaza con 410.
- [ ] **CA-14:** Dos entregas simultáneas de la misma partida producen una sola entrada, y ambas reciben 200 con el mismo resultado.
- [ ] **CA-15:** Cortar la red a mitad de partida no la interrumpe, y la entrega se completa al volver la conexión.
- [ ] **CA-16:** Con 1,000 peticiones por segundo contra `/api/*` durante un minuto, la concurrencia de Lambda nunca supera la reservada o, si la cuenta no permite reservar, el límite de la cuenta.
- [ ] **CA-17:** El costo de producción en su primer mes completo es de $0, sin contar el dominio.
- [ ] **CA-18:** Un PR cuya suite falla no se puede mergear a `main` ni desplegar.
- [ ] **CA-19:** Ningún secreto ni llave de AWS está en el repositorio ni en las variables de GitHub.
- [ ] **CA-20:** En un teléfono (Safari en iOS y Chrome en Android), abrir el enlace muestra el tablero listo en menos de 2 s en 4G, y una partida completa se juega y se entrega solo con controles táctiles, sin zoom ni scroll accidental.
