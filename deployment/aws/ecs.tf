locals {
  # Two-phase first deploy: with image_tag = "unset" the ECR repos exist but hold no image, so run 0 tasks.
  images_ready = var.image_tag != "unset"

  # https if a certificate is attached, otherwise plain http on the ALB DNS name (dev only).
  public_url = var.public_url != "" ? var.public_url : "${local.https_enabled ? "https" : "http"}://${aws_lb.main.dns_name}"

  # SQLite checkpoints (and demo DB) on EFS are single-writer: never more than one backend task.
  backend_desired  = local.images_ready ? min(var.backend_count, 1) : 0
  frontend_desired = local.images_ready ? var.frontend_count : 0

  use_qdrant = var.qdrant_url != ""

  backend_env = merge(
    {
      DEMO_MODE                     = tostring(var.demo_mode)
      ENVIRONMENT                   = var.environment == "prod" ? "production" : "development"
      CORS_ORIGINS                  = local.public_url
      REDIS_URL                     = "rediss://${aws_elasticache_replication_group.redis.primary_endpoint_address}:6379/0"
      USE_FAKE_REDIS                = "false"
      CHECKPOINT_DB_PATH            = "/srv/data/checkpoints.db"
      VECTOR_STORE                  = local.use_qdrant ? "qdrant" : "memory"
      EMBEDDING_PROVIDER            = "fake" # real embeddings are not wired yet (see CLAUDE.md 15.1)
      LLM_PROVIDER                  = var.llm_provider
      LLM_MODEL                     = var.llm_model
      APPROVAL_REQUIRED_FOR_REFUNDS = "true"
      MAX_REFUND_WITHOUT_APPROVAL   = "0"
    },
    var.supabase_url != "" ? { SUPABASE_URL = var.supabase_url } : {},
    local.use_qdrant ? { QDRANT_URL = var.qdrant_url } : {},
  )

  backend_secret_arns = merge(
    { JWT_SECRET = aws_secretsmanager_secret.jwt.arn },
    contains(keys(aws_secretsmanager_secret.app), "database_url") ? { DATABASE_URL = aws_secretsmanager_secret.app["database_url"].arn } : {},
    contains(keys(aws_secretsmanager_secret.app), "supabase_jwt_secret") ? { SUPABASE_JWT_SECRET = aws_secretsmanager_secret.app["supabase_jwt_secret"].arn } : {},
    contains(keys(aws_secretsmanager_secret.app), "llm_api_key") ? { LLM_API_KEY = aws_secretsmanager_secret.app["llm_api_key"].arn } : {},
    contains(keys(aws_secretsmanager_secret.app), "qdrant_api_key") ? { QDRANT_API_KEY = aws_secretsmanager_secret.app["qdrant_api_key"].arn } : {},
  )
}

resource "aws_ecs_task_definition" "backend" {
  # checkov:skip=CKV_AWS_336: Python/uvicorn writes bytecode and temp files to the image filesystem; read-only root needs a tmp volume and a tested image first
  family                   = "${var.name_prefix}-backend"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = var.backend_cpu
  memory                   = var.backend_memory
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.backend_task.arn

  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64"
  }

  volume {
    name = "data"
    efs_volume_configuration {
      file_system_id     = aws_efs_file_system.data.id
      transit_encryption = "ENABLED"
      authorization_config {
        access_point_id = aws_efs_access_point.data.id
        iam             = "ENABLED"
      }
    }
  }

  container_definitions = jsonencode([{
    name         = "backend"
    image        = "${aws_ecr_repository.backend.repository_url}:${var.image_tag}"
    essential    = true
    portMappings = [{ containerPort = 8000, protocol = "tcp" }]
    environment  = [for k, v in local.backend_env : { name = k, value = v }]
    secrets      = [for k, arn in local.backend_secret_arns : { name = k, valueFrom = arn }]
    mountPoints  = [{ sourceVolume = "data", containerPath = "/srv/data", readOnly = false }]
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.app.name
        awslogs-region        = var.region
        awslogs-stream-prefix = "backend"
      }
    }
  }])

  depends_on = [aws_efs_mount_target.data]
}

resource "aws_ecs_task_definition" "frontend" {
  # checkov:skip=CKV_AWS_336: Next.js standalone writes its cache under .next; read-only root needs a tmp volume and a tested image first
  family                   = "${var.name_prefix}-frontend"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = var.frontend_cpu
  memory                   = var.frontend_memory
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.frontend_task.arn

  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64"
  }

  # NEXT_PUBLIC_* are inlined at image build time (see output frontend_build_args), not set here.
  container_definitions = jsonencode([{
    name         = "frontend"
    image        = "${aws_ecr_repository.frontend.repository_url}:${var.image_tag}"
    essential    = true
    portMappings = [{ containerPort = 3000, protocol = "tcp" }]
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.app.name
        awslogs-region        = var.region
        awslogs-stream-prefix = "frontend"
      }
    }
  }])
}

resource "aws_ecs_service" "backend" {
  name            = "${var.name_prefix}-backend"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.backend.arn
  desired_count   = local.backend_desired
  launch_type     = "FARGATE"

  # Stop-then-start: two tasks must never open the same SQLite files. Costs a short gap on each deploy.
  deployment_minimum_healthy_percent = 0
  deployment_maximum_percent         = 100
  health_check_grace_period_seconds  = 60

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  network_configuration {
    subnets          = aws_subnet.private[*].id
    security_groups  = [aws_security_group.backend.id]
    assign_public_ip = false
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.backend.arn
    container_name   = "backend"
    container_port   = 8000
  }

  depends_on = [aws_lb_listener_rule.backend]
}

resource "aws_ecs_service" "frontend" {
  name            = "${var.name_prefix}-frontend"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.frontend.arn
  desired_count   = local.frontend_desired
  launch_type     = "FARGATE"

  deployment_minimum_healthy_percent = 100
  deployment_maximum_percent         = 200
  health_check_grace_period_seconds  = 30

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  network_configuration {
    subnets          = aws_subnet.private[*].id
    security_groups  = [aws_security_group.frontend.id]
    assign_public_ip = false
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.frontend.arn
    container_name   = "frontend"
    container_port   = 3000
  }

  depends_on = [aws_lb_listener.http]
}
