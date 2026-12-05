# One ALB, one origin for the browser: /api/v1/* and /health* go to the backend, everything else to the frontend.
# That makes NEXT_PUBLIC_API_URL == NEXT_PUBLIC_SITE_URL, so there is no CORS and no chicken-and-egg on build args.
resource "aws_lb" "main" {
  # checkov:skip=CKV_AWS_150: deletion protection is enabled for prod only (var.environment)
  # checkov:skip=CKV2_AWS_28: WAF is an optional follow-up
  # checkov:skip=CKV_AWS_91: access-log bucket (ELB log-delivery policy, lifecycle, replication) is a planned follow-up; flow logs and app logs are on
  name                       = "${var.name_prefix}-alb"
  load_balancer_type         = "application"
  internal                   = false
  subnets                    = aws_subnet.public[*].id
  security_groups            = [aws_security_group.alb.id]
  drop_invalid_header_fields = true
  enable_deletion_protection = var.environment == "prod"
  idle_timeout               = 60
}

resource "aws_lb_target_group" "backend" {
  # checkov:skip=CKV_AWS_378: TLS terminates at the ALB; traffic to tasks stays inside private subnets and security groups
  name_prefix = "be-"
  port        = 8000
  protocol    = "HTTP"
  vpc_id      = aws_vpc.main.id
  target_type = "ip"
  health_check {
    path                = "/health/live"
    matcher             = "200"
    interval            = 15
    healthy_threshold   = 2
    unhealthy_threshold = 3
  }
  deregistration_delay = 30
  lifecycle { create_before_destroy = true }
}

resource "aws_lb_target_group" "frontend" {
  # checkov:skip=CKV_AWS_378: TLS terminates at the ALB; traffic to tasks stays inside private subnets and security groups
  name_prefix = "fe-"
  port        = 3000
  protocol    = "HTTP"
  vpc_id      = aws_vpc.main.id
  target_type = "ip"
  health_check {
    path                = "/api/health"
    matcher             = "200"
    interval            = 15
    healthy_threshold   = 2
    unhealthy_threshold = 3
  }
  deregistration_delay = 30
  lifecycle { create_before_destroy = true }
}

locals {
  https_enabled = var.certificate_arn != ""
}

# With a certificate: 80 redirects to 443 and 443 routes. Without: 80 routes (dev only; see variables.tf).
resource "aws_lb_listener" "http" {
  # checkov:skip=CKV_AWS_2: with a certificate this listener only redirects to HTTPS; plain HTTP forwarding is dev-only (no certificate_arn)
  load_balancer_arn = aws_lb.main.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type             = local.https_enabled ? "redirect" : "forward"
    target_group_arn = local.https_enabled ? null : aws_lb_target_group.frontend.arn
    dynamic "redirect" {
      for_each = local.https_enabled ? [1] : []
      content {
        port        = "443"
        protocol    = "HTTPS"
        status_code = "HTTP_301"
      }
    }
  }
}

resource "aws_lb_listener" "https" {
  count             = local.https_enabled ? 1 : 0
  load_balancer_arn = aws_lb.main.arn
  port              = 443
  protocol          = "HTTPS"
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-2021-06"
  certificate_arn   = var.certificate_arn

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.frontend.arn
  }
}

locals {
  routing_listener_arn = local.https_enabled ? aws_lb_listener.https[0].arn : aws_lb_listener.http.arn
}

resource "aws_lb_listener_rule" "backend" {
  listener_arn = local.routing_listener_arn
  priority     = 10
  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.backend.arn
  }
  condition {
    path_pattern { values = ["/api/v1/*", "/health", "/health/*", "/docs", "/openapi.json"] }
  }
}
