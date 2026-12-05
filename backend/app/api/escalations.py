"""``/escalations`` routes (read-only). HTTP, auth and RBAC only."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_session
from app.core.security import AuthUser, require_role
from app.schemas.common import EscalationStatus, Role
from app.schemas.records import EscalationOut
from app.services import escalation_service

router = APIRouter(prefix="/escalations", tags=["escalations"])
VIEWER = Depends(require_role(Role.VIEWER))
STATUS_QUERY = Query(None, alias="status")


@router.get("", response_model=list[EscalationOut])
async def list_escalations(
    status_: EscalationStatus | None = STATUS_QUERY,
    _: AuthUser = VIEWER,
    session: AsyncSession = Depends(get_session),
) -> list[EscalationOut]:
    return await escalation_service.list_escalations(session, status_)
