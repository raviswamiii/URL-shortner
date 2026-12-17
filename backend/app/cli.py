"""Owner-only commands, run on the server with database access (ADR-014).

    python -m app.cli grant-super-admin owner@example.com
    python -m app.cli revoke-super-admin owner@example.com

The super_admin role can only be granted or revoked here, never through the HTTP API. The account
must already exist (sign up on the site first). Each change is written to the activity log, with
"Owner server command" as the actor.
"""

import argparse
import asyncio
import sys

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.admin.audit import record_owner_command
from app.database import async_session_factory, engine
from app.models import User
from app.schemas import normalize_email


class CliError(Exception):
    """A command that can't be carried out; the message is printed for the operator."""


async def _find_account(db: AsyncSession, raw_email: str, *, lock: bool = False) -> User:
    try:
        email = normalize_email(raw_email)
    except ValueError as exc:
        raise CliError(str(exc)) from exc
    query = select(User).where(User.email == email)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    user = await db.scalar(query)
    if user is None or user.deleted_at is not None:
        raise CliError(f"No active account uses {email}. Sign up on the site first.")
    return user


async def grant_super_admin(db: AsyncSession, raw_email: str) -> str:
    # Locked so an admin can't block or change this account between the checks and the commit.
    user = await _find_account(db, raw_email, lock=True)
    if user.blocked_at is not None:
        raise CliError(f"{user.email} is blocked. Unblock it first.")
    if user.role == "super_admin":
        raise CliError(f"{user.email} is already a super admin.")
    previous = user.role
    user.role = "super_admin"
    # A super admin never needs the temporary-password step meant for created admins.
    user.must_change_password = False
    record_owner_command(db, "super_admin.grant", user, {"from": previous, "to": "super_admin"})
    await db.commit()
    return f"{user.email} is now a super admin."


async def revoke_super_admin(db: AsyncSession, raw_email: str) -> str:
    user = await _find_account(db, raw_email)
    # Lock every super admin row (in id order, so two runs can't deadlock) and decide on what the
    # lock returns: two revokes started at once run one after the other, and the second sees the
    # first one's result, so together they can't remove the last two super admins.
    super_admin_ids = (
        await db.scalars(
            select(User.id)
            .where(User.role == "super_admin", User.deleted_at.is_(None))
            .order_by(User.id)
            .with_for_update()
        )
    ).all()
    if user.id not in super_admin_ids:
        raise CliError(f"{user.email} is not a super admin.")
    if len(super_admin_ids) == 1:
        raise CliError("Refusing to remove the last super admin. Grant another one first.")
    user.role = "user"
    record_owner_command(db, "super_admin.revoke", user, {"from": "super_admin", "to": "user"})
    await db.commit()
    return f"{user.email} is no longer a super admin (role: user)."


COMMANDS = {
    "grant-super-admin": grant_super_admin,
    "revoke-super-admin": revoke_super_admin,
}


async def _run(command: str, email: str) -> str:
    try:
        async with async_session_factory() as db:
            return await COMMANDS[command](db, email)
    finally:
        await engine.dispose()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.cli", description=__doc__.split("\n")[0])
    parser.add_argument("command", choices=sorted(COMMANDS))
    parser.add_argument("email")
    args = parser.parse_args(argv)
    try:
        print(asyncio.run(_run(args.command, args.email)))
    except CliError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
