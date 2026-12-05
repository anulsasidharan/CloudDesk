"""Refuse to boot in an unsafe configuration (N1, CLAUDE.md section 18.1).

Demo login mints tokens for the seeded admin, so it must never be reachable outside development.
Runs from the lifespan before any table is created.
"""

from app.core.config import Settings

PROTECTED_ENVIRONMENTS = frozenset({"staging", "production", "prod"})
# The docker-compose.yml fallback. Fine on a laptop, never in production.
DEV_FALLBACK_JWT_SECRET = "dev-only-secret-change-me-0123456789abcdef"


class UnsafeConfigurationError(RuntimeError):
    """The process configuration would weaken authentication."""


def validate_runtime(settings: Settings) -> None:
    """Raise ``UnsafeConfigurationError`` for a configuration that must not serve traffic."""
    if settings.demo_mode and settings.environment in PROTECTED_ENVIRONMENTS:
        raise UnsafeConfigurationError(
            f"DEMO_MODE=true is not allowed when ENVIRONMENT={settings.environment}: "
            "demo login would mint admin tokens"
        )
    if not settings.demo_mode and not settings.effective_jwt_secret:
        raise UnsafeConfigurationError(
            "DEMO_MODE=false requires SUPABASE_JWT_SECRET (or JWT_SECRET) to verify tokens"
        )
    if (
        settings.environment in PROTECTED_ENVIRONMENTS
        and settings.jwt_secret.get_secret_value() == DEV_FALLBACK_JWT_SECRET
    ):
        raise UnsafeConfigurationError("JWT_SECRET is still the development fallback")
