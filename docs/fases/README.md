# Fases de implementación

La implementación se divide en cinco fases. Cada una termina en un MVP que se puede probar por sí solo y se apoya en la anterior sin romper lo que ya funciona. El agente trabaja una fase por sesión y solo lee las secciones de esta especificación que su fase indica.

| Fase | MVP que se puede probar | Se despliega | Secciones de la especificación |
| --- | --- | --- | --- |
| 1. Concepto y tests | Repo con los documentos para el agente y la suite base de pruebas (tablas, escenarios pequeños y propiedades), en rojo | No | Resumen, Requisitos, Pruebas y criterios, Decisiones; contratos de Motor de juego y API |
| 2. game-logic | El motor pasa todas sus pruebas y es determinista en Node y en el navegador | No | Motor de juego, RNF-03 |
| 3. Frontend sin backend | El juego completo en el navegador, con una API simulada, publicado en CloudFront | Sí | Requisitos del jugador y del creador (UI), RNF del cliente, parte de Infraestructura |
| 4. Backend | El sistema completo: semillas reales, validación, rankings compartidos y cuentas de creador | Sí | API, Modelo de datos, Anti-cheat, Concurrencia, resto de Infraestructura |
| 5. Afinación y diseño | El producto terminado: todos los criterios de aceptación cumplidos y el diseño visual final | Sí | Pruebas y criterios de aceptación, WAF, diseño del frontend |

**Deploy:** hay un solo entorno y cada merge a `main` lo despliega, así que a `main` solo llega código totalmente funcional con la suite en verde. El trabajo de cada fase vive en `dev` hasta entonces. Las pruebas de fases futuras pueden estar en `main` solo si están marcadas como pendientes (`test.fails`, `skip` o `test.fixme`). Quitar esa marca al implementar lo que prueban no cuenta como editar la prueba.

**Infraestructura:** cada fase agrega a `infra/` solo los componentes que necesita.

Dos decisiones de este reparto conviene revisar:

- **Las protecciones de costo van en la fase 4, no en la 5.** El throttling, la concurrencia reservada y AWS Budgets se activan en cuanto el backend queda público; esperar a la fase 5 dejaría una ventana sin techo de costo. WAF y la prueba de carga sí quedan en la fase 5.
- **La fase 3 usa una API simulada.** El frontend habla con una interfaz `ApiClient`. En la fase 3 la implementa `MockApi` (semillas locales y rankings en `localStorage`); en la fase 4 se cambia por `HttpApi` sin tocar la UI.


## Archivos de cada fase

1. [Fase 1: concepto y tests](fase-1-concepto-y-tests.md)
2. [Fase 2: game-logic determinista](fase-2-game-logic.md)
3. [Fase 3: frontend desplegado, sin backend](fase-3-frontend-sin-backend.md)
4. [Fase 4: backend, conexión y despliegue](fase-4-backend.md)
5. [Fase 5: afinación, integración total y diseño](fase-5-afinacion-y-diseno.md)
