# Portfolio Terraform Layout

Each provider directory (`aws`, `azure`, `gcp`) is an independent Terraform root with its own provider configuration, lockfile, backend/state, project defaults, and outputs. Select one provider root per deployment; do not combine providers into one state.

```text
infra/
  aws/        # AWS standalone VM root: inputs, locals, provider/backend, module composition
  aws-media/  # AWS media-only root for a shared host (bucket + policy on an existing node role)
  aws-state/  # One-time S3 remote-state bucket bootstrap; intentionally uses local state
  azure/      # Azure root
  gcp/        # GCP root
  modules/
    aws/{network,compute,media}/
    azure/{network,compute}/
    gcp/{network,compute}/
```

These modules are maintained inside Portfolio and do not reference a sibling directory. Network modules own VPC/VNet, subnets, ingress rules, public IPs, and interfaces. Compute modules own the VM, its node IAM role/profile (`node_role_name`), termination/deletion and `prevent_destroy` guards, root-disk preservation, and optional AWS DLM daily snapshots (`snapshot_retention_count`, default 7). When Portfolio shares an EC2 host provisioned by another root, apply `infra/aws-media` with `bucket_name` and the host's `node_role_name` output instead of creating a second VM; both `infra/aws` and `infra/aws-media` also support `external_secrets_enabled` for Secrets Manager reads. Roots own provider settings, project/environment naming, cost tags, cloud-init selection, and module wiring. Outputs expose the values required by operators. Shared cloud-init is passed from this project's `infra/cloud-init.yaml`.

The provider roots preserve their existing input names and defaults. Network ranges are explicit root inputs (`vpc_cidr`/`subnet_cidr`, `address_space`/`subnet_prefixes`, or `subnet_cidr`) for future topology changes. Keep provider-specific behavior in provider modules and pass new configuration explicitly from the root.

## AWS remote state

Both [aws/backend.tf](aws/backend.tf) and [aws-media/versions.tf](aws-media/versions.tf) declare S3 backends. Their `backend.hcl.example` files enable encryption and native S3 state locking (`use_lockfile = true`, Terraform 1.10+); no DynamoDB table is needed. The VM and media roots use different object keys so they never overwrite one another. Backend declarations do not create the bucket.

If you already have a protected state bucket, skip bootstrap and use it. Otherwise, the independent [aws-state](aws-state) root creates a dedicated bucket with versioning, AES256 encryption, public-access blocks, bucket-owner-enforced ownership, a TLS-only policy, `force_destroy = false` and `prevent_destroy = true`. State versions are not automatically expired. Do not use the media bucket for Terraform state or grant the application node access to the state bucket.

Run these PowerShell commands from the project root with your intended AWS profile/role. No access keys belong in Terraform files:

```powershell
Copy-Item .\infra\aws-state\terraform.tfvars.example .\infra\aws-state\terraform.tfvars
```

Edit the copied file: choose the bucket region and a globally unique lowercase bucket name (for example, `portfolio-tfstate-<account-id>-us-east-1`, replacing `<account-id>`). Then review and apply the bootstrap plan:

```powershell
terraform -chdir=infra\aws-state init -input=false
terraform -chdir=infra\aws-state plan -out=bootstrap.tfplan
terraform -chdir=infra\aws-state apply bootstrap.tfplan
terraform -chdir=infra\aws-state output
```

Bootstrap intentionally keeps its own state locally because its bucket does not yet exist at initialization. Securely back up `infra/aws-state/terraform.tfstate` and any backup state outside this checkout; they are ignored by Git and must not be committed. Keep this state and root separate from VM/media destroy operations. `prevent_destroy` only protects the bucket while its resource declaration remains in configuration. Do not bootstrap an existing bucket managed by another state.

Prepare the backend configuration for each root you intend to use:

```powershell
Copy-Item .\infra\aws\backend.hcl.example .\infra\aws\backend.hcl
Copy-Item .\infra\aws-media\backend.hcl.example .\infra\aws-media\backend.hcl
```

