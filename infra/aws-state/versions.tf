terraform {
  required_version = ">= 1.10, < 2.0"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.90" }
  }
  # The state bucket must exist before other roots can initialize their S3 backends.
  backend "local" {}
}
provider "aws" { region = var.region }
