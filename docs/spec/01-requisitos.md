# Requisitos funcionales

Cada requisito tiene un ID para referenciarlo en pruebas, commits y PRs.

## Jugador (sin cuenta)

| ID | Requisito |
| --- | --- |
| RF-01 | Al abrir `/s/<scoreboardId>`, en escritorio o en móvil, el jugador ve el tablero listo para jugar como primera pantalla, sin menús ni pasos intermedios, igual que en tetris.com/play. El nombre del scoreboard y un acceso a su top 100 se muestran sin estorbar el juego. Si el scoreboard no existe o fue borrado, ve un mensaje claro. |
| RF-02 | El cliente pide la semilla (`POST /api/scoreboards/{sid}/games`) en segundo plano mientras carga la página, para que la partida empiece con un solo toque o tecla. No se pide registro ni ningún dato antes de jugar. Si la semilla aún no llega al iniciar, el cliente espera con un indicador breve. |
| RF-03 | El juego implementa las reglas de la sección Motor de juego: SRS, 7-bag, hold, cola de 5 siguientes, ghost piece, lock delay, gravedad por nivel y scoring. |
| RF-04 | **Escritorio:** teclado configurable con DAS y ARR. Por defecto: ← → mover, ↓ soft drop, espacio hard drop, ↑ o X rotación horaria, Z antihoraria, C o Shift hold, Esc pausa. **Móvil** (gestos sobre el área de juego): deslizar a la izquierda o derecha mueve la pieza una columna por cada ancho de celda que recorre el dedo; un toque rota en sentido horario; deslizar hacia arriba hace hold; deslizar hacia abajo rápido hace hard drop; deslizar hacia abajo de forma corta y lenta activa el soft drop mientras el dedo siga apoyado, y se desactiva al soltar. Un botón en pantalla pausa la partida. Ambos esquemas son capas de input intercambiables que producen las mismas acciones del core. Los ajustes se guardan en `localStorage`. |
| RF-04b | Reconocimiento de gestos (valores por defecto, ajustables en la fase 5): el eje del gesto se fija tras 10 px de movimiento. Un toque es un contacto con menos de 10 px de movimiento y menos de 250 ms. Un deslizamiento hacia abajo con velocidad ≥ 1 px/ms es hard drop; por debajo de esa velocidad es soft drop. Un deslizamiento hacia arriba de al menos 40 px es hold. Cada gesto produce una sola acción, salvo el arrastre horizontal (un movimiento por celda) y el soft drop (activo mientras dura el contacto). En móvil no hay rotación antihoraria. |
| RF-05 | La pausa (manual, o al perder el foco de la pestaña) detiene la simulación y oculta el tablero. |
| RF-06 | El HUD muestra score, nivel, líneas, pieza en hold y cola de siguientes. |
| RF-07 | Al terminar la partida, el jugador escribe un nickname de 1 a 16 caracteres y la envía. El cliente recuerda el último nickname usado y lo propone la siguiente vez. Solo se envían partidas terminadas en game over y firmadas: una partida abandonada, o terminada sin firmar, nunca se envía. Una partida que termina porque la gravedad apiló las piezas, sin inputs del jugador, es válida si se firma. |
| RF-08 | Tras enviar, el jugador ve su score oficial y su posición en ese scoreboard, y puede volver a jugar con un toque o clic. |
| RF-09 | Si se pierde la conexión durante o después de la partida, el juego continúa. El cliente conserva la entrega en `localStorage` y la reintenta hasta que se acepte o caduque. |
| RF-10 | El cliente guarda en `localStorage` las partidas que el jugador envió desde ese navegador, para mostrarle sus resultados recientes por scoreboard. |
| RF-18 | Todo el flujo del jugador (jugar, pausar, escribir el nickname, enviar y ver el ranking) y el panel del creador funcionan por completo en móvil. Durante la partida, el tablero ocupa la pantalla y el teclado virtual solo aparece al escribir el nickname. |

