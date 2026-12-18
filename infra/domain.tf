# Dominio propio: tetris.mariozaldivar.com. El DNS vive en Cloudflare y no lo gestiona
# Terraform: los registros se crean a mano (infra/bootstrap/README.md).
#
# El certificado se emitió antes de ponerlo en CloudFront: CloudFront rechaza uno sin emitir.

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

# No crea nada: espera a que ACM emita el certificado antes de dárselo a CloudFront.
resource "aws_acm_certificate_validation" "site" {
  region          = "us-east-1"
  certificate_arn = aws_acm_certificate.site.arn
}
