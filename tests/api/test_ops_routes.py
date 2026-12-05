"""Escalations, agents and audit read routes."""

API = "/api/v1"


def test_routes_require_a_token(client):
    for path in ("/escalations", "/agents", "/audit"):
        assert client.get(API + path).status_code == 401


def test_escalations_list_and_filter(client, viewer_headers):
    body = client.get(f"{API}/escalations", headers=viewer_headers)
    assert body.status_code == 200
    rows = body.json()
    assert isinstance(rows, list)
    assert all({"id", "ticket_id", "team", "reason", "severity", "status"} <= set(r) for r in rows)
    closed = client.get(f"{API}/escalations", params={"status": "closed"}, headers=viewer_headers)
    assert all(r["status"] == "closed" for r in closed.json())
    assert (
        client.get(
            f"{API}/escalations", params={"status": "bogus"}, headers=viewer_headers
        ).status_code
        == 422
    )


def test_agents_overview_has_roster_graph_and_stats(client, viewer_headers):
    body = client.get(f"{API}/agents", headers=viewer_headers).json()
    assert [a["name"] for a in body["agents"]][:2] == ["Support Supervisor", "Customer Agent"]
    assert len(body["agents"]) == 6
    assert "risk_check" in {n["id"] for n in body["graph"]["nodes"]}
    assert all(e["source"] and e["target"] for e in body["graph"]["edges"])
    assert body["stats"]["runs_total"] >= body["stats"]["runs_completed"] >= 0


def test_audit_lists_state_changes_and_filters(client, agent_headers, viewer_headers):
    client.post(
        f"{API}/tickets/CD-1010/request-info",
        json={"questions": ["Which browser?"]},
        headers=agent_headers,
    )
    body = client.get(f"{API}/audit", params={"page_size": 100}, headers=viewer_headers).json()
    assert body["total"] >= 1 and body["items"]
    first = body["items"][0]
    assert {"actor", "actor_type", "action", "resource_type", "request_id", "details"} <= set(first)
    mine = client.get(f"{API}/audit", params={"actor": "sam.agent"}, headers=viewer_headers).json()
    assert mine["items"] and all("sam.agent" in i["actor"] for i in mine["items"])
    assert (
        client.get(f"{API}/audit", params={"page_size": 101}, headers=viewer_headers).status_code
        == 422
    )
