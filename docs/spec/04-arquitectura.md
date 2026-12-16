# Arquitectura

Una sola distribución de CloudFront sirve el sitio desde S3 y enruta `/api/*` a API Gateway, que reparte entre cuatro Lambdas y una tabla de DynamoDB. Cognito solo participa cuando un creador inicia sesión; los jugadores nunca pasan por él. No hay VPC, servidores encendidos ni recursos con cobro por hora.

```
Navegador ──▶ CloudFront (+ WAF) ──/*──────▶ S3 (sitio estático)
                     │
                     └──/api/*──▶ API Gateway ──▶ 4 Lambdas ──▶ DynamoDB
                                  (JWT en /api/me/*)              (tabla main, 2 GSI, TTL)
                                        ▲
                                        │ valida JWT
Navegador ──(solo creadores: login con Google)──▶ Cognito

packages/game-logic ◀── importado por apps/web (jugar) y por la Lambda submitGame (re-jugar y validar)
```

El core compartido es la pieza central: el navegador lo usa para jugar y la Lambda `submitGame` para re-jugar y validar cada partida.
