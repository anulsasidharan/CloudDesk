"""Profiles, customers and everything that hangs off a customer."""

import hashlib
import logging

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError

from app.models.entities import (
    Customer,
    CustomerMemory,
    Profile,
    Subscription,
    Workspace,
)
from app.repositories.base import BaseRepository

MAX_RECALL = 10
ADMIN_ROLE = "admin"
_logger = logging.getLogger("app.repositories.people")


class ProfileConflictError(Exception):
    """A new auth user's email already belongs to a profile with a different id."""


class LastAdminError(Exception):
    """The change would leave the system without an admin."""


class ProfileRepository(BaseRepository[Profile]):
    model = Profile

    async def get_by_email(self, email: str) -> Profile | None:
        stmt = select(Profile).where(Profile.email == email.strip().lower())
        return (await self.session.execute(stmt)).scalar_one_or_none()

    async def first_with_role(self, role: str) -> Profile | None:
        stmt = select(Profile).where(Profile.role == role).order_by(Profile.email).limit(1)
        return (await self.session.execute(stmt)).scalar_one_or_none()

    async def get_or_provision(
        self, profile_id: str, email: str, full_name: str, *, default_role: str
    ) -> tuple[Profile, bool]:
        """Return ``(profile, created)`` for an authenticated user, creating it on first sight.

        Never links by email: an email held by another id raises ``ProfileConflictError``.
        The insert runs in a SAVEPOINT so a lost race (same id inserted concurrently) is
        recovered by re-selecting instead of poisoning the caller's transaction.
        """
        email = email.strip().lower()
        profile = await self.get(profile_id)
        if profile is not None:
            await self._sync_email(profile, email)
            return profile, False
        try:
            async with self.session.begin_nested():
                profile = await self.add(
                    id=profile_id, email=email, full_name=full_name, role=default_role
                )
        except IntegrityError as exc:
            self.session.expire_all()
            existing = await self.get(profile_id)
            if existing is not None:  # another request provisioned the same user first
                return existing, False
            raise ProfileConflictError(email) from exc
        return profile, True

    async def _sync_email(self, profile: Profile, email: str) -> None:
        """Follow an email change made in Supabase, but only when the new address is free."""
        if profile.email == email:
            return
        holder = await self.get_by_email(email)
        if holder is not None and holder.id != profile.id:
            _logger.warning(
                "profile %s email differs from token and the new email is taken", profile.id
            )
            return
        profile.email = email
        await self.session.flush()

    async def page(
        self, query: str = "", *, limit: int = 20, offset: int = 0
    ) -> tuple[list[Profile], int]:
        """One page of profiles (by email) plus the total that matches ``query``."""
        conditions = []
        if query.strip():
            like = f"%{query.strip().lower()}%"
            conditions.append(Profile.email.ilike(like) | Profile.full_name.ilike(like))
        total = (
            await self.session.execute(select(func.count()).select_from(Profile).where(*conditions))
        ).scalar_one()
        stmt = (
            select(Profile).where(*conditions).order_by(Profile.email).limit(limit).offset(offset)
        )
        return list((await self.session.execute(stmt)).scalars()), int(total)

    async def count_by_role(self, role: str) -> int:
        stmt = select(func.count()).select_from(Profile).where(Profile.role == role)
        return int((await self.session.execute(stmt)).scalar_one())

    async def set_role(self, profile_id: str, role: str) -> tuple[Profile, str] | None:
        """Change a role and return ``(profile, previous_role)``; ``None`` for an unknown id.

        Raises ``LastAdminError`` rather than leave zero admins. The admin rows are locked
        (``FOR UPDATE`` on Postgres; SQLite serialises writers) so two admins demoting each
        other concurrently cannot both succeed.
        """
        admin_ids = list(
            (
                await self.session.execute(
                    select(Profile.id).where(Profile.role == ADMIN_ROLE).with_for_update()
                )
            ).scalars()
        )
        profile = await self.get(profile_id)
        if profile is None:
            return None
        previous = profile.role
        if previous == role:
            return profile, previous
        if previous == ADMIN_ROLE and len(admin_ids) <= 1:
            raise LastAdminError()
        await self.session.execute(
            update(Profile).where(Profile.id == profile_id).values(role=role)
        )
        await self.session.refresh(profile)
        return profile, previous


