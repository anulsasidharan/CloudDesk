"""``/audit`` route (read-only; viewer and above, CLAUDE.md 2). HTTP, auth and RBAC only."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_session
from app.core.security import AuthUser, require_role
from app.schemas.common import Role
from app.schemas.ops import AuditPage
from app.services import audit_service

router = APIRouter(prefix="/audit", tags=["audit"])
VIEWER = Depends(require_role(Role.VIEWER))


@router.get("", response_model=AuditPage)
async def list_audit(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    actor: str = Query("", max_length=255),
    action: str = Query("", max_length=200),
    _: AuthUser = VIEWER,
    session: AsyncSession = Depends(get_session),
) -> AuditPage:
    return await audit_service.list_audit(
        session, actor=actor, action=action, page=page, page_size=page_size
    )
