"""Auth request and response shapes. Mirrors ``docs/API_CONTRACT.md`` (Auth)."""

from pydantic import BaseModel, ConfigDict

from app.schemas.common import Role


class User(BaseModel):
    id: str
    email: str
    full_name: str
    role: Role
    avatar_url: str | None = None


class DemoLoginRequest(BaseModel):
    email: str | None = None
    role: Role | None = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: User


class RoleUpdate(BaseModel):
    """``PATCH /users/{id}/role`` body. Nothing but the role is accepted."""

    model_config = ConfigDict(extra="forbid")

    role: Role


class UserPage(BaseModel):
    items: list[User]
    total: int
    page: int
    page_size: int
