"""Escalation queue (read side). The write side is ``ticket_service.escalate`` and the graph."""

from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories import EscalationRepository
from app.schemas.common import EscalationStatus
from app.schemas.records import EscalationOut


async def list_escalations(
    session: AsyncSession, status: EscalationStatus | None = None
) -> list[EscalationOut]:
    rows = await EscalationRepository(session).list_filtered(status.value if status else None)
    return [EscalationOut.model_validate(row) for row in rows]
