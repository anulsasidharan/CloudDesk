"""JWT issue/verify and role checks (N1).

Demo tokens are HS256, signed with ``settings.effective_jwt_secret`` (the Supabase JWT secret when
set, otherwise ``JWT_SECRET``). Supabase projects with asymmetric signing keys issue ES256/RS256
tokens; those are verified against the project's public JWKS, and only when ``SUPABASE_URL`` is set.
A token proves *who* the caller is and nothing else: the role ladder
``viewer 1 < agent 2 < admin 3`` is applied to ``profiles.role``, never to a claim (``role``,
``app_metadata`` and ``user_metadata`` are ignored). The first valid token for an unknown ``sub``
provisions a ``viewer`` profile. The service-role key never appears in a token or a response.
"""

import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from functools import lru_cache
from typing import Any

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import get_settings
from app.core.database import session_scope
from app.repositories.audit import AuditRepository
from app.repositories.people import ProfileConflictError, ProfileRepository
from app.schemas.common import Role

ALGORITHM = "HS256"
ASYMMETRIC_ALGORITHMS = [
    "ES256",
    "RS256",
]  # Supabase signing keys; verified via JWKS, never a shared secret
JWKS_CACHE_SECONDS = 600
AUDIENCE = "authenticated"  # what Supabase puts in ``aud``; we issue the same value
DEMO_TOKEN_TTL = timedelta(hours=8)
CLOCK_SKEW_LEEWAY_SECONDS = 30
DEFAULT_SIGNUP_ROLE = Role.VIEWER  # every new account starts here; only an admin raises it
MAX_FULL_NAME_LENGTH = 255
ROLE_LEVEL: dict[str, int] = {Role.VIEWER.value: 1, Role.AGENT.value: 2, Role.ADMIN.value: 3}

_bearer = HTTPBearer(auto_error=False)
_logger = logging.getLogger("app.core.security")


@dataclass(frozen=True)
class TokenClaims:
    """Identity proven by a verified token. Deliberately carries no role."""

    id: str
    email: str
    full_name_hint: str
    is_anonymous: bool


@dataclass(frozen=True)
class AuthUser:
    """The caller: identity from the token, role from ``profiles.role``."""

    id: str
    email: str
    role: str

    def has_role(self, minimum: Role | str) -> bool:
        return ROLE_LEVEL.get(self.role, 0) >= ROLE_LEVEL[Role(minimum).value]


class TokenError(Exception):
    """The token is missing, malformed, expired, or signed with the wrong key."""


class SecretNotConfiguredError(RuntimeError):
    """No JWT secret is configured, so tokens can neither be issued nor trusted."""


def _secret() -> str:
    secret = get_settings().effective_jwt_secret
    if not secret:
        raise SecretNotConfiguredError("JWT_SECRET is not set")
    return secret


def create_access_token(
    *,
    user_id: str,
    email: str,
    role: Role | str,
    ttl: timedelta = DEMO_TOKEN_TTL,
    now: datetime | None = None,
) -> str:
    """Sign a token for ``user_id``. ``role`` must be one of the three known roles."""
    issued = now or datetime.now(UTC)
    claims: dict[str, Any] = {
        "sub": user_id,
        "email": email.strip().lower(),
        "role": Role(role).value,
        "aud": AUDIENCE,
        "iat": issued,
        "exp": issued + ttl,
    }
    return jwt.encode(claims, _secret(), algorithm=ALGORITHM)


