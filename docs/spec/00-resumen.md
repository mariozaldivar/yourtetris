# Resumen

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
