# Stack y estructura del repositorio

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
├─ infra/           # Terraform de un único entorno; crece con cada fase
├─ fixtures/        # logs de partidas grabadas para pruebas de determinismo
├─ .github/workflows/
└─ pnpm-workspace.yaml   # workspaces: packages/* y apps/*
```

Reglas de dependencias: `packages/game-logic` no importa nada de `apps/`, no tiene dependencias en runtime y no usa APIs del navegador ni de Node. `apps/web` y `apps/api` dependen de `game-logic`, pero nunca una app de la otra. El contrato de la API que comparten las dos apps (nombres de acciones, límites, códigos de rechazo y la forma de requests y responses documentada con JSDoc) vive en `packages/game-logic/src/protocol.js`, sin dependencias. Los esquemas zod que validan las peticiones se construyen a partir de esas constantes y viven solo en `apps/api`.
