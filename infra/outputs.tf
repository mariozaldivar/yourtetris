output "site_url" {
  value = local.site_url
}

output "site_bucket" {
  value = aws_s3_bucket.site.id
}

output "distribution_id" {
  value = aws_cloudfront_distribution.site.id
}

output "auth_url" {
  value = local.auth_url
}

output "auth_client_id" {
  value = aws_cognito_user_pool_client.web.id
}

# El CNAME que ACM pide para emitir y renovar el certificado. Va en Cloudflare con el
# proxy apagado y no se borra nunca.
output "site_certificate_validation" {
  value = [
    for o in aws_acm_certificate.site.domain_validation_options : {
      name  = o.resource_record_name
      type  = o.resource_record_type
      value = o.resource_record_value
    }
  ]
}
