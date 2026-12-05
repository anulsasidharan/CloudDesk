"""Admin use cases for console users: list them and change their role (CLAUDE.md section 2)."""

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import AuthUser
from app.repositories.people import LastAdminError, ProfileRepository
from app.schemas.auth import User, UserPage
from app.schemas.common import Role
from app.services.auth_service import to_user

__all__ = ["LastAdminError", "UserNotFoundError", "change_role", "list_users"]


class UserNotFoundError(LookupError):
    pass


async def list_users(
    session: AsyncSession, *, search: str, page: int, page_size: int
) -> UserPage:
    profiles, total = await ProfileRepository(session).page(
        search, limit=page_size, offset=(page - 1) * page_size
    )
    return UserPage(
        items=[to_user(p) for p in profiles], total=total, page=page, page_size=page_size
    )


async def change_role(
    session: AsyncSession, caller: AuthUser, user_id: str, role: Role
) -> tuple[User, str]:
    """Set ``user_id`` to ``role``. Returns the user and the previous role.

    Raises ``UserNotFoundError`` and ``LastAdminError`` (also for self-demotion of the only admin).
    ``caller`` is accepted so the rule set can grow (for example, forbidding self-changes) without
    changing the route.
    """
    changed = await ProfileRepository(session).set_role(user_id, role.value)
    if changed is None:
        raise UserNotFoundError(user_id)
    profile, previous = changed
    return to_user(profile), previous
