mock_provider "aws" {}

variables {
  bucket_name = "portfolio-test-remote-state"
}

run "protected_remote_state" {
  command = apply

  assert {
    condition = (
      !aws_s3_bucket.state.force_destroy &&
      aws_s3_bucket_public_access_block.state.block_public_acls &&
      aws_s3_bucket_public_access_block.state.block_public_policy &&
      aws_s3_bucket_public_access_block.state.ignore_public_acls &&
      aws_s3_bucket_public_access_block.state.restrict_public_buckets &&
      one(aws_s3_bucket_ownership_controls.state.rule).object_ownership == "BucketOwnerEnforced"
    )
    error_message = "State must be private, have ACLs disabled and never force-delete stored objects."
  }

  assert {
    condition = (
      one(aws_s3_bucket_versioning.state.versioning_configuration).status == "Enabled" &&
      one(one(aws_s3_bucket_server_side_encryption_configuration.state.rule).apply_server_side_encryption_by_default).sse_algorithm == "AES256"
    )
    error_message = "State must be encrypted at rest and retain previous versions for recovery."
  }

  assert {
    condition = (
      jsondecode(aws_s3_bucket_policy.tls_only.policy).Statement[0].Effect == "Deny" &&
      jsondecode(aws_s3_bucket_policy.tls_only.policy).Statement[0].Principal == "*" &&
      jsondecode(aws_s3_bucket_policy.tls_only.policy).Statement[0].Action == "s3:*" &&
      jsondecode(aws_s3_bucket_policy.tls_only.policy).Statement[0].Condition.Bool["aws:SecureTransport"] == "false" &&
      toset(jsondecode(aws_s3_bucket_policy.tls_only.policy).Statement[0].Resource) == toset([aws_s3_bucket.state.arn, "${aws_s3_bucket.state.arn}/*"])
    )
    error_message = "The bucket and all state/lock objects must reject non-TLS requests from every principal."
  }
}

run "reject_placeholder_bucket" {
  command = plan
  variables {
    bucket_name = "REPLACE_WITH_GLOBALLY_UNIQUE_STATE_BUCKET"
  }
  expect_failures = [var.bucket_name]
}
