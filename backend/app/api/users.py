"""``/users`` routes (admin only): list console users and change their role."""

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_session
from app.core.security import AuthUser, require_role
from app.schemas.auth import RoleUpdate, User, UserPage
from app.schemas.common import Role
from app.services import user_service

router = APIRouter(prefix="/users", tags=["users"])
ADMIN = Depends(require_role(Role.ADMIN))


@router.get("", response_model=UserPage)
async def list_users(
    search: str = Query("", max_length=200),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    _: AuthUser = ADMIN,
    session: AsyncSession = Depends(get_session),
) -> UserPage:
    return await user_service.list_users(session, search=search, page=page, page_size=page_size)


@router.patch("/{user_id}/role", response_model=User)
async def change_role(
    user_id: str,
    body: RoleUpdate,
    request: Request,
    caller: AuthUser = ADMIN,
    session: AsyncSession = Depends(get_session),
) -> User:
    try:
        user, previous = await user_service.change_role(session, caller, user_id, body.role)
    except user_service.UserNotFoundError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found") from exc
    except user_service.LastAdminError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, "Cannot remove the last admin") from exc
    if previous != body.role.value:
        request.state.audit_detail = {
            "event": "role_changed",
            "target_user_id": user_id,
            "from": previous,
            "to": body.role.value,
        }
    return user
