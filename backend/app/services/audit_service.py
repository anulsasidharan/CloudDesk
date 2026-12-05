"""Audit log read side (N6). Rows are written by ``AuditMiddleware``."""

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.entities import AuditLog
from app.repositories import AuditRepository
from app.schemas.ops import AuditLogOut, AuditPage

API_PREFIX = "/api/v1/"
SYSTEM_PREFIX = "system:"


def _to_out(row: AuditLog) -> AuditLogOut:
    segments = [s for s in row.path.removeprefix(API_PREFIX).split("/") if s]
    actor = row.actor_email or "anonymous"
    return AuditLogOut(
        id=row.id,
        actor=actor,
        actor_type="system" if actor.startswith(SYSTEM_PREFIX) else "user",
        action=str(row.detail.get("event") or f"{row.method} {row.path}"),
        resource_type=segments[0] if segments else "",
        resource_id=segments[1] if len(segments) > 1 else "",
        details={**row.detail, "status_code": row.status_code},
        request_id=row.request_id or "",
        created_at=row.created_at,
    )


async def list_audit(
    session: AsyncSession, *, actor: str, action: str, page: int, page_size: int
) -> AuditPage:
    rows, total = await AuditRepository(session).page(
        actor=actor, action=action, limit=page_size, offset=(page - 1) * page_size
    )
    return AuditPage(items=[_to_out(r) for r in rows], total=total, page=page, page_size=page_size)
