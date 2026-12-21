# Origin Access Control: CloudFront signs its requests to S3 (SigV4),
# and the bucket policy above only accepts those signed requests.

data "aws_cloudfront_cache_policy" "disabled" {
  name = "Managed-CachingDisabled" # a counter must never come from cache
}

data "aws_cloudfront_origin_request_policy" "api" {
  # Forward the visitor's headers and query string, *except* Host. API Gateway
  # identifies the API by its own hostname; if it receives the CloudFront hostname, it answers 403.
  name = "Managed-AllViewerExceptHostHeader"
}

resource "aws_cloudfront_origin_access_control" "site" {
  name                              = "${var.project}-site-oac"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# AWS-managed policies, looked up by name so the code says what they are.
data "aws_cloudfront_cache_policy" "optimized" {
  name = "Managed-CachingOptimized" # cache for up to a day, gzip/brotli
}

data "aws_cloudfront_response_headers_policy" "security" {
  name = "Managed-SecurityHeadersPolicy" # HSTS, X-Content-Type-Options, X-Frame-Options: SAMEORIGIN, ...
}

resource "aws_cloudfront_distribution" "site" {
  enabled             = true
  comment             = "Portfolio site"
  is_ipv6_enabled     = true
  http_version        = "http2and3"
  default_root_object = "index.html"     # what "/" serves
  price_class         = "PriceClass_200" # edge locations incl. Asia; skips the priciest regions

  # Origin 1: the S3 bucket (arrow A2)
  origin {
    origin_id                = "s3-site"
    domain_name              = aws_s3_bucket.site.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.site.id
  }

  # Origin 2: API Gateway
  origin {
    origin_id   = "api"
    domain_name = replace(aws_apigatewayv2_api.visits.api_endpoint, "https://", "")

    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  # Behavior /api/*: checked before the default (*) one.
  ordered_cache_behavior {
    path_pattern             = "/api/*"
    target_origin_id         = "api"
    viewer_protocol_policy   = "https-only"
    allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods           = ["GET", "HEAD"]
    cache_policy_id          = data.aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.api.id
  }

  # Default behavior (*): everything not matched by a more specific path goes to S3.
  default_cache_behavior {
    target_origin_id           = "s3-site"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = data.aws_cloudfront_cache_policy.optimized.id
    response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security.id
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  # Use CloudFront's own certificate for *.cloudfront.net: free, nothing to set up.
  viewer_certificate {
    cloudfront_default_certificate = true
  }
}
