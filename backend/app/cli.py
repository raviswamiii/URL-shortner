"""Owner-only commands, run on the server with database access (ADR-014).

    python -m app.cli grant-super-admin owner@example.com
    python -m app.cli revoke-super-admin owner@example.com
    python -m app.cli purge-old-clicks [--dry-run]
    python -m app.cli rebuild-click-rollups
    python -m app.cli clear-login-limits user@example.com
    python -m app.cli generate-totp-key
    python -m app.cli issue-2fa-code admin@example.com
    python -m app.cli reset-2fa --all
    python -m app.cli rotate-totp-key

The super_admin role can only be granted or revoked here, never through the HTTP API. The account
must already exist (sign up on the site first). Each change is written to the activity log, with
"Owner server command" as the actor.

`clear-login-limits` resets an account's failed-login counts (logged too).

Admin 2FA (ADR-023): `generate-totp-key` prints a new TOTP_ENCRYPTION_KEY (no database needed).
`issue-2fa-code` turns off an admin's or super admin's 2FA and prints a one-time setup code (72
hours); it is how the first super admin sets up 2FA, and how a super admin who lost their
authenticator gets back in. `reset-2fa --all` turns off 2FA for every admin account without
issuing codes (for a lost encryption key). `rotate-totp-key` re-encrypts every 2FA secret with the
current key, after the previous key was moved to TOTP_ENCRYPTION_OLD_KEYS. While admin 2FA is
switched off (`ADMIN_TWO_FACTOR_ENABLED=false`, the default) `issue-2fa-code` refuses to run.

`purge-old-clicks` deletes clicks older than CLICK_RETENTION_DAYS (default 730). Run it once a
day from the server's scheduler; `--dry-run` only counts them.

`rebuild-click-rollups` recounts every account's pre-counted clicks (the analytics overview's
rollups, ADR-023) from the clicks themselves: after loading clicks straight into the database,
or if the overview's figures are ever in doubt. Redirects keep working meanwhile, but click batches
wait for it, and on a large database (minutes) those waiting past the statement timeout are dropped
(logged): run it when traffic is low.
"""

import argparse
import asyncio
import sys
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime

from cryptography.fernet import Fernet
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.admin.audit import record_owner_cleanup, record_owner_command
from app.config import settings
from app.database import async_session_factory, engine
from app.models import ADMIN_ROLES, User
from app.rate_limit import PostgresRateLimitCounter
from app.routes import login_account_ip_rate_limiter, login_account_rate_limiter
from app.schemas import normalize_email
from app.tracking.retention import purge_old_clicks
from app.tracking.rollups import rebuild_click_rollups
from app.two_factor import TwoFactorUnavailable, reencrypt_secret, reset_two_factor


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


async def purge_clicks(db: AsyncSession, *, dry_run: bool) -> str:
    """Delete clicks older than CLICK_RETENTION_DAYS (or, with dry_run, only count them)."""
    result = await purge_old_clicks(
        db,
        now=datetime.now(UTC),
        retention_days=settings.click_retention_days,
        dry_run=dry_run,
    )
    clicks = f"{result.count:,} {'click' if result.count == 1 else 'clicks'}"
    before = result.cutoff.strftime("%Y-%m-%d %H:%M UTC")
    if dry_run:
        return f"{clicks} from before {before} would be deleted (dry run: nothing changed)."
    return f"Deleted {clicks} from before {before}."


async def rebuild_rollups(db: AsyncSession) -> str:
    """Recount the analytics overview's rollups from `clicks`."""
    await rebuild_click_rollups(db)
    await db.commit()
    return "Rebuilt the analytics rollups from the clicks."


async def clear_login_limits(db: AsyncSession, raw_email: str) -> str:
    """Reset the account's failed-login counts, from every IP (ADR-023).

    For an owner held back by an attack from many addresses while signing in from a new browser.
    The per-IP limit on all login attempts (one minute) is left alone.
    """
    user = await _find_account(db, raw_email)
    cleared = await PostgresRateLimitCounter(db).clear(
        [login_account_rate_limiter.bucket(user.email)],
        [login_account_ip_rate_limiter.bucket(user.email) + ":"],
    )
    record_owner_command(db, "login_limits.clear", user, {"counters": cleared})
    await db.commit()
    return f"Cleared the failed-login limits of {user.email} ({cleared} counters)."


def generate_totp_key() -> str:
    """A new Fernet key for TOTP_ENCRYPTION_KEY. Store it apart from database backups."""
    return Fernet.generate_key().decode()


async def issue_two_factor_code(db: AsyncSession, raw_email: str) -> str:
    """Turn off the account's 2FA and print a new one-time setup code (ADR-023).

    The code is shown here once; only its hash is stored and the log never holds it.
    """
    if not settings.admin_two_factor_enabled:
        raise CliError(
            "Admin 2FA is switched off (ADMIN_TWO_FACTOR_ENABLED=false), so there is nothing "
            "to set up."
        )
    user = await _find_account(db, raw_email, lock=True)
    if not user.is_admin:
        raise CliError(f"{user.email} is not an admin. Only admin accounts use 2FA.")
    was_enabled = user.totp_enabled_at is not None
    issued = await reset_two_factor(db, user, datetime.now(UTC))
    record_owner_command(db, "admin.2fa_reset", user, {"was_enabled": was_enabled})
    record_owner_command(db, "admin.2fa_code_issued", user, {})
    await db.commit()
    expires = issued.expires_at.strftime("%Y-%m-%d %H:%M UTC")
    return (
        f"2FA is off for {user.email}. One-time setup code (valid until {expires}):\n"
        f"{issued.code}\n"
        "Give it to the account owner privately; they enter it in the admin panel."
    )


