"""Workflow runs, events, actions, approvals and escalations."""

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, select, update

from app.models.entities import (
    ApprovalRequest,
    Escalation,
    ResolutionAction,
    WorkflowEvent,
    WorkflowRun,
)
from app.repositories.base import BaseRepository
from app.schemas.common import ApprovalStatus, EscalationStatus, EventType, RunStatus


class WorkflowRunRepository(BaseRepository[WorkflowRun]):
    model = WorkflowRun

    async def counts_by_status(self) -> dict[str, int]:
        stmt = select(WorkflowRun.status, func.count()).group_by(WorkflowRun.status)
        return {status: int(n) for status, n in (await self.session.execute(stmt)).all()}

    async def completed_spans(self) -> list[tuple[datetime, datetime]]:
        """(created_at, completed_at) of finished-OK runs; averaged in the service."""
        stmt = select(WorkflowRun.created_at, WorkflowRun.completed_at).where(
            WorkflowRun.status == RunStatus.COMPLETED.value,
            WorkflowRun.completed_at.is_not(None),
        )
        return [(c, d) for c, d in (await self.session.execute(stmt)).all()]

    async def latest_for_ticket(self, ticket_id: str) -> WorkflowRun | None:
        stmt = (
            select(WorkflowRun)
            .where(WorkflowRun.ticket_id == ticket_id)
            .order_by(WorkflowRun.created_at.desc())
            .limit(1)
        )
        return (await self.session.execute(stmt)).scalar_one_or_none()

    async def save_state(
        self, run: WorkflowRun, state: dict[str, Any], *, current_node: str | None = None
    ) -> WorkflowRun:
        run.state = state
        if current_node is not None:
            run.current_node = current_node
        await self.session.flush()
        return run

    async def set_status(
        self, run: WorkflowRun, status: RunStatus, *, error: str | None = None
    ) -> WorkflowRun:
        run.status = status.value
        run.error = error
        if status in (RunStatus.COMPLETED, RunStatus.FAILED):
            run.completed_at = datetime.now(UTC)
        await self.session.flush()
        return run


class WorkflowEventRepository(BaseRepository[WorkflowEvent]):
    model = WorkflowEvent

    async def node_stats(self) -> dict[str, dict[str, Any]]:
        """Per node: runs (distinct workflows), total duration, last finish time."""
        stmt = (
            select(
                WorkflowEvent.node,
                func.count(func.distinct(WorkflowEvent.workflow_id)),
                func.coalesce(func.sum(WorkflowEvent.duration_ms), 0),
                func.max(WorkflowEvent.created_at),
            )
            .where(WorkflowEvent.event_type == EventType.NODE_COMPLETED.value)
            .where(WorkflowEvent.node.is_not(None))
            .group_by(WorkflowEvent.node)
        )
        return {
            node: {"runs": int(runs), "duration_ms": int(total), "last_run_at": last}
            for node, runs, total, last in (await self.session.execute(stmt)).all()
        }

    async def usage_totals(self) -> tuple[int, float]:
        stmt = select(
            func.coalesce(func.sum(WorkflowEvent.input_tokens + WorkflowEvent.output_tokens), 0),
            func.coalesce(func.sum(WorkflowEvent.cost_usd), 0.0),
        )
        tokens, cost = (await self.session.execute(stmt)).one()
        return int(tokens), float(cost)

    async def recent(self, limit: int) -> list[WorkflowEvent]:
        stmt = (
            select(WorkflowEvent)
            .order_by(WorkflowEvent.created_at.desc(), WorkflowEvent.id.desc())
            .limit(limit)
        )
        return list((await self.session.execute(stmt)).scalars())

    async def list_for_ticket(self, ticket_id: str) -> list[WorkflowEvent]:
        stmt = (
            select(WorkflowEvent)
            .where(WorkflowEvent.ticket_id == ticket_id)
            .order_by(WorkflowEvent.created_at, WorkflowEvent.id)
        )
        return list((await self.session.execute(stmt)).scalars())


class ResolutionActionRepository(BaseRepository[ResolutionAction]):
    model = ResolutionAction

    async def list_for_ticket(self, ticket_id: str) -> list[ResolutionAction]:
        stmt = (
            select(ResolutionAction)
            .where(ResolutionAction.ticket_id == ticket_id)
            .order_by(ResolutionAction.created_at, ResolutionAction.id)
        )
        return list((await self.session.execute(stmt)).scalars())

    async def list_for_workflow(self, workflow_id: str) -> list[ResolutionAction]:
        stmt = (
            select(ResolutionAction)
            .where(ResolutionAction.workflow_id == workflow_id)
            .order_by(ResolutionAction.created_at, ResolutionAction.id)
        )
        return list((await self.session.execute(stmt)).scalars())

    async def for_workflow_tool(self, workflow_id: str, tool: str) -> ResolutionAction | None:
        stmt = select(ResolutionAction).where(
            ResolutionAction.workflow_id == workflow_id, ResolutionAction.tool == tool
        )
        return (await self.session.execute(stmt)).scalars().first()


