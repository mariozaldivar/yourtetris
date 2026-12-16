# Fase 4: backend, conexión y despliegue

El objetivo es el sistema completo de punta a punta. Se implementa la API real, se cambia `MockApi` por `HttpApi` sin tocar la UI y se despliega todo.

**Lee:** `docs/spec/04-arquitectura.md`, `05-api.md`, `06-modelo-de-datos.md`, `07-anti-cheat.md`, `08-concurrencia-e-idempotencia.md` y `09-infraestructura.md` (todo salvo WAF); de `01-requisitos.md`, RF-02, RF-08, RF-09, RF-11 a RF-17, RNF-01, RNF-02, RNF-05, RNF-07, RNF-08 y RNF-09.

**Pruebas:** API-01 a API-28 de [fase-1-pruebas.md](fase-1-pruebas.md), más E2E-04 y E2E-07.

**Orden interno**

1. **API pública:** `getScoreboard`, `startGame` y `submitGame` con todas las reglas anti-cheat, la escritura condicional y el reintento idempotente, contra DynamoDB Local. Se activan las pruebas de contrato de la fase 1 que les corresponden.
2. **Cuentas de creador:** Cognito con Google, JWT authorizer, la Lambda `creator` con todas las rutas `/api/me/*`, autenticación opcional en `startGame` y borrado en cascada. Se activan el resto de pruebas de contrato.
3. **Infraestructura:** Terraform para DynamoDB (tabla, índices y TTL), las cuatro Lambdas con sus roles, API Gateway, el comportamiento `/api/*` en CloudFront, Cognito y SSM. Incluye desde el inicio el throttling por ruta, la concurrencia reservada (si la cuota de la cuenta la permite sin costo), las métricas y la alarma de errores 5xx.
4. **Conexión:** `HttpApi` reemplaza a `MockApi` en el build que se despliega, y el login real con Google reemplaza la sesión simulada. `MockApi` se conserva solo para pruebas.

**Listo cuando:** ninguna prueba de contrato queda en `skip` y todas pasan, incluidas las de entregas simultáneas, propiedad y borrado en cascada; el e2e completo (un creador crea un scoreboard y un jugador anónimo juega y aparece en el ranking) pasa en CI; y el sistema está desplegado en producción, con el login de Google comprobado a mano.
