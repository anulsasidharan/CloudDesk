"""N1/N6 with Supabase-style tokens: the role comes from ``profiles``, never from the token.

Tokens are signed locally (``tests/auth_helpers.py``); nothing touches the network. The session
database is shared, so every test uses fresh uuid users and never changes the demo users.
"""

import uuid

import pytest
from app.core.config import get_settings
from app.core.database import get_session
from app.core.security import AuthUser, require_role
from app.main import create_app
from app.repositories.audit import AuditRepository
from fastapi import Depends
from fastapi.testclient import TestClient

from tests.auth_helpers import bearer, supabase_token

ADMIN_CLAIMS = {"role": "admin", "app_metadata": {"role": "admin"}, "user_metadata": {"role": "admin"}}


def _probe_app():
    app = create_app()

    @app.post("/__mutate")
    async def mutate(user: AuthUser = Depends(require_role("agent"))):
        return {"by": user.email}

    @app.get("/__audit")
    async def audit(session=Depends(get_session)):
        rows = await AuditRepository(session).recent(limit=1000)
        return [
            {
                "path": r.path,
                "method": r.method,
                "actor_id": r.actor_id,
                "request_id": r.request_id,
                "detail": r.detail,
            }
            for r in rows
        ]

    return app


@pytest.fixture(scope="module")
def probe():
    get_settings.cache_clear()
    with TestClient(_probe_app()) as c:
        yield c


@pytest.fixture(scope="module")
def admin(probe):
    token = probe.post("/api/v1/auth/demo-login", json={"role": "admin"}).json()["access_token"]
    return bearer(token)


def _fresh(**kwargs):
    # "zz-" sorts after the demo emails, so ``demo-login`` by role (first email) never picks these.
    sub = str(uuid.uuid4())
    email = f"zz-{sub[:8]}@example.test"
    return sub, email, bearer(supabase_token(sub, email, **kwargs))


def test_first_token_provisions_exactly_one_viewer_and_one_audit_row(probe, admin):
    sub, email, headers = _fresh(user_metadata={"full_name": "Pat Lee"})
    first = probe.get("/api/v1/auth/me", headers=headers)
    assert first.status_code == 200, first.text
    assert (first.json()["role"], first.json()["full_name"]) == ("viewer", "Pat Lee")
    assert probe.get("/api/v1/auth/me", headers=headers).status_code == 200
    users = probe.get("/api/v1/users", params={"search": email}, headers=admin).json()
    assert users["total"] == 1 and users["items"][0]["id"] == sub
    rows = [r for r in probe.get("/__audit").json() if r["actor_id"] == sub]
    assert [r["detail"]["event"] for r in rows] == ["profile_provisioned"]


def test_a_token_cannot_grant_itself_a_role(probe):
    sub, _, headers = _fresh(**ADMIN_CLAIMS)
    assert probe.get("/api/v1/auth/me", headers=headers).json()["role"] == "viewer"
    assert probe.post("/api/v1/tickets/CD-1001/run", headers=headers).status_code == 403
    assert probe.post("/api/v1/tickets/CD-1001/reply", json={"body": "hi"}, headers=headers).status_code == 403
    assert probe.post("/api/v1/approvals/nope/approve", json={}, headers=headers).status_code == 403
    assert probe.patch(f"/api/v1/users/{sub}/role", json={"role": "admin"}, headers=headers).status_code == 403
    assert probe.get("/api/v1/users", headers=headers).status_code == 403


def test_the_database_is_the_authority_even_for_a_demo_profile_id(probe, viewer_headers):
    vic = probe.post("/api/v1/auth/demo-login", json={"role": "viewer"}).json()["user"]
    forged = bearer(supabase_token(vic["id"], vic["email"], **ADMIN_CLAIMS))
    assert probe.get("/api/v1/users", headers=forged).status_code == 403
    assert probe.get("/api/v1/auth/me", headers=forged).json()["role"] == "viewer"


def test_promotion_takes_effect_without_a_new_token(probe, admin):
    sub, _, headers = _fresh()
    assert probe.post("/__mutate", headers=headers).status_code == 403
    changed = probe.patch(f"/api/v1/users/{sub}/role", json={"role": "agent"}, headers=admin)
    assert changed.status_code == 200 and changed.json()["role"] == "agent"
    assert probe.post("/__mutate", headers=headers).status_code == 200


def test_anonymous_no_email_and_conflicting_email_are_refused(probe):
    anon = bearer(supabase_token(str(uuid.uuid4()), "anon@example.test", is_anonymous=True))
    response = probe.get("/api/v1/auth/me", headers=anon)
    assert (response.status_code, response.json()["detail"]) == (403, "Anonymous sessions are not allowed")
    no_email = bearer(supabase_token(str(uuid.uuid4()), None))
    response = probe.get("/api/v1/auth/me", headers=no_email)
    assert (response.status_code, response.json()["detail"]) == (403, "An email address is required")
    sub = str(uuid.uuid4())
    clash = bearer(supabase_token(sub, "sam.agent@clouddesk.demo"))
    response = probe.get("/api/v1/auth/me", headers=clash)
    assert response.status_code == 409
    assert response.json()["detail"] == "Profile conflict: contact an administrator"
    # still the demo agent's row, and no profile was created for the imposter
    assert probe.get("/api/v1/auth/me", headers=clash).status_code == 409


def test_bad_audience_and_expired_tokens_are_401(probe):
    wrong_aud = bearer(supabase_token(str(uuid.uuid4()), "a@example.test", aud="other"))
    expired = bearer(supabase_token(str(uuid.uuid4()), "b@example.test", exp_delta=-600))
    assert probe.get("/api/v1/auth/me", headers=wrong_aud).status_code == 401
    assert probe.get("/api/v1/auth/me", headers=expired).status_code == 401


def test_wrong_issuer_is_401_when_supabase_url_is_set(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://proj.supabase.co")
    monkeypatch.setenv("DEMO_MODE", "false")
    get_settings.cache_clear()
    try:
        with TestClient(create_app()) as c:
            sub, email = str(uuid.uuid4()), "iss@example.test"
            good = bearer(supabase_token(sub, email, iss="https://proj.supabase.co/auth/v1"))
            bad = bearer(supabase_token(sub, email, iss="https://evil.example/auth/v1"))
            assert c.get("/api/v1/auth/me", headers=good).status_code == 200
            assert c.get("/api/v1/auth/me", headers=bad).status_code == 401
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def test_demo_login_is_404_but_supabase_tokens_work_when_demo_mode_is_off(monkeypatch):
    monkeypatch.setenv("DEMO_MODE", "false")
    get_settings.cache_clear()
    try:
        with TestClient(create_app()) as c:
            assert c.post("/api/v1/auth/demo-login").status_code == 404
            _, _, headers = _fresh()
            assert c.get("/api/v1/auth/me", headers=headers).status_code == 200
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def test_audit_row_records_the_profile_role_not_the_token_role(probe, admin):
    sub, _, headers = _fresh()
    assert probe.get("/api/v1/auth/me", headers=headers).status_code == 200  # provisions
    assert probe.patch(f"/api/v1/users/{sub}/role", json={"role": "agent"}, headers=admin).status_code == 200
    request_id = f"sb-audit-{uuid.uuid4().hex[:8]}"
    assert probe.post("/__mutate", headers={**headers, "X-Request-ID": request_id}).status_code == 200
    row = next(r for r in probe.get("/__audit").json() if r["request_id"] == request_id)
    assert row["actor_id"] == sub
    assert row["detail"]["actor_role"] == "agent"  # not "authenticated"
