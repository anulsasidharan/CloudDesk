"""N1: the process refuses to boot in a configuration that weakens authentication."""

import pytest
from app.core.config import Settings
from app.core.runtime_checks import (
    DEV_FALLBACK_JWT_SECRET,
    UnsafeConfigurationError,
    validate_runtime,
)


def _settings(**values) -> Settings:
    return Settings(_env_file=None, **values)


@pytest.mark.parametrize("environment", ["staging", "production", "prod"])
def test_demo_mode_is_refused_outside_development(environment):
    with pytest.raises(UnsafeConfigurationError, match="DEMO_MODE"):
        validate_runtime(_settings(demo_mode=True, environment=environment, jwt_secret="x" * 40))


def test_real_auth_needs_a_secret():
    with pytest.raises(UnsafeConfigurationError, match="SUPABASE_JWT_SECRET"):
        validate_runtime(
            _settings(
                demo_mode=False, environment="production", jwt_secret="", supabase_jwt_secret=""
            )
        )


def test_dev_fallback_secret_is_refused_in_production():
    with pytest.raises(UnsafeConfigurationError, match="development fallback"):
        validate_runtime(
            _settings(
                demo_mode=False,
                environment="production",
                jwt_secret=DEV_FALLBACK_JWT_SECRET,
                supabase_jwt_secret="s" * 40,
            )
        )


def test_demo_and_production_configs_pass():
    validate_runtime(_settings(demo_mode=True, environment="development", jwt_secret="x" * 40))
    validate_runtime(
        _settings(
            demo_mode=False,
            environment="production",
            jwt_secret="y" * 40,
            supabase_jwt_secret="s" * 40,
        )
    )
