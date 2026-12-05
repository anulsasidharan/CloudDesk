"""``/users``: admin-only listing and role changes, with audit and last-admin protection."""

import uuid

import pytest
from app.core.config import get_settings
from app.core.database import get_session
from app.main import create_app
from app.repositories.audit import AuditRepository
from fastapi import Depends
from fastapi.testclient import TestClient

from tests.auth_helpers import bearer, supabase_token


def _probe_app():
    app = create_app()

    @app.get("/__audit")
    async def audit(session=Depends(get_session)):
        rows = await AuditRepository(session).recent(limit=1000)
        return [{"request_id": r.request_id, "status": r.status_code, "detail": r.detail} for r in rows]

    return app


@pytest.fixture(scope="module")
def probe():
    get_settings.cache_clear()
    with TestClient(_probe_app()) as c:
        yield c


@pytest.fixture(scope="module")
def admin(probe):
    return bearer(probe.post("/api/v1/auth/demo-login", json={"role": "admin"}).json()["access_token"])


def _fresh_user(probe):
    sub = str(uuid.uuid4())
    headers = bearer(supabase_token(sub, f"zz-{sub[:8]}@example.test"))
    assert probe.get("/api/v1/auth/me", headers=headers).status_code == 200
    return sub, headers


def test_list_users_is_admin_only(probe, admin):
    assert probe.get("/api/v1/users").status_code == 401
    for role in ("agent", "viewer"):
        token = probe.post("/api/v1/auth/demo-login", json={"role": role}).json()["access_token"]
        assert probe.get("/api/v1/users", headers=bearer(token)).status_code == 403
    body = probe.get("/api/v1/users", headers=admin).json()
    assert {"items", "total", "page", "page_size"} <= set(body)
    emails = [u["email"] for u in body["items"]]
    assert emails == sorted(emails) and "admin@clouddesk.demo" in emails


def test_search_filters_by_email_or_name(probe, admin):
    body = probe.get("/api/v1/users", params={"search": "vic.viewer"}, headers=admin).json()
    assert [u["email"] for u in body["items"]] == ["vic.viewer@clouddesk.demo"]
    assert probe.get("/api/v1/users", params={"search": "zzz-none"}, headers=admin).json()["total"] == 0
    assert probe.get("/api/v1/users", params={"page_size": 0}, headers=admin).status_code == 422


def test_change_role_validation_and_permissions(probe, admin):
    sub, _ = _fresh_user(probe)
    url = f"/api/v1/users/{sub}/role"
    assert probe.patch(url, json={"role": "agent"}).status_code == 401
    agent = bearer(probe.post("/api/v1/auth/demo-login", json={"role": "agent"}).json()["access_token"])
    assert probe.patch(url, json={"role": "agent"}, headers=agent).status_code == 403
    assert probe.patch(url, json={"role": "root"}, headers=admin).status_code == 422
    assert probe.patch(url, json={"role": "agent", "email": "x@y.io"}, headers=admin).status_code == 422
    missing = probe.patch("/api/v1/users/nope/role", json={"role": "agent"}, headers=admin)
    assert (missing.status_code, missing.json()["detail"]) == (404, "User not found")
    ok = probe.patch(url, json={"role": "agent"}, headers=admin)
    assert ok.status_code == 200 and ok.json()["role"] == "agent"
    same = probe.patch(url, json={"role": "agent"}, headers=admin)
    assert same.status_code == 200 and same.json()["role"] == "agent"


def test_role_change_is_audited_with_from_to_and_actor_role(probe, admin):
    sub, _ = _fresh_user(probe)
    request_id = f"role-{uuid.uuid4().hex[:8]}"
    probe.patch(
        f"/api/v1/users/{sub}/role", json={"role": "agent"}, headers={**admin, "X-Request-ID": request_id}
    )
    row = next(r for r in probe.get("/__audit").json() if r["request_id"] == request_id)
    assert row["detail"] == {
        "actor_role": "admin",
        "event": "role_changed",
        "target_user_id": sub,
        "from": "viewer",
        "to": "agent",
    }


def test_the_last_admin_cannot_be_demoted(monkeypatch, tmp_path):
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{(tmp_path / 'one-admin.db').as_posix()}")
    get_settings.cache_clear()
    try:
        with TestClient(_probe_app()) as c:
            login = c.post("/api/v1/auth/demo-login", json={"role": "admin"}).json()
            headers, me = bearer(login["access_token"]), login["user"]["id"]
            denied = c.patch(f"/api/v1/users/{me}/role", json={"role": "viewer"}, headers=headers)
            assert (denied.status_code, denied.json()["detail"]) == (409, "Cannot remove the last admin")
            assert c.get("/api/v1/auth/me", headers=headers).json()["role"] == "admin"
            vic = c.post("/api/v1/auth/demo-login", json={"role": "viewer"}).json()["user"]["id"]
            assert c.patch(f"/api/v1/users/{vic}/role", json={"role": "admin"}, headers=headers).status_code == 200
            assert c.patch(f"/api/v1/users/{me}/role", json={"role": "viewer"}, headers=headers).status_code == 200
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()
