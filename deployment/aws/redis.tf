# Short-term memory, rate limiting and retrieval cache. Encrypted in transit: the URL scheme is rediss://.
resource "aws_elasticache_subnet_group" "main" {
  name       = "${var.name_prefix}-redis"
  subnet_ids = aws_subnet.private[*].id
}

resource "aws_elasticache_replication_group" "redis" {
  # checkov:skip=CKV2_AWS_50: Multi-AZ failover is on for prod (2 nodes); dev/staging run one node to save cost
  # checkov:skip=CKV_AWS_31: AUTH token omitted; access is limited to the backend security group inside private subnets
  replication_group_id       = "${var.name_prefix}-redis"
  description                = "CloudDesk ${var.environment} cache"
  engine                     = "redis"
  node_type                  = var.redis_node_type
  num_cache_clusters         = var.environment == "prod" ? 2 : 1
  automatic_failover_enabled = var.environment == "prod"
  multi_az_enabled           = var.environment == "prod"
  port                       = 6379
  subnet_group_name          = aws_elasticache_subnet_group.main.name
  security_group_ids         = [aws_security_group.redis.id]
  at_rest_encryption_enabled = true
  kms_key_id                 = aws_kms_key.main.arn
  transit_encryption_enabled = true
  snapshot_retention_limit   = var.environment == "prod" ? 7 : 0
  apply_immediately          = var.environment != "prod"
}