class CustomerRepository(BaseRepository[Customer]):
    model = Customer

    async def get_by_email(self, email: str) -> Customer | None:
        stmt = select(Customer).where(Customer.email == email.strip().lower())
        return (await self.session.execute(stmt)).scalar_one_or_none()

    async def search(self, query: str = "", *, limit: int = 50, offset: int = 0) -> list[Customer]:
        stmt = select(Customer).order_by(Customer.name).limit(limit).offset(offset)
        if query.strip():
            like = f"%{query.strip().lower()}%"
            stmt = stmt.where(
                Customer.name.ilike(like)
                | Customer.company.ilike(like)
                | Customer.email.ilike(like)
            )
        return list((await self.session.execute(stmt)).scalars())

    async def page(
        self, query: str = "", *, limit: int = 20, offset: int = 0
    ) -> tuple[list[Customer], int]:
        """One page of customers (by name) plus the total that matches ``query``."""
        conditions = []
        if query.strip():
            like = f"%{query.strip().lower()}%"
            conditions.append(
                Customer.name.ilike(like)
                | Customer.company.ilike(like)
                | Customer.email.ilike(like)
            )
        total = (
            await self.session.execute(
                select(func.count()).select_from(Customer).where(*conditions)
            )
        ).scalar_one()
        stmt = (
            select(Customer).where(*conditions).order_by(Customer.name).limit(limit).offset(offset)
        )
        return list((await self.session.execute(stmt)).scalars()), int(total)

    async def get_many(self, ids: list[str]) -> dict[str, Customer]:
        if not ids:
            return {}
        stmt = select(Customer).where(Customer.id.in_(ids))
        return {c.id: c for c in (await self.session.execute(stmt)).scalars()}


class SubscriptionRepository(BaseRepository[Subscription]):
    model = Subscription

    async def get_for_customer(self, customer_id: str) -> Subscription | None:
        stmt = (
            select(Subscription)
            .where(Subscription.customer_id == customer_id)
            .order_by(Subscription.created_at.desc())
            .limit(1)
        )
        return (await self.session.execute(stmt)).scalar_one_or_none()


class WorkspaceRepository(BaseRepository[Workspace]):
    model = Workspace

    async def list_for_customer(self, customer_id: str) -> list[Workspace]:
        stmt = (
            select(Workspace).where(Workspace.customer_id == customer_id).order_by(Workspace.name)
        )
        return list((await self.session.execute(stmt)).scalars())


def content_hash(content: str) -> str:
    """Hash of whitespace-normalised, lower-cased text; the de-duplication key for notes."""
    normalised = " ".join(content.lower().split())
    return hashlib.sha256(normalised.encode("utf-8")).hexdigest()


class CustomerMemoryRepository(BaseRepository[CustomerMemory]):
    model = CustomerMemory

    async def add_note(
        self,
        customer_id: str,
        kind: str,
        content: str,
        *,
        source_ticket_id: str | None = None,
    ) -> CustomerMemory | None:
        """Store a note, or return ``None`` when an identical one exists.

        The caller is responsible for ``scrub()``-ing ``content`` first (Phase 11).
        """
        digest = content_hash(content)
        existing = await self.session.execute(
            select(CustomerMemory.id).where(
                CustomerMemory.customer_id == customer_id,
                CustomerMemory.kind == kind,
                CustomerMemory.content_hash == digest,
            )
        )
        if existing.first() is not None:
            return None
        return await self.add(
            customer_id=customer_id,
            kind=kind,
            content=content,
            content_hash=digest,
            source_ticket_id=source_ticket_id,
        )

    async def recall(self, customer_id: str, *, limit: int = MAX_RECALL) -> list[CustomerMemory]:
        stmt = (
            select(CustomerMemory)
            .where(CustomerMemory.customer_id == customer_id)
            .order_by(CustomerMemory.created_at.desc(), CustomerMemory.id)
            .limit(min(limit, MAX_RECALL))
        )
        return list((await self.session.execute(stmt)).scalars())
