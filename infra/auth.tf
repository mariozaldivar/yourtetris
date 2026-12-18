# Solo los creadores inician sesión, y solo con Google.

locals {
  # infra/csp.txt permite este mismo dominio.
  auth_domain = "yourtetris-${data.aws_caller_identity.current.account_id}"
  auth_url    = "https://${aws_cognito_user_pool_domain.main.domain}.auth.us-east-2.amazoncognito.com"
  site_url    = "https://${local.site_domain}"
  # El dominio por defecto de CloudFront sigue respondiendo: así funciona el login desde un
  # enlace viejo.
  default_site_url = "https://${aws_cloudfront_distribution.site.domain_name}"
}

# Se crean a mano (infra/bootstrap/README.md).
data "aws_ssm_parameter" "google_client_id" {
  name = "/yourtetris/google/client-id"
}

data "aws_ssm_parameter" "google_client_secret" {
  name = "/yourtetris/google/client-secret"
}

resource "aws_cognito_user_pool" "main" {
  name                = "yourtetris"
  user_pool_tier      = "ESSENTIALS"
  deletion_protection = "ACTIVE"

  # Sin registro con correo y contraseña (RF-11).
  admin_create_user_config {
    allow_admin_create_user_only = true
  }
}

resource "aws_cognito_user_pool_domain" "main" {
  domain                = local.auth_domain
  user_pool_id          = aws_cognito_user_pool.main.id
  managed_login_version = 2
}

resource "aws_cognito_identity_provider" "google" {
  user_pool_id  = aws_cognito_user_pool.main.id
  provider_name = "Google"
  provider_type = "Google"

  # Las URL las completa Cognito; se declaran para que no aparezcan como cambios.
  provider_details = {
    client_id                     = data.aws_ssm_parameter.google_client_id.value
    client_secret                 = data.aws_ssm_parameter.google_client_secret.value
    authorize_scopes              = "openid email profile"
    attributes_url                = "https://people.googleapis.com/v1/people/me?personFields="
    attributes_url_add_attributes = "true"
    authorize_url                 = "https://accounts.google.com/o/oauth2/v2/auth"
    oidc_issuer                   = "https://accounts.google.com"
    token_request_method          = "POST"
    token_url                     = "https://www.googleapis.com/oauth2/v4/token"
  }

  attribute_mapping = {
    username = "sub"
    email    = "email"
    name     = "name"
  }
}

# Cliente público: sin secreto, con authorization code y PKCE.
resource "aws_cognito_user_pool_client" "web" {
  name         = "yourtetris-web"
  user_pool_id = aws_cognito_user_pool.main.id

  generate_secret                      = false
  supported_identity_providers         = [aws_cognito_identity_provider.google.provider_name]
  allowed_oauth_flows_user_pool_client = true
  allowed_oauth_flows                  = ["code"]
  allowed_oauth_scopes                 = ["openid", "email", "profile"]
  callback_urls                        = ["${local.site_url}/auth/callback", "${local.default_site_url}/auth/callback"]
  logout_urls                          = ["${local.site_url}/me", "${local.default_site_url}/me"]
  explicit_auth_flows                  = ["ALLOW_REFRESH_TOKEN_AUTH"]
  enable_token_revocation              = true
  prevent_user_existence_errors        = "ENABLED"

  access_token_validity  = 1
  id_token_validity      = 1
  refresh_token_validity = 30

  token_validity_units {
    access_token  = "hours"
    id_token      = "hours"
    refresh_token = "days"
  }
}

# Sin un estilo, las páginas de managed login no cargan.
resource "aws_cognito_managed_login_branding" "web" {
  user_pool_id                = aws_cognito_user_pool.main.id
  client_id                   = aws_cognito_user_pool_client.web.id
  use_cognito_provided_values = true
}
