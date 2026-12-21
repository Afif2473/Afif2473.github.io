resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

data "aws_iam_policy_document" "github_trust" {
  for_each = {
    apply = "repo:${var.github_repo}:ref:refs/heads/main"
    plan  = "repo:${var.github_repo}:pull_request"
  }

  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.github.arn]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = [each.value]
    }
  }
}

resource "aws_iam_role" "github_plan" {
  name               = "${var.project}-github-plan"
  assume_role_policy = data.aws_iam_policy_document.github_trust["plan"].json
}

resource "aws_iam_role_policy_attachment" "github_plan_readonly" {
  role       = aws_iam_role.github_plan.name
  policy_arn = "arn:aws:iam::aws:policy/ReadOnlyAccess"
}

# Plan also takes the state lock, which means writing and deleting the .tflock file.
data "aws_iam_policy_document" "github_plan_lock" {
  statement {
    actions   = ["s3:PutObject", "s3:DeleteObject"]
    resources = ["arn:aws:s3:::${var.state_bucket}/portfolio/terraform.tfstate.tflock"]
  }
}

resource "aws_iam_role_policy" "github_plan_lock" {
  name   = "state-lock"
  role   = aws_iam_role.github_plan.id
  policy = data.aws_iam_policy_document.github_plan_lock.json
}

resource "aws_iam_role" "github_apply" {
  name               = "${var.project}-github-apply"
  assume_role_policy = data.aws_iam_policy_document.github_trust["apply"].json
}

data "aws_iam_policy_document" "github_apply" {
  # The services in the diagram, and nothing else (no EC2, RDS, ...).
  statement {
    sid = "ProjectServices"
    actions = [
      "s3:*", "cloudfront:*", "route53:*", "acm:*", "lambda:*", "apigateway:*",
      "dynamodb:*", "logs:*", "cloudwatch:*", "sns:*", "budgets:*",
    ]
    resources = ["*"]
  }

  # IAM changes only to this project's roles and the GitHub OIDC provider.
  statement {
    sid     = "ProjectRoles"
    actions = ["iam:*"]
    resources = [
      "arn:aws:iam::${data.aws_caller_identity.current.account_id}:role/${var.project}-*",
      aws_iam_openid_connect_provider.github.arn,
    ]
  }

  statement {
    sid       = "ReadIam"
    actions   = ["iam:Get*", "iam:List*"]
    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "github_apply" {
  name   = "deploy"
  role   = aws_iam_role.github_apply.id
  policy = data.aws_iam_policy_document.github_apply.json
}
