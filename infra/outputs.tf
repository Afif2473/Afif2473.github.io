output "site_url" {
  value = "https://${aws_cloudfront_distribution.site.domain_name}"
}

output "site_bucket" {
  value = aws_s3_bucket.site.bucket
}

output "distribution_id" {
  value = aws_cloudfront_distribution.site.id
}

output "api_direct_url" {
  description = "Bypasses CloudFront: for testing only."
  value       = "${aws_apigatewayv2_api.visits.api_endpoint}/api/visits"
}

output "github_apply_role_arn" {
  value = aws_iam_role.github_apply.arn
}

output "github_plan_role_arn" {
  value = aws_iam_role.github_plan.arn
}