class ApprovalRepository(BaseRepository[ApprovalRequest]):
    model = ApprovalRequest

    async def latest_for_workflow(self, workflow_id: str) -> ApprovalRequest | None:
        stmt = (
            select(ApprovalRequest)
            .where(ApprovalRequest.workflow_id == workflow_id)
            .order_by(ApprovalRequest.created_at.desc(), ApprovalRequest.id.desc())
            .limit(1)
        )
        return (await self.session.execute(stmt)).scalar_one_or_none()

    async def count_pending(self) -> int:
        stmt = (
            select(func.count())
            .select_from(ApprovalRequest)
            .where(ApprovalRequest.status == ApprovalStatus.PENDING.value)
        )
        return int((await self.session.execute(stmt)).scalar_one())

    async def list_filtered(self, status: str | None = None) -> list[ApprovalRequest]:
        stmt = select(ApprovalRequest).order_by(ApprovalRequest.created_at.desc())
        if status:
            stmt = stmt.where(ApprovalRequest.status == status)
        return list((await self.session.execute(stmt)).scalars())

    async def latest_status_by_ticket(self, ticket_ids: list[str]) -> dict[str, str]:
        """Most recent approval status per ticket; tickets with no approval are absent."""
        if not ticket_ids:
            return {}
        stmt = (
            select(ApprovalRequest.ticket_id, ApprovalRequest.status)
            .where(ApprovalRequest.ticket_id.in_(ticket_ids))
            .order_by(ApprovalRequest.created_at, ApprovalRequest.id)
        )
        return {ticket_id: status for ticket_id, status in (await self.session.execute(stmt)).all()}

    async def pending(self) -> list[ApprovalRequest]:
        stmt = (
            select(ApprovalRequest)
            .where(ApprovalRequest.status == ApprovalStatus.PENDING.value)
            .order_by(ApprovalRequest.created_at)
        )
        return list((await self.session.execute(stmt)).scalars())

    async def pending_for_ticket(self, ticket_id: str) -> ApprovalRequest | None:
        stmt = select(ApprovalRequest).where(
            ApprovalRequest.ticket_id == ticket_id,
            ApprovalRequest.status == ApprovalStatus.PENDING.value,
        )
        return (await self.session.execute(stmt)).scalars().first()

    async def claim(
        self,
        approval_id: str,
        status: ApprovalStatus,
        *,
        decided_by: str | None,
        note: str | None = None,
    ) -> bool:
        """Decide a request only if it is still pending. ``False`` means someone else got there first.

        One conditional UPDATE, so two simultaneous clicks cannot both win.
        """
        stmt = (
            update(ApprovalRequest)
            .where(
                ApprovalRequest.id == approval_id,
                ApprovalRequest.status == ApprovalStatus.PENDING.value,
            )
            .values(
                status=status.value,
                decided_by=decided_by,
                decision_note=note,
                decided_at=datetime.now(UTC),
            )
        )
        result = await self.session.execute(stmt)
        await self.session.flush()
        return result.rowcount == 1

    async def decide(
        self,
        approval: ApprovalRequest,
        status: ApprovalStatus,
        *,
        decided_by: str | None,
        note: str | None = None,
    ) -> ApprovalRequest:
        approval.status = status.value
        approval.decided_by = decided_by
        approval.decision_note = note
        approval.decided_at = datetime.now(UTC)
        await self.session.flush()
        return approval


class EscalationRepository(BaseRepository[Escalation]):
    model = Escalation

    async def list_filtered(self, status: str | None = None) -> list[Escalation]:
        stmt = select(Escalation).order_by(Escalation.created_at.desc(), Escalation.id.desc())
        if status:
            stmt = stmt.where(Escalation.status == status)
        return list((await self.session.execute(stmt)).scalars())

    async def count_open(self) -> int:
        stmt = (
            select(func.count())
            .select_from(Escalation)
            .where(Escalation.status == EscalationStatus.OPEN.value)
        )
        return int((await self.session.execute(stmt)).scalar_one())

    async def ticket_ids_with_escalation(self, ticket_ids: list[str]) -> set[str]:
        if not ticket_ids:
            return set()
        stmt = select(Escalation.ticket_id).where(Escalation.ticket_id.in_(ticket_ids))
        return set((await self.session.execute(stmt)).scalars())

    async def for_workflow(self, workflow_id: str) -> Escalation | None:
        stmt = select(Escalation).where(Escalation.workflow_id == workflow_id).limit(1)
        return (await self.session.execute(stmt)).scalars().first()

    async def list_for_ticket(self, ticket_id: str) -> list[Escalation]:
        stmt = (
            select(Escalation)
            .where(Escalation.ticket_id == ticket_id)
            .order_by(Escalation.created_at)
        )
        return list((await self.session.execute(stmt)).scalars())
