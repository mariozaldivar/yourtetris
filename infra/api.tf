locals {
  table_arns = {
    table   = aws_dynamodb_table.main.arn
    ranking = "${aws_dynamodb_table.main.arn}/index/ranking"
    byUser  = "${aws_dynamodb_table.main.arn}/index/byUser"
  }

  # Límites y permisos de docs/spec/09-infraestructura.md. La llave es la carpeta del
  # bundle en apps/api/dist.
  lambdas = {
    get-scoreboard = {
      memory      = 256
      timeout     = 3
      concurrency = 3
      environment = {}
      permissions = {
        table   = ["dynamodb:GetItem"]
        ranking = ["dynamodb:Query"]
      }
    }
    start-game = {
      memory      = 256
      timeout     = 3
      concurrency = 3
      environment = {
        USER_POOL_ID        = aws_cognito_user_pool.main.id
        USER_POOL_CLIENT_ID = aws_cognito_user_pool_client.web.id
      }
      permissions = {
        table = ["dynamodb:GetItem", "dynamodb:PutItem"]
      }
    }
    submit-game = {
      memory      = 512
      timeout     = 10
      concurrency = 5
      environment = {}
      permissions = {
        table   = ["dynamodb:GetItem", "dynamodb:UpdateItem"]
        ranking = ["dynamodb:Query"]
      }
    }
    creator = {
      memory      = 256
      timeout     = 30
      concurrency = 2
      environment = { SITE_URL = local.site_url }
      permissions = {
        table = [
          "dynamodb:GetItem",
          "dynamodb:PutItem",
          "dynamodb:UpdateItem",
          "dynamodb:DeleteItem",
          "dynamodb:BatchWriteItem",
        ]
        ranking = ["dynamodb:Query"]
        byUser  = ["dynamodb:Query"]
      }
    }
  }

  # Lambda exige dejar 100 sin reservar. Con una cuota menor, el techo lo ponen el
  # límite de la cuenta y el throttling.
  reserved    = sum([for lambda in local.lambdas : lambda.concurrency])
  can_reserve = data.aws_servicequotas_service_quota.lambda_concurrency.value >= local.reserved + 100

  routes = {
    "GET /api/scoreboards/{sid}"        = { lambda = "get-scoreboard", rate = 20, burst = 40 }
    "POST /api/scoreboards/{sid}/games" = { lambda = "start-game", rate = 20, burst = 40 }
    "POST /api/games/{gameId}/submit"   = { lambda = "submit-game", rate = 10, burst = 20 }
    "ANY /api/me/{proxy+}"              = { lambda = "creator", rate = 5, burst = 10 }
  }
}

data "aws_servicequotas_service_quota" "lambda_concurrency" {
  service_code = "lambda"
  quota_code   = "L-B99A9384"
}

data "archive_file" "lambda" {
  for_each = local.lambdas

  type        = "zip"
  source_file = "${path.module}/../apps/api/dist/${each.key}/index.mjs"
  output_path = "${path.module}/.terraform/${each.key}.zip"
}

data "aws_iam_policy_document" "lambda_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

data "aws_iam_policy_document" "lambda" {
  for_each = local.lambdas

  dynamic "statement" {
    for_each = each.value.permissions

    content {
      actions   = statement.value
      resources = [local.table_arns[statement.key]]
    }
  }

  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.lambda[each.key].arn}:*"]
  }
}

resource "aws_iam_role" "lambda" {
  for_each = local.lambdas

  name               = "yourtetris-lambda-${each.key}"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume.json
  # Se crea a mano. El rol del deploy solo puede crear roles con este límite.
  permissions_boundary = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:policy/yourtetris-lambda-boundary"
}

resource "aws_iam_role_policy" "lambda" {
  for_each = local.lambdas

  name   = "access"
  role   = aws_iam_role.lambda[each.key].id
  policy = data.aws_iam_policy_document.lambda[each.key].json
}

resource "aws_cloudwatch_log_group" "lambda" {
  for_each = local.lambdas

  name              = "/aws/lambda/yourtetris-${each.key}"
  retention_in_days = 14
}

resource "aws_lambda_function" "api" {
  for_each = local.lambdas

  function_name                  = "yourtetris-${each.key}"
  role                           = aws_iam_role.lambda[each.key].arn
  runtime                        = "nodejs24.x"
  architectures                  = ["arm64"]
  handler                        = "index.handler"
  filename                       = data.archive_file.lambda[each.key].output_path
  source_code_hash               = data.archive_file.lambda[each.key].output_base64sha256
  memory_size                    = each.value.memory
  timeout                        = each.value.timeout
  reserved_concurrent_executions = local.can_reserve ? each.value.concurrency : -1

  environment {
    variables = merge(each.value.environment, { TABLE_NAME = aws_dynamodb_table.main.name })
  }

  logging_config {
    log_format       = "JSON"
    system_log_level = "WARN"
    log_group        = aws_cloudwatch_log_group.lambda[each.key].name
  }

  depends_on = [aws_iam_role_policy.lambda]
}

resource "aws_apigatewayv2_api" "main" {
  name          = "yourtetris"
  protocol_type = "HTTP"
}

resource "aws_apigatewayv2_authorizer" "cognito" {
  api_id           = aws_apigatewayv2_api.main.id
  name             = "cognito"
  authorizer_type  = "JWT"
  identity_sources = ["$request.header.Authorization"]

  jwt_configuration {
    issuer   = "https://${aws_cognito_user_pool.main.endpoint}"
    audience = [aws_cognito_user_pool_client.web.id]
  }
}

resource "aws_apigatewayv2_integration" "lambda" {
  for_each = local.lambdas

  api_id                 = aws_apigatewayv2_api.main.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.api[each.key].invoke_arn
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "api" {
  for_each = local.routes

  api_id             = aws_apigatewayv2_api.main.id
  route_key          = each.key
  target             = "integrations/${aws_apigatewayv2_integration.lambda[each.value.lambda].id}"
  authorization_type = each.value.lambda == "creator" ? "JWT" : "NONE"
  authorizer_id      = each.value.lambda == "creator" ? aws_apigatewayv2_authorizer.cognito.id : null
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.main.id
  name        = "$default"
  auto_deploy = true

  # Una ruta nueva nunca queda sin límite.
  default_route_settings {
    throttling_rate_limit  = 5
    throttling_burst_limit = 10
  }

  dynamic "route_settings" {
    for_each = local.routes

    content {
      route_key              = route_settings.key
      throttling_rate_limit  = route_settings.value.rate
      throttling_burst_limit = route_settings.value.burst
    }
  }

  depends_on = [aws_apigatewayv2_route.api]
}

resource "aws_lambda_permission" "api" {
  for_each = local.lambdas

  statement_id  = "api-gateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.api[each.key].function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.main.execution_arn}/*/*"
}

resource "aws_sns_topic" "alerts" {
  name = "yourtetris-alerts"
}

# AWS envía un correo para confirmarla; hasta entonces no avisa.
resource "aws_sns_topic_subscription" "alerts" {
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.budget_email
}

resource "aws_cloudwatch_metric_alarm" "api_errors" {
  alarm_name          = "yourtetris-api-5xx"
  alarm_description   = "La API respondió con errores 5xx."
  namespace           = "AWS/ApiGateway"
  metric_name         = "5xx"
  dimensions          = { ApiId = aws_apigatewayv2_api.main.id }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  comparison_operator = "GreaterThanThreshold"
  threshold           = 0
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
}