## Creador (con cuenta)

| ID | Requisito |
| --- | --- |
| RF-11 | El creador inicia sesión con Google. No hay registro con correo y contraseña. |
| RF-12 | El creador crea un scoreboard con un nombre de 1 a 50 caracteres y recibe su enlace para copiar y compartir. |
| RF-13 | El creador ve la lista de sus scoreboards con nombre, fecha de creación, número de partidas y mejor score. |
| RF-14 | El creador puede renombrar un scoreboard, quitar entradas concretas del ranking y borrar el scoreboard completo. |
| RF-15 | Si el creador juega con la sesión iniciada, sus partidas se vinculan a su cuenta además de al nickname. |
| RF-16 | El creador ve su historial de partidas vinculadas (scoreboard, score, líneas, nivel, fecha) y su mejor score personal, en total y por scoreboard. |
| RF-17 | Un creador puede tener como máximo 20 scoreboards activos. |


# Requisitos no funcionales

| ID | Requisito |
| --- | --- |
| RNF-01 Costo | Con tráfico personal (cientos de partidas al día), el costo mensual se mantiene dentro de Always Free, sin contar el dominio. No se usan recursos con cobro por hora: nada de RDS, ElastiCache, EC2, NAT Gateway ni VPC. |
| RNF-02 Techo de costo | Ante un ataque, el gasto tiene un techo acotado por el throttling y por la concurrencia de Lambda (reservada, o el límite de la cuenta si la cuota no permite reservar), y AWS Budgets avisa al pasar de $1. |
| RNF-03 Determinismo | Con la misma semilla y el mismo log, el core produce el mismo estado final, bit por bit, en el navegador y en Node. |
| RNF-04 Tolerancia a la red | Ninguna falla de red interrumpe una partida en curso. |
| RNF-05 Latencia | `POST /api/scoreboards/{sid}/games` y `GET /api/scoreboards/{sid}` responden en p95 < 500 ms. `POST /api/games/{gameId}/submit` responde en p95 < 2 s para una partida de 30 minutos. |
| RNF-06 Rendimiento del cliente | El juego renderiza a 60 FPS estables en navegadores de escritorio modernos y en teléfonos de gama media de 2022 en adelante. La simulación corre a 60 ticks por segundo, independiente del refresco de la pantalla. |
| RNF-07 Seguridad | El servidor no confía en ningún dato del cliente salvo el log de inputs, el tick final y el nickname. El tick final se comprueba al re-jugar. Toda entrada se valida contra un esquema y tiene tamaño máximo. |
| RNF-08 Idempotencia | Reintentar cualquier petición de escritura es seguro y devuelve el mismo resultado. |
| RNF-09 Observabilidad | Logs estructurados en JSON en CloudWatch, con retención de 14 días, y métricas de partidas aceptadas y rechazadas por motivo. |
| RNF-10 Mantenibilidad | JavaScript vanilla con módulos ES en todo el monorepo y JSDoc en todas las funciones públicas. Lint y pruebas obligatorios en CI antes de cualquier deploy. |
| RNF-11 Navegadores | Últimas dos versiones de Chrome, Firefox y Safari en escritorio, y de Safari en iOS y Chrome en Android. El móvil es una plataforma de primera clase, no una versión reducida. |
| RNF-12 Inicio instantáneo | Desde abrir el enlace hasta poder jugar pasan menos de 2 s en una conexión 4G (LCP p75). El JavaScript inicial pesa menos de 150 KB comprimido, sin frameworks ni recursos externos que bloqueen el render. |
| RNF-13 Diseño móvil | Orientación vertical como prioridad en móvil. El tablero se escala para caber sin scroll y respeta las safe areas (notch). Durante la partida no hay zoom por doble toque o pellizco, rebote de scroll, selección de texto ni menú contextual. La latencia del toque a la acción es menor a un frame. |
