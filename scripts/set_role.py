"""Set a console user's role from the command line (``make set-role EMAIL=... ROLE=admin``).

This is the first-admin bootstrap and the recovery path. The operator needs access to the
configured database (``DATABASE_URL``). The user must already have a profile: sign up, confirm
the email, then sign in once (or rely on the database trigger). Refuses to remove the last admin
and writes an audit row (``method=CLI``, ``actor_email=system:cli``).
"""

import argparse
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.core.database import dispose_engine, session_scope
from app.repositories.audit import AuditRepository
from app.repositories.people import LastAdminError, ProfileRepository
from app.schemas.common import Role


async def set_role(email: str, role: Role) -> int:
    email = email.strip().lower()
    async with session_scope() as session:
        profiles = ProfileRepository(session)
        profile = await profiles.get_by_email(email)
        if profile is None:
            print(f"No profile for {email}. Sign up and sign in once first.")
            return 1
        try:
            changed = await profiles.set_role(profile.id, role.value)
        except LastAdminError:
            print("Refusing to remove the last admin.")
            return 1
        assert changed is not None  # the profile was just read in this transaction
        _, previous = changed
        if previous == role.value:
            print(f"{email} is already {role.value}; nothing changed.")
            return 0
        await AuditRepository(session).add(
            actor_id=None,
            actor_email="system:cli",
            method="CLI",
            path="/users/role",
            status_code=200,
            request_id=None,
            detail={
                "event": "role_changed",
                "target_user_id": profile.id,
                "from": previous,
                "to": role.value,
            },
        )
        print(f"{email}: {previous} -> {role.value}")
    return 0


async def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--email", required=True)
    parser.add_argument("--role", required=True, choices=[r.value for r in Role])
    args = parser.parse_args(argv)
    try:
        return await set_role(args.email, Role(args.role))
    finally:
        await dispose_engine()


if __name__ == "__main__":
    sys.exit(asyncio.run(main(sys.argv[1:])))
