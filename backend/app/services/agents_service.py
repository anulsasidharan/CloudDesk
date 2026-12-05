"""Agent roster and workflow stats for the observability page. Read-only.

The roster is fixed by CLAUDE.md 7.1; run counts and timings come from ``workflow_events``.
"""

from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories import WorkflowEventRepository, WorkflowRunRepository
from app.schemas.common import RunStatus
from app.schemas.ops import (
    AgentGraph,
    AgentInfo,
    AgentsResponse,
    AgentStats,
    GraphEdge,
    GraphNode,
)

# (name, role, description, graph nodes it owns, tools)
ROSTER: list[tuple[str, str, str, list[str], list[str]]] = [
    (
        "Support Supervisor",
        "Understand and classify",
        "Classifies the ticket, rates severity and writes the final summary.",
        ["understand_ticket", "classify_severity", "ticket_summary"],
        [],
    ),
    (
        "Customer Agent",
        "Load customer context",
        "Loads the customer, subscription, workspaces, history and memory notes.",
        ["customer_context"],
        ["get_customer", "get_subscription", "get_ticket_history"],
    ),
    (
        "Knowledge Agent",
        "Retrieve evidence",
        "Finds cited knowledge-base articles and similar resolved cases.",
        ["knowledge_retrieval"],
        ["search_docs"],
    ),
    (
        "Troubleshooting Agent",
        "Diagnose",
        "Proposes probable causes and numbered troubleshooting steps.",
        ["troubleshooting"],
        ["check_service_status"],
    ),
    (
        "Resolution Agent",
        "Plan and act",
        "Drafts the customer reply and plans the actions; approved actions run through the registry.",
        ["resolution_planning", "execute_resolution"],
        ["update_ticket", "create_refund_request", "reset_demo_setting"],
    ),
    (
        "Escalation Agent",
        "Risk and escalation",
        "Applies escalation policy first, then judgement, and files escalations.",
        ["risk_check", "escalation"],
        ["create_escalation"],
    ),
]
EDGE_LABELS = {
    ("risk_check", "escalation"): "policy",
    ("risk_check", "human_approval"): "needs approval",
    ("risk_check", "execute_resolution"): "low risk",
    ("human_approval", "execute_resolution"): "approved",
    ("human_approval", "escalation"): "rejected",
}


def _label(node_id: str) -> str:
    return node_id.replace("_", " ").capitalize()


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def _graph() -> AgentGraph:
    from agents.graph import GRAPH_EDGES, GRAPH_NODES  # lazy: heavy import, as in workflow_service

    ids = list(GRAPH_NODES)
    return AgentGraph(
        nodes=[GraphNode(id=n, label=_label(n)) for n in ids],
        edges=[
            GraphEdge(source=a, target=b, label=EDGE_LABELS.get((a, b)))
            for a, b in GRAPH_EDGES
            if a in ids and b in ids
        ],
    )


async def overview(session: AsyncSession) -> AgentsResponse:
    events = WorkflowEventRepository(session)
    runs = WorkflowRunRepository(session)
    node_stats = await events.node_stats()
    agents = []
    for name, role, description, nodes, tools in ROSTER:
        seen = [node_stats[n] for n in nodes if n in node_stats]
        count = max((s["runs"] for s in seen), default=0)
        total_ms = sum(s["duration_ms"] for s in seen)
        last = max((s["last_run_at"] for s in seen), default=None)
        agents.append(
            AgentInfo(
                name=name,
                role=role,
                description=description,
                tools=tools,
                runs=count,
                avg_duration_ms=round(total_ms / count) if count else 0,
                last_run_at=last,
            )
        )
    by_status = await runs.counts_by_status()
    spans = await runs.completed_spans()
    durations = [(_aware(done) - _aware(start)).total_seconds() * 1000 for start, done in spans]
    tokens, cost = await events.usage_totals()
    return AgentsResponse(
        agents=agents,
        graph=_graph(),
        stats=AgentStats(
            runs_total=sum(by_status.values()),
            runs_completed=by_status.get(RunStatus.COMPLETED.value, 0),
            runs_failed=by_status.get(RunStatus.FAILED.value, 0),
            avg_duration_ms=round(sum(durations) / len(durations)) if durations else 0,
            total_tokens=tokens,
            total_estimated_cost_usd=round(cost, 6),
        ),
    )
