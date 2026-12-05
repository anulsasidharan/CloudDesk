# /srv/data holds checkpoints.db (paused workflows waiting for approval) and, in demo mode, support.db.
# Fargate disk is ephemeral: without this, a deploy while a refund waits for approval loses the paused run.
# SQLite is single-writer, so the backend service is pinned to ONE task (see ecs.tf).
resource "aws_efs_file_system" "data" {
  creation_token = "${var.name_prefix}-data"
  encrypted      = true
  kms_key_id     = aws_kms_key.main.arn
  tags           = { Name = "${var.name_prefix}-data" }
}

resource "aws_efs_mount_target" "data" {
  count           = length(aws_subnet.private)
  file_system_id  = aws_efs_file_system.data.id
  subnet_id       = aws_subnet.private[count.index].id
  security_groups = [aws_security_group.efs.id]
}

# The image runs as uid 10001 (user "app"); the access point forces that uid/gid on every file.
resource "aws_efs_access_point" "data" {
  file_system_id = aws_efs_file_system.data.id
  posix_user {
    uid = 10001
    gid = 10001
  }
  root_directory {
    path = "/clouddesk"
    creation_info {
      owner_uid   = 10001
      owner_gid   = 10001
      permissions = "750"
    }
  }
}
