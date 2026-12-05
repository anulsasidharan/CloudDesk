"""``GET /dashboard/summary`` response. Mirrors ``docs/API_CONTRACT.md`` (Dashboard)."""

from pydantic import BaseModel

from app.schemas.tickets import TicketSummary, WorkflowEventOut


class DashboardSummary(BaseModel):
    open_tickets: int
    resolved_today: int
    pending_approvals: int
    escalations_open: int
    avg_resolution_minutes: float
    by_severity: dict[str, int]
    by_category: dict[str, int]
    recent_tickets: list[TicketSummary]
    agent_activity: list[WorkflowEventOut]
