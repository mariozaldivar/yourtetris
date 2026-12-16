# Fase 3: frontend desplegado, sin backend

El objetivo es el juego completo en el navegador, en escritorio y móvil, publicado en CloudFront desde S3. Todas las llamadas a la API pasan por `ApiClient`, que en esta fase implementa `MockApi`.

**Lee:** `docs/spec/00-resumen.md`; de `01-requisitos.md`, RF-01 a RF-10, RF-18, la parte de interfaz de RF-12 a RF-16, RNF-04, RNF-06, RNF-11, RNF-12 y RNF-13; de `09-infraestructura.md`, solo S3, CloudFront y el pipeline.

**Pruebas:** WEB-01 a WEB-23 y los e2e de [fase-1-pruebas.md](fase-1-pruebas.md), salvo E2E-04 y E2E-07, que necesitan el backend.

**Entregables**

- `apps/web`: render en Canvas, input de teclado con DAS y ARR, capa táctil intercambiable, layout móvil, HUD, pausa, ajustes, pantalla de nickname, pantalla de ranking, reintentos de entrega con `localStorage` y las pantallas del creador (mis scoreboards e historial).
- `MockApi`: implementa todo el contrato de la API en el navegador. Genera semillas locales, guarda rankings en `localStorage`, simula una sesión de creador y puede inyectar fallos de red y códigos de error (por ejemplo con `?mock=offline` o `?mock=410`) para probar RF-09.
- Un scoreboard de demostración accesible en `/s/demo`.
- **Partidas jugadas a mano** (pendiente de la fase 2): Mario juega al menos 5 partidas largas, que se guardan en `fixtures/games/` con `origin: "manual"`. Sirven como pruebas de regresión y para evaluar si la gravedad, el lock delay, DAS y ARR se sienten bien. Se pueden grabar con `pnpm harness`.
- Terraform (se suma a lo que ya hay en `infra/`): bucket S3 privado, CloudFront con Origin Access Control, la CloudFront Function que reescribe rutas de la SPA, los headers de seguridad (HSTS y CSP), el plan Free de CloudFront con su web ACL, y AWS Budgets. El rol de OIDC es el que `deploy.yml` ya recibe en `AWS_ROLE_ARN`.
- Pipeline: deploy automático en cada merge a `main`, solo si la suite pasa.

**Dominio:** el sitio usa el dominio por defecto de la distribución (`dxxxxxxxx.cloudfront.net`), que Terraform expone como output. Las callbacks de Cognito y del cliente OAuth de Google se construyen a partir de ese output.

**Listo cuando:** `/s/demo` se abre en un teléfono y en escritorio, el juego empieza con un toque o tecla, se completa una partida y aparece en el ranking simulado; el LCP es < 2 s en 4G; las pruebas unitarias de `apps/web` pasan, los e2e del jugador pasan contra `MockApi` en CI, y las 5 partidas manuales están en `fixtures/games/`.