async def reset_all_two_factor(db: AsyncSession) -> str:
    """Turn off 2FA for every admin account, without issuing setup codes.

    For a lost TOTP_ENCRYPTION_KEY: the secrets can't be read any more. Issue new codes with
    `issue-2fa-code` afterwards.
    """
    admins = (
        await db.scalars(
            select(User)
            .where(User.role.in_(ADMIN_ROLES), User.totp_secret.is_not(None))
            .order_by(User.id)
            .with_for_update()
        )
    ).all()
    for user in admins:
        await reset_two_factor(db, user, datetime.now(UTC))
        # No code is handed out: the one reset_two_factor issued is dropped unseen.
        user.totp_setup_code_hash = None
        user.totp_setup_code_expires_at = None
    record_owner_cleanup(
        db,
        "admin.2fa_reset",
        target_type="user",
        target_label="All admin accounts",
        details={"accounts": len(admins)},
    )
    await db.commit()
    return (
        f"2FA is off for {len(admins)} admin accounts. "
        "Issue setup codes with `issue-2fa-code` to let them set it up again."
    )


async def rotate_totp_key(db: AsyncSession) -> str:
    """Re-encrypt every 2FA secret with the current TOTP_ENCRYPTION_KEY (all or nothing)."""
    users = (
        await db.scalars(
            select(User).where(User.totp_secret.is_not(None)).order_by(User.id).with_for_update()
        )
    ).all()
    try:
        for user in users:
            if user.totp_secret is not None:
                user.totp_secret = reencrypt_secret(user.totp_secret)
    except TwoFactorUnavailable as exc:
        await db.rollback()
        raise CliError(f"{exc} Nothing was changed.") from None
    record_owner_cleanup(
        db,
        "totp_key.rotate",
        target_type="user",
        target_label="Admin 2FA secrets",
        details={"accounts": len(users)},
    )
    await db.commit()
    return (
        f"Re-encrypted {len(users)} 2FA secrets with the current key. "
        "The old keys can now be removed from TOTP_ENCRYPTION_OLD_KEYS."
    )


# Commands that take one account's email.
ACCOUNT_COMMANDS = {
    "grant-super-admin": grant_super_admin,
    "revoke-super-admin": revoke_super_admin,
    "clear-login-limits": clear_login_limits,
    "issue-2fa-code": issue_two_factor_code,
}
PURGE_COMMAND = "purge-old-clicks"
REBUILD_ROLLUPS_COMMAND = "rebuild-click-rollups"
GENERATE_KEY_COMMAND = "generate-totp-key"
RESET_ALL_COMMAND = "reset-2fa"
ROTATE_KEY_COMMAND = "rotate-totp-key"


async def _run(action: Callable[[AsyncSession], Awaitable[str]]) -> str:
    try:
        async with async_session_factory() as db:
            return await action(db)
    finally:
        await engine.dispose()


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.cli", description=__doc__.split("\n")[0])
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ACCOUNT_COMMANDS:
        commands.add_parser(name).add_argument("email")
    purge = commands.add_parser(
        PURGE_COMMAND, help="Delete clicks older than CLICK_RETENTION_DAYS (run it daily)."
    )
    purge.add_argument("--dry-run", action="store_true", help="Only count them.")
    commands.add_parser(
        REBUILD_ROLLUPS_COMMAND, help="Recount the analytics overview's rollups from the clicks."
    )
    commands.add_parser(GENERATE_KEY_COMMAND, help="Print a new TOTP_ENCRYPTION_KEY.")
    reset_all = commands.add_parser(
        RESET_ALL_COMMAND, help="Turn off 2FA for every admin account (lost encryption key)."
    )
    reset_all.add_argument("--all", action="store_true", required=True, dest="all_accounts")
    commands.add_parser(
        ROTATE_KEY_COMMAND, help="Re-encrypt every 2FA secret with the current key."
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    if args.command == GENERATE_KEY_COMMAND:
        print(generate_totp_key())
        return 0
    action: Callable[[AsyncSession], Awaitable[str]]
    if args.command == PURGE_COMMAND:

        def action(db: AsyncSession) -> Awaitable[str]:
            return purge_clicks(db, dry_run=args.dry_run)
    elif args.command == REBUILD_ROLLUPS_COMMAND:
        action = rebuild_rollups
    elif args.command == RESET_ALL_COMMAND:
        action = reset_all_two_factor
    elif args.command == ROTATE_KEY_COMMAND:
        action = rotate_totp_key
    else:
        command = ACCOUNT_COMMANDS[args.command]

        def action(db: AsyncSession) -> Awaitable[str]:
            return command(db, args.email)

    try:
        print(asyncio.run(_run(action)))
    except CliError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
