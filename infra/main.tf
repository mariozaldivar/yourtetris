terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  backend "s3" {
    bucket       = "yourtetris-terraform-infra-723054832376-us-east-2-an"
    key          = "prod/terraform.tfstate"
    region       = "us-east-2"
    use_lockfile = true
  }
}

provider "aws" {
  region = "us-east-2"
}

data "aws_caller_identity" "current" {}

resource "aws_s3_bucket" "site" {
  bucket = "yourtetris-site-${data.aws_caller_identity.current.account_id}"
}
