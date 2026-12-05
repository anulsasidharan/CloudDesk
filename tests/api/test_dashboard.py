"""Dashboard summary (F-dashboard): counts come from the seeded demo data."""

from datetime import UTC, datetime, timedelta

from app.services.dashboard_service import _average_minutes

API = "/api/v1/dashboard/summary"


def test_summary_requires_a_token(client):
    assert client.get(API).status_code == 401


def test_viewer_can_read_the_summary(client, viewer_headers):
    res = client.get(API, headers=viewer_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["open_tickets"] >= 13
    assert set(body["by_severity"]) == {"low", "medium", "high", "critical"}
    assert 1 <= len(body["recent_tickets"]) <= 8
    assert {"ticket_number", "subject", "status"} <= set(body["recent_tickets"][0])
    for key in ("resolved_today", "pending_approvals", "escalations_open", "agent_activity"):
        assert key in body
    assert isinstance(body["avg_resolution_minutes"], float)


def test_average_minutes_handles_naive_and_empty():
    start = datetime(2026, 1, 1, 10, 0)  # naive, as SQLite returns it
    done = datetime(2026, 1, 1, 11, 0, tzinfo=UTC)
    assert _average_minutes([(start, done), (start, done + timedelta(hours=1))]) == 90.0
    assert _average_minutes([]) == 0.0