@lru_cache(maxsize=4)
def _jwks_client(jwks_url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(jwks_url, cache_jwk_set=True, lifespan=JWKS_CACHE_SECONDS, timeout=5)


def _verification_key(token: str) -> tuple[Any, list[str]]:
    """Pick the key and the single allowed algorithm family for ``token``.

    The family comes from the unverified header only to choose *which* key to fetch; the key itself
    is never taken from the token, so an attacker cannot downgrade ES256 to the shared secret.
    """
    settings = get_settings()
    try:
        alg = jwt.get_unverified_header(token).get("alg")
    except jwt.PyJWTError as exc:
        raise TokenError("invalid or expired token") from exc
    if alg in ASYMMETRIC_ALGORITHMS:
        if not settings.jwt_issuer:
            raise TokenError("asymmetric tokens need SUPABASE_URL")
        try:
            jwks_url = f"{settings.jwt_issuer}/.well-known/jwks.json"
            return _jwks_client(jwks_url).get_signing_key_from_jwt(token).key, [alg]
        except jwt.PyJWTError as exc:
            raise TokenError("invalid or expired token") from exc
    try:
        return _secret(), [ALGORITHM]
    except SecretNotConfiguredError as exc:
        raise TokenError("auth is not configured") from exc


def decode_token(token: str) -> TokenClaims:
    """Verify signature, audience, expiry (30 s leeway) and issuer. Raises ``TokenError``.

    The issuer is checked (and required) only when ``SUPABASE_URL`` is set; demo tokens carry no
    ``iss``, so set it only together with ``DEMO_MODE=false``. Role claims are never read.
    """
    key, algorithms = _verification_key(token)
    issuer = get_settings().jwt_issuer
    try:
        claims = jwt.decode(
            token,
            key,
            algorithms=algorithms,
            audience=AUDIENCE,
            issuer=issuer,
            leeway=CLOCK_SKEW_LEEWAY_SECONDS,
            options={"require": ["exp", "sub"]},
        )
    except jwt.PyJWTError as exc:
        raise TokenError("invalid or expired token") from exc
    email = claims.get("email")
    metadata = claims.get("user_metadata")
    hint = metadata.get("full_name") if isinstance(metadata, dict) else None
    return TokenClaims(
        id=str(claims["sub"]),
        email=email.strip().lower() if isinstance(email, str) else "",
        full_name_hint=hint.strip()[:MAX_FULL_NAME_LENGTH] if isinstance(hint, str) else "",
        is_anonymous=claims.get("is_anonymous") is True,
    )


def bearer_token(authorization: str | None) -> str | None:
    """Pull the token out of an ``Authorization: Bearer <token>`` header value."""
    if not authorization:
        return None
    scheme, _, value = authorization.partition(" ")
    if scheme.lower() != "bearer" or not value.strip():
        return None
    return value.strip()


def _unauthorized(detail: str) -> HTTPException:
    return HTTPException(
        status.HTTP_401_UNAUTHORIZED, detail, headers={"WWW-Authenticate": "Bearer"}
    )


async def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> AuthUser:
    """FastAPI dependency: verify the token, then load (or create) the caller's profile.

    401 without a valid token; 403 for anonymous sessions or a token with no email; 409 when the
    email belongs to another profile. Provisioning runs in its own transaction so a later 403
    in the route cannot roll the new profile back.
    """
    if credentials is None:
        raise _unauthorized("Not authenticated")
    try:
        claims = decode_token(credentials.credentials)
    except TokenError as exc:
        raise _unauthorized(str(exc)) from exc
    if claims.is_anonymous:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Anonymous sessions are not allowed")
    if not claims.email:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "An email address is required")

    try:
        async with session_scope() as session:
            profile, created = await ProfileRepository(session).get_or_provision(
                claims.id,
                claims.email,
                claims.full_name_hint or claims.email.split("@")[0],
                default_role=DEFAULT_SIGNUP_ROLE.value,
            )
            if created:
                await AuditRepository(session).add(
                    actor_id=profile.id,
                    actor_email=profile.email,
                    method="EVENT",
                    path="/auth/provision",
                    status_code=status.HTTP_201_CREATED,
                    request_id=getattr(request.state, "request_id", None),
                    detail={"event": "profile_provisioned", "role": profile.role},
                )
            user = AuthUser(id=profile.id, email=profile.email, role=profile.role)
    except ProfileConflictError as exc:
        _logger.warning("profile conflict for sub %s", claims.id)
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Profile conflict: contact an administrator"
        ) from exc
    request.state.auth_user = user
    return user


def require_role(minimum: Role | str) -> Callable[[AuthUser], Awaitable[AuthUser]]:
    """Dependency factory: 401 without a token, 403 when the role is below ``minimum``."""
    needed = Role(minimum)

    async def dependency(user: AuthUser = Depends(get_current_user)) -> AuthUser:
        if not user.has_role(needed):
            raise HTTPException(
                status.HTTP_403_FORBIDDEN, f"Requires role {needed.value} or higher"
            )
        return user

    return dependency
