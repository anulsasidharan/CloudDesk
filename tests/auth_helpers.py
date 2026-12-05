"""Sign Supabase-style access tokens locally. No network; uses the test signing secret."""

from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
from app.core.config import get_settings
from app.core.security import ALGORITHM, AUDIENCE


def supabase_token(
    sub: str,
    email: str | None,
    *,
    app_metadata: dict[str, Any] | None = None,
    user_metadata: dict[str, Any] | None = None,
    role: str = "authenticated",
    is_anonymous: bool = False,
    iss: str | None = None,
    exp_delta: int = 3600,
    aud: str = AUDIENCE,
) -> str:
    """A token shaped like a Supabase access token (HS256, ``aud=authenticated``)."""
    claims: dict[str, Any] = {
        "sub": sub,
        "aud": aud,
        "role": role,
        "is_anonymous": is_anonymous,
        "iat": datetime.now(UTC),
        "exp": datetime.now(UTC) + timedelta(seconds=exp_delta),
        "app_metadata": app_metadata or {},
        "user_metadata": user_metadata or {},
    }
    if email is not None:
        claims["email"] = email
    if iss is not None:
        claims["iss"] = iss
    return jwt.encode(claims, get_settings().effective_jwt_secret, algorithm=ALGORITHM)


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}