Replace `bucket` and `region` in each copied file with the bootstrap outputs or your existing state bucket. The committed bucket names are examples, not proof that a bucket exists. Keep `encrypt = true` and `use_lockfile = true`. Set distinct keys for each project, deployment region, environment and root; the examples use `portfolio/us-east-1/lab/terraform.tfstate` and `portfolio/us-east-1/lab/media.tfstate`. Backend region is the state bucket's region, not necessarily the workload region.

For a fresh deployment:

```powershell
terraform -chdir=infra\aws init -backend-config=backend.hcl -input=false
terraform -chdir=infra\aws-media init -backend-config=backend.hcl -input=false
```

For **existing state**, back it up first and use `init -migrate-state -backend-config=backend.hcl` in the relevant root instead. Review the interactive migration confirmation, verify the intended workspace/resources with `terraform workspace show` and `terraform state list`, then review a plan. Do not use `-reconfigure` to move state, delete local state before verifying migration, or apply a fresh empty state over existing infrastructure.

The Terraform operator/CI role needs `s3:ListBucket` on the state bucket, `s3:GetObject`/`s3:PutObject` on each state key, and `s3:GetObject`/`s3:PutObject`/`s3:DeleteObject` on its corresponding `<key>.tflock`. Include the workspace-prefixed keys if using non-default workspaces. These are separate from provisioning permissions and the application's media-only IAM policy.

## AWS media storage

Media infrastructure and application support already exist. Apply [aws-media](aws-media) after provisioning the API's EC2 node, whether that node comes from `infra/aws` or an existing shared host. The VM root alone does not create a media bucket.

```powershell
Copy-Item .\infra\aws-media\terraform.tfvars.example .\infra\aws-media\terraform.tfvars
```

Edit the copied file with a **different**, globally unique media bucket name and the existing node IAM role name. For a node managed by `infra/aws`, obtain that role using `terraform -chdir=infra\aws output -raw node_role_name`. Keep `object_prefix` aligned with the application setting (default `portfolio-media`). Initialize the media backend as above, then:

```powershell
terraform -chdir=infra\aws-media plan -out=media.tfplan
terraform -chdir=infra\aws-media apply media.tfplan
terraform -chdir=infra\aws-media output -raw bucket_name
```

The reused [media module](modules/aws/media/main.tf) creates a private, encrypted, versioned, TLS-only bucket and grants the node only prefix-scoped list/read/write/delete access. Replaced/deleted object versions expire after 30 days by default; current objects are not automatically expired.

Media remains **opt-in**: [Helm defaults](../deploy/helm/portfolio/values.yaml) leave `media.s3Bucket` empty and use the local media PVC. To activate S3, follow the migration/cutover steps in [Deployment](../docs/deployment.md#s3-media-cutover). For pods using EC2 node credentials, set `pod_instance_credentials = true` in the owning AWS compute root (or configure its IMDSv2 hop limit to 2 on an externally managed host). This makes the node role available to pods, so only use it on a trusted single-node deployment; do not add static AWS keys to Helm values.

## State-safe migration

Each `moved.tf` maps all previous root resource addresses into its new child module address. Keep these declarations so an existing state records address moves rather than proposing replacement infrastructure. Review each plan for all environments and confirm no unintended create/destroy actions before applying. Do not remove moved blocks while a state may still contain legacy addresses.

Example checks from this project directory:

```sh
terraform -chdir=infra/aws init -backend-config=backend.hcl
terraform -chdir=infra/aws validate
terraform -chdir=infra/aws plan -var-file=lab.tfvars

terraform -chdir=infra/azure init
terraform -chdir=infra/azure validate

terraform -chdir=infra/gcp init
terraform -chdir=infra/gcp validate
```

AWS backend initialization requires its configured remote-state bucket and AWS credentials. `terraform init -backend=false` is for local syntax/provider validation only; it cannot confirm state moves. Never apply without a plan against the intended backend/workspace and review of all state moves.

The bootstrap has mocked-provider tests that do not contact AWS or create cloud resources:

```powershell
terraform fmt -check -recursive infra\aws-state
terraform -chdir=infra\aws-state init -backend=false -input=false
terraform -chdir=infra\aws-state validate
terraform -chdir=infra\aws-state test -no-color
```
