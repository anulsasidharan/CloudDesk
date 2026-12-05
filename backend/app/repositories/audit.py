"""Audit log (N6)."""

from sqlalchemy import func, or_, select

from app.models.entities import AuditLog
from app.repositories.base import BaseRepository


class AuditRepository(BaseRepository[AuditLog]):
    model = AuditLog

    async def page(
        self,
        *,
        actor: str | None = None,
        action: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[AuditLog], int]:
        """Newest first. ``actor`` matches the email, ``action`` matches the method or the path."""
        conditions = []
        if actor and actor.strip():
            conditions.append(func.lower(AuditLog.actor_email).like(f"%{actor.strip().lower()}%"))
        if action and action.strip():
            like = f"%{action.strip().lower()}%"
            conditions.append(
                or_(func.lower(AuditLog.method).like(like), func.lower(AuditLog.path).like(like))
            )
        total = (
            await self.session.execute(
                select(func.count()).select_from(AuditLog).where(*conditions)
            )
        ).scalar_one()
        stmt = (
            select(AuditLog)
            .where(*conditions)
            .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
            .limit(limit)
            .offset(offset)
        )
        return list((await self.session.execute(stmt)).scalars()), int(total)

    async def recent(self, *, limit: int = 100, offset: int = 0) -> list[AuditLog]:
        stmt = select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit).offset(offset)
        return list((await self.session.execute(stmt)).scalars())
