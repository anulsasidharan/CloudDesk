"""Queue overview for the dashboard. Read-only; orchestrates repositories."""

from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories import (
    ApprovalRepository,
    EscalationRepository,
    TicketRepository,
    WorkflowEventRepository,
)
from app.schemas.common import Severity
from app.schemas.dashboard import DashboardSummary
from app.schemas.tickets import WorkflowEventOut
from app.services import ticket_service

RECENT_TICKETS = 8
RECENT_EVENTS = 10


def _aware(value: datetime) -> datetime:
    """SQLite hands back naive datetimes; they are stored as UTC."""
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def _average_minutes(spans: list[tuple[datetime, datetime]]) -> float:
    minutes = [(_aware(done) - _aware(start)).total_seconds() / 60 for start, done in spans]
    minutes = [m for m in minutes if m >= 0]
    return round(sum(minutes) / len(minutes), 1) if minutes else 0.0


async def summary(session: AsyncSession) -> DashboardSummary:
    tickets = TicketRepository(session)
    start_of_day = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    severity_counts = await tickets.counts_by_severity()
    recent = await tickets.recent(RECENT_TICKETS)
    events = await WorkflowEventRepository(session).recent(RECENT_EVENTS)
    return DashboardSummary(
        open_tickets=await tickets.count_open(),
        resolved_today=await tickets.count_resolved_since(start_of_day),
        pending_approvals=await ApprovalRepository(session).count_pending(),
        escalations_open=await EscalationRepository(session).count_open(),
        avg_resolution_minutes=_average_minutes(await tickets.resolution_spans()),
        by_severity={s.value: severity_counts.get(s.value, 0) for s in Severity},
        by_category=await tickets.counts_by_category(),
        recent_tickets=await ticket_service.summaries(session, recent),
        agent_activity=[
            WorkflowEventOut(
                id=e.id,
                workflow_id=e.workflow_id,
                ticket_id=e.ticket_id,
                event_type=e.event_type,
                node=e.node,
                tool=e.payload.get("tool"),
                message=str(e.payload.get("message", "")),
                duration_ms=e.duration_ms,
                payload=e.payload,
                created_at=e.created_at,
            )
            for e in events
        ],
    )
