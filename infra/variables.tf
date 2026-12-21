variable "region" {
  description = "Region for S3, Lambda, API Gateway and DynamoDB."
  type        = string
  default     = "ap-southeast-2"
}

variable "project" {
  description = "Prefix for resource names."
  type        = string
  default     = "portfolio"
}

variable "alert_email" {
  description = "Where alarm and budget emails go. Set with TF_VAR_alert_email, not in a committed file."
  type        = string
}

variable "github_repo" {
  description = "GitHub repo allowed to deploy, as owner@id/name@id. Newer repos have these IDs in their OIDC subject."
  type        = string
}

variable "state_bucket" {
  description = "The Terraform state bucket from phase 2 (the CI roles need access to it)."
  type        = string
}
