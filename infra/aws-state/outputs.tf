output "bucket_name" {
  description = "Set bucket in each AWS root's backend.hcl to this value."
  value       = aws_s3_bucket.state.bucket
}
output "region" {
  description = "Set region in each AWS root's backend.hcl to this value."
  value       = var.region
}
