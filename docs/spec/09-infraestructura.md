# Infraestructura, CI/CD y control de costos

Toda la infraestructura se define en Terraform, en `infra/`. La cuenta, la región, el backend del estado y los nombres y etiquetas de los recursos son los que define el repositorio: si este documento y `infra/` difieren en eso, gana `infra/`. Esto no incluye los límites de seguridad y costo de este documento (throttling, concurrencia, permisos, caché), que sí son obligatorios.

## Entorno único

Hay un solo entorno, producción, que corresponde al environment `production` de GitHub. Cada merge a `main` lo despliega directamente, sin promoción ni aprobación manual. Por eso a `main` solo se mergea código totalmente funcional; el desarrollo ocurre en la rama `dev`.

La infraestructura se escribe de forma incremental: cada fase agrega a `infra/` solo los componentes que la aplicación ya necesita.

## Recursos

- **Cognito:** user pool en el plan Essentials con Google como único proveedor de identidad y login administrado en un dominio de Cognito. El app client es público (sin secreto), con authorization code + PKCE y los scopes `openid`, `email` y `profile`. La callback es `https://<dominio>/auth/callback`. El secreto del cliente de Google vive en SSM Parameter Store (SecureString) y Terraform lo lee de ahí.
- **Tokens en el cliente:** el access token se guarda solo en memoria; el refresh token, en `localStorage`. La CSP estricta reduce el riesgo de XSS.
- **S3:** bucket privado para el sitio, accesible solo desde CloudFront con Origin Access Control.
- **CloudFront:** una distribución con estos comportamientos:
  - `/api/scoreboards/*`: hacia API Gateway; cachea los `GET` según `Cache-Control` (15 s).
  - `/api/*`: hacia API Gateway, sin caché y reenviando el header `Authorization`.
  - `/*`: hacia S3. Una CloudFront Function reescribe a `/index.html` toda ruta sin extensión (`/s/<id>`, `/me`, `/auth/callback`), así los 404 reales de la API no se convierten en la SPA.
  - Headers de seguridad: HSTS, `X-Content-Type-Options` y `Referrer-Policy` con la política administrada `SecurityHeadersPolicy`, y una CSP estricta (permitiendo el dominio de Cognito para el login) con una CloudFront Function.
  - **Plan Free de CloudFront** ($0 al mes, sin cobro por excedente), en vez de pago por uso. Incluye 1 millón de peticiones y 100 GB al mes; si se superan de forma sostenida, AWS puede reducir el rendimiento. Admite como máximo 5 comportamientos y 5 reglas de WAF, y solo políticas administradas de caché, de origen y de headers. Exige un web ACL asociado.
- **AWS WAF** sobre CloudFront: regla rate-based de 300 peticiones por IP cada 5 minutos para `/api/*`, y el grupo de reglas administrado común de AWS. Su costo está incluido en el plan Free. El grupo común ya está activo; la regla por IP llega con el backend. Ese grupo bloquea cuerpos de más de 8 KB, así que la ruta de entrega necesita una excepción.
- **API Gateway HTTP API:** JWT authorizer de Cognito en `/api/me/*`. Throttling por ruta: `POST /games` 20 rps (burst 40), `POST /submit` 10 rps (burst 20), `GET /scoreboards/{sid}` 20 rps (burst 40) y `/api/me/*` 5 rps (burst 10).
- **Lambdas** (Node.js, arm64):

  | Lambda | Rutas | Memoria / timeout | Concurrencia reservada | Permisos en DynamoDB |
  | --- | --- | --- | --- | --- |
  | `getScoreboard` | `GET /api/scoreboards/{sid}` | 256 MB / 3 s | 3 | `GetItem`; `Query` en `ranking` |
  | `startGame` | `POST /api/scoreboards/{sid}/games` | 256 MB / 3 s | 3 | `GetItem`, `PutItem` |
  | `submitGame` | `POST /api/games/{gameId}/submit` | 512 MB / 10 s | 5 | `GetItem`, `UpdateItem`; `Query` en `ranking` |
  | `creator` | `/api/me/*` | 256 MB / 30 s | 2 | `GetItem`, `PutItem`, `UpdateItem`, `DeleteItem`, `BatchWriteItem`; `Query` en ambos índices |
- **CloudWatch:** logs en JSON con retención de 14 días, métricas con Embedded Metric Format (`GamesStarted`, `GamesAccepted`, `GamesRejected` por `reason`, `ScoreboardsCreated`) y una alarma por errores 5xx.
- **Concurrencia de Lambda:** la regla principal es que el diseño no aumente el costo. La concurrencia reservada no cuesta, y los valores de la tabla son el objetivo. Si la cuota de la cuenta no permite reservarlos, se despliega sin reserva y el techo lo ponen el límite de concurrencia de la cuenta y el throttling de API Gateway. No se usa concurrencia aprovisionada, que sí tiene costo.
- **AWS Budgets:** alerta por correo al pasar de $1 de gasto real en el mes y al pronosticar más de $5.

**Costo esperado:** S3, CloudFront, Lambda y DynamoDB se mantienen dentro de Always Free a esta escala. Cognito también: el nivel gratuito de los planes Lite y Essentials cubre 10,000 usuarios activos al mes con inicio de sesión social, y solo los creadores cuentan, porque los jugadores no inician sesión. WAF está incluido en el plan Free de CloudFront.

## Pipeline de GitHub Actions

1. **En cada PR a `main`** (`ci.yml`): instalación con pnpm, lint, pruebas unitarias y de integración (con DynamoDB Local), build, e2e con Playwright contra el entorno local y validación de Terraform (`fmt`, `init -backend=false` y `validate`). Este workflow no tiene credenciales de AWS.
2. **En cada merge a `main`** (`deploy.yml`): se repite todo lo anterior y, solo si pasa, se ejecutan `terraform apply`, el deploy del sitio a S3 con invalidación de CloudFront y una comprobación básica de que el sitio y la API responden.

Si la suite falla, no hay merge ni deploy. Lo primero lo garantiza un ruleset de GitHub sobre `main` que exige PR y los checks de `ci.yml`; lo segundo, que el job de deploy depende de `ci`.

**Entorno local de e2e:** el build del sitio y los handlers de la API servidos localmente, con DynamoDB Local. Antes de que exista el backend se usa `MockApi`. La sesión de creador usa un JWT firmado con una llave de prueba generada en cada ejecución; esa verificación alternativa vive solo en el servidor de pruebas y nunca se empaqueta en las Lambdas. El login real con Google se comprueba a mano en producción.

La autenticación hacia AWS es por OIDC, con un rol limitado al repositorio y al environment `production`.
