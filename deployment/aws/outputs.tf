output "backend_repository_url" { value = aws_ecr_repository.backend.repository_url }
output "frontend_repository_url" { value = aws_ecr_repository.frontend.repository_url }

output "public_url" {
  description = "Open this in the browser. Also the value for NEXT_PUBLIC_API_URL and NEXT_PUBLIC_SITE_URL."
  value       = local.public_url
}

output "frontend_build_args" {
  description = "Docker --build-arg values for the frontend image. Supabase values are yours to add."
  value = {
    NEXT_PUBLIC_API_URL   = local.public_url
    NEXT_PUBLIC_SITE_URL  = local.public_url
    NEXT_PUBLIC_DEMO_MODE = tostring(var.demo_mode)
  }
}

output "cluster_name" { value = aws_ecs_cluster.main.name }
output "backend_service" { value = aws_ecs_service.backend.name }
output "frontend_service" { value = aws_ecs_service.frontend.name }
output "log_group" { value = aws_cloudwatch_log_group.app.name }
