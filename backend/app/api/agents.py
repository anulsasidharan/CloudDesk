"""``/agents`` route (read-only). HTTP, auth and RBAC only."""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_session
from app.core.security import AuthUser, require_role
from app.schemas.common import Role
from app.schemas.ops import AgentsResponse
from app.services import agents_service

router = APIRouter(prefix="/agents", tags=["agents"])
VIEWER = Depends(require_role(Role.VIEWER))


@router.get("", response_model=AgentsResponse)
async def get_agents(
    _: AuthUser = VIEWER, session: AsyncSession = Depends(get_session)
) -> AgentsResponse:
    return await agents_service.overview(session)
