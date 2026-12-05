variable "environment" {
  type        = string
  description = "dev, staging or prod"
  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "environment must be dev, staging or prod."
  }
}
variable "name_prefix" { type = string }
variable "region" { type = string }
variable "backend_count" {
  type        = number
  description = "Capped at 1 in ecs.tf: SQLite checkpoints on EFS are single-writer."
}
variable "frontend_count" {
  type    = number
  default = 1
}
variable "image_tag" {
  type        = string
  description = "Git SHA of the tested build. 'unset' creates the infrastructure with 0 running tasks."
  default     = "unset"
}

# ---- network ----------------------------------------------------------------
variable "vpc_cidr" {
  type    = string
  default = "10.20.0.0/16"
}
variable "single_nat_gateway" {
  type        = bool
  default     = true
  description = "One NAT for all AZs (cheaper, dev/staging). Set false in prod for one NAT per AZ."
}
variable "allowed_ingress_cidrs" {
  type        = list(string)
  default     = ["0.0.0.0/0"]
  description = "Who may reach the ALB. Narrow this for dev."
}
variable "certificate_arn" {
  type        = string
  default     = ""
  description = "ACM certificate in the same region. Empty = HTTP only; not acceptable for prod (tokens travel in clear)."
}
variable "public_url" {
  type        = string
  default     = ""
  description = "Public https URL if you front the ALB with your own domain (Route 53 record is not created here). Empty = ALB DNS name."
}

# ---- sizing -----------------------------------------------------------------
variable "backend_cpu" {
  type    = number
  default = 1024
}
variable "backend_memory" {
  type    = number
  default = 2048
}
variable "frontend_cpu" {
  type    = number
  default = 256
}
variable "frontend_memory" {
  type    = number
  default = 512
}
variable "redis_node_type" {
  type    = string
  default = "cache.t4g.micro"
}

# ---- application ------------------------------------------------------------
variable "demo_mode" {
  type        = bool
  default     = false
  description = "true = SQLite on EFS + demo users + fake LLM, no Supabase. Never in prod. Do not combine with supabase_url."
}
variable "supabase_url" {
  type    = string
  default = ""
}
variable "llm_provider" {
  type    = string
  default = "fake"
}
variable "llm_model" {
  type    = string
  default = ""
}
variable "qdrant_url" {
  type        = string
  default     = ""
  description = "Qdrant Cloud URL. Empty = in-memory vector store (re-ingested on every task start)."
}

# ---- secrets (pass via TF_VAR_*, never in a tfvars file) ----------------------
variable "database_url" {
  type      = string
  default   = ""
  sensitive = true
}
variable "supabase_jwt_secret" {
  type      = string
  default   = ""
  sensitive = true
}
variable "llm_api_key" {
  type      = string
  default   = ""
  sensitive = true
}
variable "qdrant_api_key" {
  type      = string
  default   = ""
  sensitive = true
}
