# YourTetris

YourTetris es un Tetris web donde un creador (con cuenta de Google) crea scoreboards y los comparte por enlace. Quien abre `/s/<scoreboardId>` juega al instante, sin cuenta, en escritorio o móvil, y al terminar firma su score con un nickname. El juego corre 100% en el cliente; el servidor emite una semilla al iniciar y, al entregar, re-juega el log de inputs con el mismo motor para validar y calcular el score oficial. Todo es serverless en AWS con costo objetivo de ~$0.

## Cómo trabajar en este repo

- Se implementa **una fase a la vez**. Antes de empezar, lee `docs/fases/README.md` y el archivo de la fase actual en `docs/fases/`. Lee solo los archivos de `docs/spec/` que esa fase indica en su línea **Lee**.
- La especificación en `docs/spec/` es la fuente de verdad. Si el código y la especificación no coinciden, gana la especificación. Si crees que la especificación está mal, dilo; no la cambies por tu cuenta.
- Cita en cada commit y PR los IDs que implementa o prueba (`RF-07`, `RNF-03`, criterios de aceptación). Cada prueba lleva en su nombre el ID que cubre.
- Hay un solo entorno y cada merge a `main` lo despliega: a `main` solo llega código totalmente funcional con la suite en verde. Se trabaja en `dev`.
- Las pruebas de una fase se discuten con Mario antes de escribirlas.
- En nombres, etiquetas y organización de recursos de AWS, `infra/` manda sobre la especificación. Cada fase agrega solo los componentes que necesita.
- Una fase no está terminada hasta que se cumple su **Listo cuando**.

## Reglas no negociables

1. **JavaScript vanilla** con módulos ES en todo el monorepo. Nada de TypeScript. JSDoc en todas las funciones públicas.
2. **Estructura:** `packages/game-logic` (único paquete compartido), `apps/web` y `apps/api`. `game-logic` no importa nada de `apps/` y no tiene dependencias en runtime. `apps/web` y `apps/api` nunca se importan entre sí.
3. **Determinismo de `game-logic`:** el tiempo son ticks enteros (60 por segundo); aritmética entera y punto fijo; PRNG mulberry32 con semilla uint32. Prohibido usar `Math.random`, `Math.pow`, funciones trascendentes, `Date.now`, `performance.now` o cualquier API del navegador o de Node. ESLint lo hace cumplir.
4. **El servidor nunca confía en el cliente:** la semilla la emite el servidor, el score lo calcula el servidor al re-jugar, y el cliente solo envía el log de inputs, el tick final y el nickname.
5. **La entrega de una partida** primero hace todo el trabajo sin efectos secundarios y termina en un único `UpdateItem` condicional (`status = open AND expiresAt > ahora`). Sin locks, estados intermedios ni transacciones. Los reintentos devuelven el resultado ya guardado.
6. **El TTL de DynamoDB solo limpia:** el código siempre compara `expiresAt` contra la hora actual.
7. **Costo ~$0:** nada de RDS, ElastiCache, EC2, NAT Gateway ni VPC. Toda ruta tiene throttling y toda Lambda tiene concurrencia reservada, salvo que la cuota de la cuenta no lo permita.
8. **El móvil es de primera clase:** el enlace abre directamente el tablero listo para jugar, con controles táctiles intercambiables.
9. **Las pruebas de una fase anterior no se editan** para hacerlas pasar. Si una prueba parece incorrecta, se señala y Mario decide.
10. **Cuándo preguntar:** si algo no está cubierto por la especificación y afecta el protocolo, el modelo de datos, la seguridad o el costo, pregunta antes de implementar. Para cualquier otra cosa, decide, documéntalo en el PR y en `docs/spec/11-decisiones.md`, y sigue.

## Índice de la especificación

| Archivo                                       | Contenido                                                  |
| --------------------------------------------- | ---------------------------------------------------------- |
| `docs/spec/00-resumen.md`                     | Concepto, alcance y fuera de alcance                       |
| `docs/spec/01-requisitos.md`                  | Requisitos funcionales (RF) y no funcionales (RNF) con IDs |
| `docs/spec/02-stack-y-repositorio.md`         | Stack, estructura del monorepo y reglas de dependencias    |
| `docs/spec/03-game-logic.md`                  | Reglas del juego, determinismo, log y API del motor        |
| `docs/spec/04-arquitectura.md`                | Componentes en AWS y cómo se conectan                      |
| `docs/spec/05-api.md`                         | Contratos de todas las rutas                               |
| `docs/spec/06-modelo-de-datos.md`             | Tabla de DynamoDB, índices y operaciones                   |
| `docs/spec/07-anti-cheat.md`                  | Reglas de validación de una partida                        |
| `docs/spec/08-concurrencia-e-idempotencia.md` | Escritura condicional, reintentos y errores                |
| `docs/spec/09-infraestructura.md`             | Terraform, Cognito, CloudFront, Lambdas, CI/CD y costos    |
| `docs/spec/10-pruebas-y-aceptacion.md`        | Estrategia de pruebas y criterios de aceptación            |
| `docs/spec/11-decisiones.md`                  | Decisiones por defecto y preguntas abiertas                |
| `docs/srs-pruebas.md`                         | Tablas, API y pruebas del sistema de rotación (SRS)        |
| `docs/fases/`                                 | Las cinco fases de implementación                          |
