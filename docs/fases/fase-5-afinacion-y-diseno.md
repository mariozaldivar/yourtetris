# Fase 5: afinación, integración total y diseño

El objetivo es cerrar el producto: cumplir y verificar todos los criterios de aceptación, terminar el endurecimiento y darle al frontend su diseño visual final.

**Lee:** `docs/spec/10-pruebas-y-aceptacion.md`, la parte de WAF de `09-infraestructura.md` y `11-decisiones.md`.

**Entregables**

- **Integración total:** todos los e2e de criterios de aceptación activos (ningún `test.fixme`) y pasando en CI, en escritorio y con emulación móvil, más una ronda manual en un iPhone y un Android reales.
- **Endurecimiento:** WAF si se resolvió su costo, la prueba de carga de 1,000 peticiones por segundo, y la revisión del costo del primer mes completo en producción.
- **Afinación:** ajustar la tolerancia de la regla de aceleración con datos reales de producción, y medir y optimizar el LCP y el tamaño del bundle.
- **Diseño del frontend:** identidad visual, paleta y tipografía, animaciones de línea limpiada y de fin de partida, estados vacíos y de error, accesibilidad básica (contraste y foco visible). El diseño no cambia la lógica ni los flujos: solo la presentación.
- **Revisión independiente:** una sesión distinta a la que implementó recorre cada sección de `docs/spec/` contra el código y lista las discrepancias.

**Listo cuando:** todos los criterios de aceptación están marcados con su prueba en verde, la revisión independiente no deja discrepancias abiertas y Mario aprueba el diseño final en producción.
