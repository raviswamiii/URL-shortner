"""Owner-only commands, run on the server with database access (ADR-014).

    python -m app.cli grant-super-admin owner@example.com
    python -m app.cli revoke-super-admin owner@example.com

The super_admin role can only be granted or revoked here, never through the HTTP API. The account
must already exist (sign up on the site first).
"""

import argparse
import asyncio
import sys

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import async_session_factory, engine
from app.models import User
from app.schemas import normalize_email


class CliError(Exception):
    """A command that can't be carried out; the message is printed for the operator."""


async def _find_account(db: AsyncSession, raw_email: str) -> User:
    try:
        email = normalize_email(raw_email)
    except ValueError as exc:
        raise CliError(str(exc)) from exc
    user = await db.scalar(select(User).where(User.email == email))
    if user is None or user.deleted_at is not None:
        raise CliError(f"No active account uses {email}. Sign up on the site first.")
    return user


async def grant_super_admin(db: AsyncSession, raw_email: str) -> str:
    user = await _find_account(db, raw_email)
    if user.blocked_at is not None:
        raise CliError(f"{user.email} is blocked. Unblock it first.")
    if user.role == "super_admin":
        raise CliError(f"{user.email} is already a super admin.")
    user.role = "super_admin"
    # A super admin never needs the temporary-password step meant for created admins.
    user.must_change_password = False
    await db.commit()
    return f"{user.email} is now a super admin."


async def revoke_super_admin(db: AsyncSession, raw_email: str) -> str:
    user = await _find_account(db, raw_email)
    if user.role != "super_admin":
        raise CliError(f"{user.email} is not a super admin.")
    remaining = await db.scalar(
        select(func.count())
        .select_from(User)
        .where(User.role == "super_admin", User.deleted_at.is_(None), User.id != user.id)
    )
    if not remaining:
        raise CliError("Refusing to remove the last super admin. Grant another one first.")
    user.role = "user"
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
