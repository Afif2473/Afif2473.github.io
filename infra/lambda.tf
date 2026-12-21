# Zip backend/visits.py. The hash changes whenever the code does,
# which is how Terraform knows to upload a new version.
data "archive_file" "visits" {
  type        = "zip"
  source_file = "${path.module}/../backend/visits.py"
  output_path = "${path.module}/build/visits.zip"
}

# Trust policy: who may *use* this role. Here, only the Lambda service.
data "aws_iam_policy_document" "lambda_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "visits_lambda" {
  name               = "${var.project}-visits-lambda"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume.json
}

# Permissions policy: what the role may *do*. Least privilege: two actions on
# one table, and writing logs to one log group. Nothing else.
data "aws_iam_policy_document" "visits_lambda" {
  statement {
    sid       = "CounterTable"
    actions   = ["dynamodb:UpdateItem", "dynamodb:GetItem"]
    resources = [aws_dynamodb_table.visits.arn]
  }

  statement {
    sid       = "WriteLogs"
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.visits.arn}:*"]
  }
}

resource "aws_iam_role_policy" "visits_lambda" {
  name   = "visits-lambda"
  role   = aws_iam_role.visits_lambda.id
  policy = data.aws_iam_policy_document.visits_lambda.json
}

# Arrow B4. Created here instead of letting Lambda auto-create it, so it gets a
# retention period (the default keeps logs, and bills for them, forever).
resource "aws_cloudwatch_log_group" "visits" {
  name              = "/aws/lambda/${var.project}-visits"
  retention_in_days = 14
}

resource "aws_lambda_function" "visits" {
  function_name    = "${var.project}-visits"
  role             = aws_iam_role.visits_lambda.arn
  runtime          = "python3.13"
  handler          = "visits.handler" # file visits.py, function handler
  filename         = data.archive_file.visits.output_path
  source_code_hash = data.archive_file.visits.output_base64sha256
  architectures    = ["arm64"] # Graviton: about 20% cheaper than x86
  memory_size      = 128
  timeout          = 5

  environment {
    variables = {
      TABLE_NAME = aws_dynamodb_table.visits.name
    }
  }

  depends_on = [aws_cloudwatch_log_group.visits, aws_iam_role_policy.visits_lambda]
}
