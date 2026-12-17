"""Owner CLI: granting and revoking super admin (ADR-014). PostgreSQL integration tests."""

from datetime import UTC, datetime

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.cli import CliError, grant_super_admin, revoke_super_admin
from app.models import User


async def _user(session: AsyncSession, name: str, **fields: object) -> User:
    user = User(name=name, email=f"{name}@example.com", password_hash="x", **fields)
    session.add(user)
    await session.commit()
    return user


async def test_grant_and_revoke_super_admin(pg_session: AsyncSession) -> None:
    sara = await _user(pg_session, "sara")
    otto = await _user(pg_session, "otto", role="admin", must_change_password=True)

    assert await grant_super_admin(pg_session, " SARA@example.com ") == (
        "sara@example.com is now a super admin."
    )
    assert sara.role == "super_admin"
    with pytest.raises(CliError, match="already a super admin"):
        await grant_super_admin(pg_session, "sara@example.com")

    # The last super admin can't be removed.
    with pytest.raises(CliError, match="last super admin"):
        await revoke_super_admin(pg_session, "sara@example.com")

    await grant_super_admin(pg_session, "otto@example.com")
    assert otto.role == "super_admin"
    assert otto.must_change_password is False

    assert "no longer a super admin" in await revoke_super_admin(pg_session, "sara@example.com")
    assert sara.role == "user"
    with pytest.raises(CliError, match="not a super admin"):
        await revoke_super_admin(pg_session, "sara@example.com")
    with pytest.raises(CliError, match="last super admin"):
        await revoke_super_admin(pg_session, "otto@example.com")


async def test_grant_refuses_missing_deleted_and_blocked_accounts(pg_session: AsyncSession) -> None:
    await _user(pg_session, "gone", deleted_at=datetime.now(UTC))
    await _user(pg_session, "held", blocked_at=datetime.now(UTC))

    with pytest.raises(CliError, match="No active account"):
        await grant_super_admin(pg_session, "nobody@example.com")
    with pytest.raises(CliError, match="No active account"):
        await grant_super_admin(pg_session, "gone@example.com")
    with pytest.raises(CliError, match="blocked"):
        await grant_super_admin(pg_session, "held@example.com")
    with pytest.raises(CliError, match="valid email"):
        await grant_super_admin(pg_session, "not-an-email")
