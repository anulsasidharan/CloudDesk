"""N1: JWT issue/verify and the role ladder."""

from datetime import UTC, datetime, timedelta

import jwt
import pytest
from app.core.config import get_settings
from app.core.security import (
    ALGORITHM,
    AUDIENCE,
    ROLE_LEVEL,
    AuthUser,
    TokenError,
    bearer_token,
    create_access_token,
    decode_token,
)


def _token(role="agent", **kwargs):
    return create_access_token(user_id="u1", email="Sam@Example.com", role=role, **kwargs)


def test_round_trip_returns_identity_only():
    claims = decode_token(_token("agent"))
    assert (claims.id, claims.email) == ("u1", "sam@example.com")
    assert not hasattr(claims, "role")
    assert claims.is_anonymous is False


def test_role_ladder_is_viewer_agent_admin():
    assert ROLE_LEVEL == {"viewer": 1, "agent": 2, "admin": 3}
    viewer, agent, admin = (AuthUser("u", "u@x.io", r) for r in ("viewer", "agent", "admin"))
    assert viewer.has_role("viewer") and not viewer.has_role("agent")
    assert agent.has_role("viewer") and agent.has_role("agent") and not agent.has_role("admin")
    assert admin.has_role("admin")
    assert not AuthUser("u", "u@x.io", "root").has_role("viewer")


def test_unknown_role_cannot_be_issued():
    with pytest.raises(ValueError):
        _token("superuser")


def test_expired_token_is_rejected():
    old = datetime.now(UTC) - timedelta(hours=9)
    with pytest.raises(TokenError):
        decode_token(_token(now=old))  # default ttl 8h -> expired an hour ago


def test_token_signed_with_another_key_is_rejected():
    forged = jwt.encode(
        {
            "sub": "u1",
            "aud": AUDIENCE,
            "role": "admin",
            "exp": datetime.now(UTC) + timedelta(hours=1),
        },
        "some-other-secret-key-of-32-bytes!!",
        algorithm=ALGORITHM,
    )
    with pytest.raises(TokenError):
        decode_token(forged)


def test_garbage_and_wrong_audience_are_rejected():
    with pytest.raises(TokenError):
        decode_token("not.a.jwt")
    secret = get_settings().effective_jwt_secret
    wrong_aud = jwt.encode(
        {"sub": "u1", "aud": "someone-else", "exp": datetime.now(UTC) + timedelta(hours=1)},
        secret,
        algorithm=ALGORITHM,
    )
    with pytest.raises(TokenError):
        decode_token(wrong_aud)


def test_token_role_claims_are_ignored():
    secret = get_settings().effective_jwt_secret
    exp = datetime.now(UTC) + timedelta(hours=1)
    claims = {
        "sub": "s1",
        "aud": AUDIENCE,
        "exp": exp,
        "role": "admin",
        "app_metadata": {"role": "admin"},
        "user_metadata": {"role": "admin", "full_name": "  Ada  "},
        "email": "A@X.io",
    }
    decoded = decode_token(jwt.encode(claims, secret, algorithm=ALGORITHM))
    assert not hasattr(decoded, "role")
    assert (decoded.email, decoded.full_name_hint) == ("a@x.io", "Ada")


def test_anonymous_flag_is_parsed():
    secret = get_settings().effective_jwt_secret
    exp = datetime.now(UTC) + timedelta(hours=1)
    token = jwt.encode(
        {"sub": "s1", "aud": AUDIENCE, "exp": exp, "is_anonymous": True},
        secret,
        algorithm=ALGORITHM,
    )
    claims = decode_token(token)
    assert claims.is_anonymous is True and claims.email == ""


def _signed(**extra):
    exp = datetime.now(UTC) + timedelta(hours=1)
    payload = {"sub": "s1", "aud": AUDIENCE, "exp": exp, **extra}
    return jwt.encode(payload, get_settings().effective_jwt_secret, algorithm=ALGORITHM)


def test_issuer_is_enforced_only_when_supabase_url_is_set(monkeypatch):
    other = _signed(iss="https://evil.example/auth/v1")
    good = _signed(iss="https://proj.supabase.co/auth/v1")
    assert decode_token(other).id == "s1"  # unset: ignored
    monkeypatch.setenv("SUPABASE_URL", "https://proj.supabase.co/")
    get_settings.cache_clear()
    try:
        assert decode_token(good).id == "s1"
        with pytest.raises(TokenError):
            decode_token(other)
        with pytest.raises(TokenError):
            decode_token(_signed())  # no iss at all
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def test_clock_skew_leeway_is_30_seconds():
    secret = get_settings().effective_jwt_secret

    def token(seconds_ago: int) -> str:
        exp = datetime.now(UTC) - timedelta(seconds=seconds_ago)
        return jwt.encode({"sub": "s1", "aud": AUDIENCE, "exp": exp}, secret, algorithm=ALGORITHM)

    assert decode_token(token(10)).id == "s1"
    with pytest.raises(TokenError):
        decode_token(token(120))


def test_bearer_token_parsing():
    assert bearer_token("Bearer abc") == "abc"
    assert bearer_token("bearer abc") == "abc"
    assert bearer_token("Basic abc") is None
    assert bearer_token("Bearer ") is None
    assert bearer_token(None) is None


def test_token_does_not_embed_any_secret():
    claims = jwt.decode(_token(), options={"verify_signature": False})
    assert set(claims) == {"sub", "email", "role", "aud", "iat", "exp"}


# --- Supabase asymmetric signing keys (ES256 via JWKS) -------------------------------------------

_ISS = "https://proj.supabase.co/auth/v1"


def _es256_token(private_key, **extra):
    exp = datetime.now(UTC) + timedelta(hours=1)
    payload = {"sub": "s1", "email": "a@b.co", "aud": AUDIENCE, "exp": exp, "iss": _ISS, **extra}
    return jwt.encode(payload, private_key, algorithm="ES256", headers={"kid": "k1"})


@pytest.fixture
def es256_env(monkeypatch):
    from app.core import security
    from cryptography.hazmat.primitives.asymmetric import ec

    key = ec.generate_private_key(ec.SECP256R1())

    class _Client:
        def get_signing_key_from_jwt(self, _token):
            return type("K", (), {"key": key.public_key()})()

    monkeypatch.setattr(security, "_jwks_client", lambda _url: _Client())
    monkeypatch.setenv("SUPABASE_URL", "https://proj.supabase.co")
    get_settings.cache_clear()
    yield key
    monkeypatch.undo()
    get_settings.cache_clear()


def test_es256_token_is_verified_against_jwks(es256_env):
    assert decode_token(_es256_token(es256_env)).email == "a@b.co"


def test_es256_token_signed_by_another_key_is_rejected(es256_env):
    from cryptography.hazmat.primitives.asymmetric import ec

    with pytest.raises(TokenError):
        decode_token(_es256_token(ec.generate_private_key(ec.SECP256R1())))


def test_es256_token_with_wrong_issuer_is_rejected(es256_env):
    with pytest.raises(TokenError):
        decode_token(_es256_token(es256_env, iss="https://evil.example/auth/v1"))


def test_asymmetric_token_is_refused_without_supabase_url():
    from cryptography.hazmat.primitives.asymmetric import ec

    with pytest.raises(TokenError):
        decode_token(_es256_token(ec.generate_private_key(ec.SECP256R1())))
