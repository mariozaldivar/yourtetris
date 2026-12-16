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
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "yourtetris-aws-common"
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
