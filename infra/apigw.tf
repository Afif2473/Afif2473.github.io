# HTTP API: the newer, cheaper and simpler kind of API Gateway (vs. REST API).
resource "aws_apigatewayv2_api" "visits" {
  name          = "${var.project}-api"
  protocol_type = "HTTP"

  # The copy of the site on GitHub Pages shows the same counter. Browsers block
  # calls to another domain unless the API lists that domain here.
  cors_configuration {
    allow_origins = ["https://afif2473.github.io"]
    allow_methods = ["GET", "POST"]
  }
}

# Arrow B2: pass the whole request to Lambda and return whatever it returns.
resource "aws_apigatewayv2_integration" "visits" {
  api_id                 = aws_apigatewayv2_api.visits.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.visits.invoke_arn
  payload_format_version = "2.0"
}

# CloudFront forwards the full path, so the routes include /api.
resource "aws_apigatewayv2_route" "visits" {
  for_each = toset(["GET /api/visits", "POST /api/visits"])

  api_id    = aws_apigatewayv2_api.visits.id
  route_key = each.value
  target    = "integrations/${aws_apigatewayv2_integration.visits.id}"
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.visits.id
  name        = "$default" # served at the root of the API URL, no /prod prefix
  auto_deploy = true

  # Cheap protection against someone spamming the counter: at most 5 requests a
  # second on average, bursts of 10. Extra requests get 429 without running Lambda.
  # (AWS WAF does this better, but has a monthly fee.)
  default_route_settings {
    throttling_rate_limit  = 5
    throttling_burst_limit = 10
  }
}

# Resource-based policy on the function: API Gateway may invoke it,
# but only from this API.
resource "aws_lambda_permission" "apigw" {
  statement_id  = "AllowAPIGatewayInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.visits.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.visits.execution_arn}/*/*"
}
