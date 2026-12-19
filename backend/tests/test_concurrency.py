"""Concurrent changes to roles and account state (security audit, 2026-12-17).

These need real, separate transactions running at the same time, which the rolled-back `pg_session`
fixture can't give. They commit rows to TEST_DATABASE_URL (never DATABASE_URL), all with emails
starting "race-", and remove them afterwards. Removing their activity log entries means switching
the append-only trigger off inside the cleanup transaction only; it is back on when that commits.
"""

import asyncio
import secrets
from collections.abc import AsyncIterator

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.cli import CliError, revoke_super_admin
from app.config import settings
from app.database import get_db
from app.models import AdminActivityLog, User
from app.security import hash_password
from main import create_app
from tests.conftest import TEST_ORIGIN, enable_two_factor

# One random credential for every account these tests create.
LOGIN_CREDENTIAL = secrets.token_urlsafe(16)
SessionFactory = async_sessionmaker[AsyncSession]


@pytest.fixture
async def committed_db() -> AsyncIterator[SessionFactory]:
    if not settings.test_database_url:
        pytest.skip("TEST_DATABASE_URL is not set; skipping PostgreSQL integration tests.")
    if settings.test_database_url == settings.database_url:
        pytest.fail("TEST_DATABASE_URL must point to a separate database, not DATABASE_URL.")

    engine = create_async_engine(settings.test_database_url, poolclass=NullPool)
    try:
        yield async_sessionmaker(engine, expire_on_commit=False)
    finally:
        async with engine.begin() as connection:
            await connection.execute(
                text(
                    "ALTER TABLE admin_activity_logs "
                    "DISABLE TRIGGER admin_activity_logs_append_only"
                )
            )
            await connection.execute(
                text(
                    "DELETE FROM admin_activity_logs "
                    "WHERE target_label LIKE 'race-%' OR admin_email LIKE 'race-%'"
                )
            )
            await connection.execute(text("DELETE FROM users WHERE email LIKE 'race-%'"))
            # Counts from these logins, and the sessions ended when they passed 2FA, were
            # committed; this is the separate test database.
            await connection.execute(text("DELETE FROM rate_limit_counters"))
            await connection.execute(text("DELETE FROM revoked_sessions"))
            await connection.execute(
                text(
                    "ALTER TABLE admin_activity_logs ENABLE TRIGGER admin_activity_logs_append_only"
                )
            )
        await engine.dispose()


async def _create_user(factory: SessionFactory, name: str, role: str = "user") -> int:
    async with factory() as session:
        user = User(
            name=name.title(),
            email=f"race-{name}@example.com",
            password_hash=hash_password(LOGIN_CREDENTIAL),
            role=role,
        )
        session.add(user)
        await session.commit()
        return user.id


async def _log_in_admin(
    clients: list[AsyncClient], app: FastAPI, factory: SessionFactory, name: str
) -> AsyncClient:
    """Sign in an admin account and pass the 2FA check, which the admin endpoints require."""
    client = AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://localhost:8000",
        headers={"Origin": TEST_ORIGIN},
    )
    clients.append(client)
    res = await client.post(
        "/api/v1/auth/login",
        json={"email": f"race-{name}@example.com", "password": LOGIN_CREDENTIAL},
    )
    assert res.status_code == 200, res.text
    client.headers["X-CSRF-Token"] = res.json()["csrf_token"]
    async with factory() as session:
        user_id = await session.scalar(
            select(User.id).where(User.email == f"race-{name}@example.com")
        )
        assert user_id is not None
        await enable_two_factor(client, session, user_id)
    return client


async def test_two_revokes_at_once_never_remove_the_last_super_admin(
    committed_db: SessionFactory,
) -> None:
    await _create_user(committed_db, "sara", role="super_admin")
    await _create_user(committed_db, "sam", role="super_admin")
    async with committed_db() as session:
        total = await session.scalar(
            select(func.count()).select_from(User).where(User.role == "super_admin")
        )
    assert total == 2, "the test database must hold no other super admins"

    async def revoke(name: str) -> str | CliError:
        async with committed_db() as session:
            try:
                return await revoke_super_admin(session, f"race-{name}@example.com")
            except CliError as exc:
                return exc

    results = await asyncio.gather(revoke("sara"), revoke("sam"))

    assert sum(isinstance(result, str) for result in results) == 1, results
    refused = [result for result in results if isinstance(result, CliError)]
    assert len(refused) == 1 and "last super admin" in str(refused[0])
    async with committed_db() as session:
        remaining = await session.scalar(
            select(func.count()).select_from(User).where(User.role == "super_admin")
        )
        logged = await session.scalar(
            select(func.count())
            .select_from(AdminActivityLog)
            .where(AdminActivityLog.action == "super_admin.revoke")
        )
    assert remaining == 1
    assert logged == 1


async def test_racing_admin_changes_are_applied_one_after_the_other(
    committed_db: SessionFactory,
) -> None:
    await _create_user(committed_db, "sara", role="super_admin")
    await _create_user(committed_db, "adam", role="admin")
    await _create_user(committed_db, "ava", role="admin")
    uma_id = await _create_user(committed_db, "uma")
    ula_id = await _create_user(committed_db, "ula")

    # Every request gets its own session and transaction, as in production.
    app = create_app()

    async def separate_session() -> AsyncIterator[AsyncSession]:
        async with committed_db() as session:
            yield session

    app.dependency_overrides[get_db] = separate_session
    clients: list[AsyncClient] = []
    try:
        sara = await _log_in_admin(clients, app, committed_db, "sara")
        adam = await _log_in_admin(clients, app, committed_db, "adam")
        ava = await _log_in_admin(clients, app, committed_db, "ava")

        # Two admins block the same account at once: one succeeds, the other is told it already
        # happened, and the log holds one entry.
        first, second = await asyncio.gather(
            adam.post(f"/api/v1/admin/users/{uma_id}/block"),
            ava.post(f"/api/v1/admin/users/{uma_id}/block"),
        )
        assert sorted([first.status_code, second.status_code]) == [200, 409]

        # A super admin promotes an account while an admin blocks it. Whichever goes first, the
        # other sees its result: never a blocked account that was just made an admin.
        promote, block = await asyncio.gather(
            sara.post(f"/api/v1/admin/super/users/{ula_id}/role", json={"role": "admin"}),
            adam.post(f"/api/v1/admin/users/{ula_id}/block"),
        )
        assert sorted([promote.status_code, block.status_code]) in ([200, 403], [200, 409])
    finally:
        for client in clients:
            await client.aclose()

    async with committed_db() as session:
        blocks = await session.scalar(
            select(func.count())
            .select_from(AdminActivityLog)
            .where(
                AdminActivityLog.action == "user.block",
                AdminActivityLog.target_id == uma_id,
            )
        )
        ula = await session.get(User, ula_id)
    assert blocks == 1
    assert ula is not None
    assert not (ula.role == "admin" and ula.blocked_at is not None)
