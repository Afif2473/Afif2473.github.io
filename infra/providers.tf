terraform {
  required_version = ">= 1.15"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.23" # first version that understands `aws login`
    }
    archive = {
      source  = "hashicorp/archive" # zips the Lambda code (phase 5)
      version = "~> 2.7"
    }
  }

  # Where the state file lives. Backend settings can't use variables,
  # so write your real bucket name from phase 2 here.
  backend "s3" {
    bucket       = "portfolio-tfstate-208588112005" # must match STATE_BUCKET from phase 2
    key          = "portfolio/terraform.tfstate"
    region       = "ap-southeast-2"
    encrypt      = true
    use_lockfile = true # writes a .tflock file next to the state so two applies can't run at once
  }
}

# Everything in the Region box of the diagram goes to var.region.
provider "aws" {
  region = var.region

  default_tags {
    tags = {
      Project   = "portfolio"
      ManagedBy = "terraform"
    }
  }
}