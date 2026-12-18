# Preparación manual de AWS

Lo que Terraform no gestiona. Se hace una sola vez, con un perfil de administrador (aquí, `Mario-Proyectos`) y en `us-east-2`, **antes** del merge que lo necesita.

## Rol del deploy (fase 3)

`deploy-trust.json` es la confianza del rol que usa GitHub Actions y `deploy-permissions.json`, sus permisos para el sitio.

## Backend (fase 4)

1. **Límite de los roles de las Lambdas.** El rol del deploy solo puede crear roles con este límite, así que no puede ampliar sus propios permisos.

   ```sh
   aws iam create-policy --policy-name yourtetris-lambda-boundary \
     --policy-document file://infra/bootstrap/lambda-boundary.json --profile Mario-Proyectos
   ```

2. **Permisos nuevos del rol del deploy.**

   ```sh
   aws iam put-role-policy --role-name yourtetris-deploy --policy-name deploy-api \
     --policy-document file://infra/bootstrap/deploy-permissions-api.json --profile Mario-Proyectos
   ```

3. **Cliente OAuth de Google.** En [Google Cloud Console](https://console.cloud.google.com/auth/clients), crea un cliente de tipo «Aplicación web»:

   - Origen autorizado: `https://yourtetris-723054832376.auth.us-east-2.amazoncognito.com`
   - URI de redirección: `https://yourtetris-723054832376.auth.us-east-2.amazoncognito.com/oauth2/idpresponse`
   - En la pantalla de consentimiento, usuarios externos y los scopes `openid`, `email` y `profile`. Publica la app: en modo de prueba solo entran los usuarios de la lista.

4. **Credenciales de Google en SSM.** No escribas el secreto en este archivo: el comando lo pide aparte.

   ```sh
   aws ssm put-parameter --region us-east-2 --type String \
     --name /yourtetris/google/client-id --value "<CLIENT_ID>" --profile Mario-Proyectos
   bash -c 'read -rsp "Secreto: " SECRET && aws ssm put-parameter --region us-east-2 \
     --type SecureString --name /yourtetris/google/client-secret --value "$SECRET" --profile Mario-Proyectos'
   ```

Después del primer deploy, confirma la suscripción a las alertas en el correo que envía AWS.

## Dominio propio (fase 5)

`tetris.mariozaldivar.com` se vincula en dos merges, porque CloudFront solo acepta el certificado cuando ACM ya lo emitió.

**Antes del primer merge:**

1. **Permisos de ACM del rol del deploy.**

   ```sh
   aws iam put-role-policy --role-name yourtetris-deploy --policy-name deploy-domain \
     --policy-document file://infra/bootstrap/deploy-permissions-domain.json --profile Mario-Proyectos
   ```

2. **CAA en Cloudflare.** Si `mariozaldivar.com` tiene registros CAA, agrega uno que permita a ACM emitir: `0 issue "amazon.com"`. Sin registros CAA no hace falta.

**Después del primer merge:**

3. **CNAME de validación.** Lee el registro con `terraform -chdir=infra output site_certificate_validation` (también aparece al final del `terraform apply` en el log del deploy) y créalo en Cloudflare como `CNAME`, con el proxy apagado (nube gris). No lo borres: ACM lo usa para renovar el certificado.
4. Espera a que el certificado pase a `ISSUED`:

   ```sh
   aws acm list-certificates --region us-east-1 --profile Mario-Proyectos \
     --query "CertificateSummaryList[?DomainName=='tetris.mariozaldivar.com'].Status"
   ```

**Antes del segundo merge**, que pone el dominio en CloudFront y en Cognito:

5. **CNAME del sitio.** En Cloudflare, `tetris` → `d14wtdeb7mbmal.cloudfront.net` (el output `distribution_id` identifica la distribución), con el proxy apagado. Tiene que existir antes del merge: el deploy comprueba el sitio en `https://tetris.mariozaldivar.com`. Hasta el merge, CloudFront responde 403 en ese nombre.

El dominio por defecto de CloudFront sigue respondiendo, y Cognito acepta las dos callbacks para que el login funcione desde un enlace viejo.
