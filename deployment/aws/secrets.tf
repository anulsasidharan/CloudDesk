# Secret VALUES come from TF_VAR_* environment variables, never from a committed file.
# Caveat: values written by Terraform also land in the state file. Keep the state bucket private and encrypted
# (backend.hcl), or create the values out-of-band with `aws secretsmanager put-secret-value` and drop the
# aws_secretsmanager_secret_version resources.

resource "random_password" "jwt" {
  length  = 48
  special = false
}

resource "aws_secretsmanager_secret_version" "jwt" {
  secret_id     = aws_secretsmanager_secret.jwt.id
  secret_string = random_password.jwt.result
}

locals {
  # nonsensitive(): only the "is it set" boolean is exposed, never the value.
  secret_inputs = {
    database_url        = { value = var.database_url, set = nonsensitive(var.database_url != "") }
    supabase_jwt_secret = { value = var.supabase_jwt_secret, set = nonsensitive(var.supabase_jwt_secret != "") }
    llm_api_key         = { value = var.llm_api_key, set = nonsensitive(var.llm_api_key != "") }
    qdrant_api_key      = { value = var.qdrant_api_key, set = nonsensitive(var.qdrant_api_key != "") }
  }
  secret_keys = toset([for k, v in local.secret_inputs : k if v.set])
}

resource "aws_secretsmanager_secret" "app" {
  # checkov:skip=CKV2_AWS_57: rotation of third-party credentials (Supabase, LLM, Qdrant) happens at the provider
  for_each   = local.secret_keys
  name       = "${var.name_prefix}/${replace(each.key, "_", "-")}"
  kms_key_id = aws_kms_key.main.arn
}

resource "aws_secretsmanager_secret_version" "app" {
  for_each      = local.secret_keys
  secret_id     = aws_secretsmanager_secret.app[each.key].id
  secret_string = local.secret_inputs[each.key].value
}
