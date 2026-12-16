# El plan Free exige un web ACL e incluye su costo. Los web ACL de CloudFront viven en
# us-east-1.
resource "aws_wafv2_web_acl" "site" {
  region = "us-east-1"
  name   = "yourtetris-site"
  scope  = "CLOUDFRONT"

  default_action {
    allow {}
  }

  rule {
    name     = "aws-common"
    priority = 0

    override_action {
      none {}
    }

    statement {
      managed_rule_group_statement {
        vendor_name = "AWS"
        name        = "AWSManagedRulesCommonRuleSet"

        # Bloquea cuerpos de más de 8 KB, y el log de una partida los supera en un par
        # de minutos. La API ya limita el tamaño de cada cuerpo.
        rule_action_override {
          name = "SizeRestrictions_BODY"

          action_to_use {
            count {}
          }
        }
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "yourtetris-aws-common"
      sampled_requests_enabled   = true
    }
  }

  # 300 peticiones por IP cada 5 minutos.
  rule {
    name     = "api-rate"
    priority = 1

    action {
      block {}
    }

    statement {
      rate_based_statement {
        limit                 = 300
        evaluation_window_sec = 300
        aggregate_key_type    = "IP"

        scope_down_statement {
          byte_match_statement {
            positional_constraint = "STARTS_WITH"
            search_string         = "/api/"

            field_to_match {
              uri_path {}
            }

            text_transformation {
              priority = 0
              type     = "NONE"
            }
          }
        }
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "yourtetris-api-rate"
      sampled_requests_enabled   = true
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "yourtetris-site"
    sampled_requests_enabled   = true
  }
}

# $0 al mes y sin cobro por excedente, en vez del pago por uso.
resource "aws_pricingplanmanager_subscription" "site" {
  plan_family = "CloudFront"
  plan_tier   = "FREE"

  resource_arns = [
    aws_cloudfront_distribution.site.arn,
    aws_wafv2_web_acl.site.arn,
  ]
}
