# Dominio propio: tetris.mariozaldivar.com. El DNS vive en Cloudflare y no lo gestiona
# Terraform: los registros se crean a mano (infra/bootstrap/README.md).
#
# Paso 1: solo el certificado. CloudFront lo usará cuando ACM lo emita, en el paso 2.

locals {
  site_domain = "tetris.mariozaldivar.com"
}

# CloudFront solo acepta certificados de us-east-1. Los públicos de ACM no tienen costo.
resource "aws_acm_certificate" "site" {
  region            = "us-east-1"
  domain_name       = local.site_domain
  validation_method = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}
