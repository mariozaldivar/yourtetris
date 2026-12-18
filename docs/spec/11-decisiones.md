# Decisiones y preguntas abiertas

## Decisiones tomadas por defecto

Estas decisiones están fijadas para que el agente no se bloquee. Cualquiera se puede cambiar antes de empezar la fase que la usa.

| Decisión | Valor por defecto | Alternativa |
| --- | --- | --- |
| Entradas por jugador en un ranking | Cada partida es una entrada; un nickname puede aparecer varias veces | Mostrar solo el mejor score por nickname |
| Historial de jugadores anónimos | Solo local, en `localStorage` del navegador | Ninguna; no hay cuentas de jugador |
| Rotar el enlace de un scoreboard | No existe; el creador borra y crea otro | Endpoint para regenerar el UUID conservando el ranking |
| Límite de scoreboards por creador | 20 activos | Otro valor |
| Modo práctica sin scoreboard | No existe; siempre se juega desde un enlace | Modo libre sin entrega |
| Caducidad de una partida | 24 horas | Otro valor en `expiresAt` |
| Tolerancia de la regla de aceleración | 2% + 2 s | Ajustar con datos reales de producción |
| Entrega de partidas a medias | El cliente no las envía y el servidor las rechaza (`NOT_GAME_OVER`) | Permitir abandonar y registrar el score parcial |
| Logs de partidas | No se guardan tras validar | Guardarlos comprimidos en S3 para análisis futuro |
| PRNG | mulberry32 | Cualquier PRNG entero de 32 bits documentado |
| PITR de DynamoDB | Desactivado (tiene costo) | Activarlo si los rankings se vuelven valiosos |
| Dominio | `tetris.mariozaldivar.com`. Terraform gestiona el certificado ACM (us-east-1, validación por DNS) y el alternate domain name de CloudFront; los registros DNS se crean a mano en Cloudflare, con el proxy apagado, para no guardar en el CI un token con acceso a la zona del homelab. Se vincula en dos merges: primero el certificado y, ya emitido, CloudFront y Cognito | Registros DNS con el provider de Cloudflare en Terraform |
| Entornos y deploy | Un solo entorno; cada merge a `main` despliega directamente si la suite pasa | Entornos `dev` y `prod` con promoción manual |
| Nombres y etiquetas de recursos | Los que define `infra/` | Convención fijada en la especificación |
| Tick final | El cliente envía `ticks` y el re-juego exige que el game over ocurra exactamente ahí | Simular sin límite tras la última acción, que haría inalcanzable `NOT_GAME_OVER` |
| Acciones ilegales en el motor | `filterLegal` en `game-logic`, compartida por el cliente y `replay()` | Que cada lado implemente su propia comprobación |
| Cuerpo de la entrega | Esquema estricto: los campos adicionales se rechazan | Ignorar los campos adicionales |
| Concurrencia de Lambda | Reservada si la cuota de la cuenta lo permite, siempre sin costo | Concurrencia aprovisionada (tiene costo) |
| Reglas D1 a D7 del motor (gravedad, T-spin mini, combo, back-to-back, nivel y lock delay) | Las recomendadas en `docs/fases/fase-1-pruebas.md`, descritas en `03-game-logic.md`. Adoptadas al cerrar la fase 2 | Cambiarlas antes de publicar; después invalidarían los scores guardados |
| Dificultad después del nivel 20 | Niveles 21 a 29: el lock delay baja 2 ticks por nivel, hasta 12, y los puntos se siguen multiplicando por 20. El mínimo supera el DAS por defecto de 10 ticks, para que la pieza se pueda deslizar. Aprobada por Mario en la fase 5 | Dejar la dificultad fija desde el nivel 20, que premia la resistencia |
| Lock delay al caer | Solo lo reinicia una fila nueva para esa pieza | Reiniciarlo en cada caída, que permitiría alargar la partida sin fin subiendo la pieza con kicks |
| Pruebas con entradas aleatorias | No se usan: cada prueba compara con una salida fija | Propiedades con fast-check |
| Grabar partidas manuales | En el juego real con `pnpm dev`: al terminar, un botón la guarda en `fixtures/games/`. No existe en el build | Solo el harness, que muestra el tablero como texto |
| Letras del nickname (D8) | Cualquier letra o número Unicode, con acentos y ñ; sin emojis. El cliente lo normaliza a NFC | Solo ASCII |
| Repetición de teclas | DAS de 10 ticks (167 ms) y ARR de 2 ticks (33 ms), ajustables | Otros valores; afectan solo al cliente |
| Gesto de bajar | Si se desliza a 1 px/ms o más dentro de los primeros 150 ms es hard drop, aunque empiece lento; después es soft drop | Decidir solo con los primeros 10 px |
| Pieza fantasma | Se muestra dónde caería la pieza | No mostrarla |
| Fallos simulados | `?mock=<fallo>` afecta a la entrega y `?mock=<método>:<fallo>` a otro método; desaparecen con `MockApi` en la fase 4 | Ninguna |
| Firma de la partida | El botón de enviar se activa 600 ms después del game over, para que las teclas de juego no envíen el formulario | Activarlo de inmediato |
| Assets de versiones anteriores | Se conservan en S3: una pestaña abierta durante un deploy todavía los puede pedir | Borrarlos en cada deploy |
| Correo de AWS Budgets | Secreto `BUDGET_EMAIL` del environment `production`; sin él, el deploy falla | Escribirlo en el repositorio, que es público |
| Rol del deploy | Se crea a mano con las políticas de `infra/bootstrap/`; cada fase agrega ahí los permisos que necesita. No puede borrar el bucket ni la distribución | Gestionarlo con el mismo Terraform, que le permitiría ampliar sus propios permisos |
| CSP | Un solo archivo, `infra/csp.txt`, que usan una CloudFront Function y el servidor de los e2e | Una política de headers propia, que el plan Free no admite |
| Precio de CloudFront | Plan Free, gestionado con Terraform. El rol del deploy no puede aprobar ni cambiar a un plan de pago | Pago por uso, que cobra los excedentes |
| Caché del ranking | 15 s en CloudFront (`s-maxage`) y ninguno en el navegador, con `CachingOptimized` | `UseOriginCacheControlHeaders`, que reenvía `Host` y API Gateway lo rechaza |
| Excepción de WAF para la entrega | La regla de cuerpos de más de 8 KB solo cuenta, en todas las rutas; la API limita cada cuerpo | Una regla aparte que bloquee las demás rutas |
| Límite de WAF por IP | 300 peticiones cada 5 minutos en todo el sitio, no solo en `/api/*`: el plan Free rechaza las condiciones por ruta | Plan Pro, de pago |
| Reserva de concurrencia | Terraform lee la cuota de la cuenta y reserva solo si alcanza | Una variable que hay que mantener a mano |
| Permisos de las Lambdas | Sus roles llevan un límite creado a mano, sin el cual el rol del deploy no los puede crear | Dejar que el deploy cree cualquier rol, con lo que ampliaría sus permisos |
| Alarma de errores 5xx | Avisa por correo con SNS, al mismo correo del presupuesto | Alarma sin aviso |
| Demo en producción | No existe: sin `MockApi`, `/s/demo` da «Scoreboard no encontrado» y el inicio no la enlaza | Un scoreboard de demostración con un enlace fijo |
| Diseño visual | Juego en blanco y gris claro. Menús, diálogos y ranking con estética arcade: fondo `#14161c`, amarillo `#ffd23f` y los colores de las piezas aclarados; el ranking va enmarcado con tiras de bloques. Fuentes Pixelify Sans y Jersey 10 (para cifras), solo el subconjunto latino (25 KB), servidas desde el sitio con `font-src 'self'` en la CSP. Los avisos del tablero conservan el azul. Elegido por Mario en la fase 5 entre varias maquetas | Fuentes del sistema y menús azules, sin descargar fuentes |
| Pantalla de juego | Nada sobre el tablero, que queda centrado en vertical. A la izquierda, la pieza guardada, los datos de la partida y los iconos de pausa, sonido y controles; a la derecha, las siguientes. Los gestos valen en toda la pantalla de juego | Una barra superior con botones |
| Puntajes durante el juego | En pantallas anchas, siempre a la derecha del tablero. En el teléfono, los 5 mejores antes de empezar y la tabla completa debajo del tablero, desplazable salvo mientras se juega. Incluye la partida en curso en el lugar que ocuparía, una frase que explica el juego, el top 100 y el enlace para crear un marcador, que abre otra pestaña para no perder la partida | Solo el diálogo del top 100 |
| Sonido | Efectos sintetizados con Web Audio, sin archivos que descargar. Activado por defecto, con un botón para quitarlo que se recuerda en el navegador | Archivos de audio, con `media-src` en la CSP |
| Avisos de limpieza | `step()` expone `lastLock` (filas, T-spin, puntos, combo y back-to-back) para que la interfaz anime; ninguna regla lo usa ni llega al servidor | Deducirlo en la interfaz comparando tableros |
| API en desarrollo | `pnpm dev` usa `MockApi`; los e2e usan la API real con DynamoDB Local (necesita Java 17) y un sustituto de Cognito | Docker |

## Preguntas abiertas

- [x] **Costo de WAF:** resuelto. La distribución usa el plan Free de CloudFront, que incluye WAF.
- [ ] **Partidas manuales pendientes de la fase 3:** hay 2 de las 5 y son cortas. Mario decidió seguir con la fase 4 y grabar el resto después.
- [x] **Moderación de nicknames:** resuelto por Mario en la fase 5. El cliente rechaza las firmas con insultos o malas palabras usando una lista corta de expresiones regulares (`apps/web/src/profanity.js`), tolerante a acentos, números en lugar de letras, letras repetidas y separadores. Es solo una barrera en el cliente: el servidor no filtra, y si alguien la salta, el creador quita la entrada. Los nombres de scoreboard no se filtran.
- [ ] **Filtro de firmas más estricto (pendiente):** reemplazar la lista corta del cliente por un sistema más estricto, validado también en el servidor, y decidir si se filtran los nombres de scoreboard. Marcado con `test.todo` en `apps/web/test/profanity.test.js`.

## Regla para el agente

Si algo no está cubierto por este documento y la decisión afecta el protocolo, el modelo de datos, la seguridad o el costo, el agente pregunta antes de implementar. Para cualquier otra cosa, decide, lo documenta en el PR y sigue.
