"""Shared test fixtures.

PostgreSQL integration tests use `pg_session` / `api_client`. They run against TEST_DATABASE_URL
(a separate, migrated database such as `shrto9_test`) and are skipped when it is not set. Each
test runs inside one transaction that is rolled back, so tests never leave data behind.
"""

import base64
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from typing import NoReturn

import pytest
from cryptography.fernet import Fernet
from fastapi import APIRouter, FastAPI
from fastapi.dependencies.models import Dependant
from fastapi.routing import APIRoute
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

import main
from app import rate_limit, two_factor
from app.config import settings
from app.database import get_db
from app.domains import dns_check
from app.models import ADMIN_ROLES, Click, User
from app.rate_limit import get_rate_limit_counter
from app.tracking import recorder
from app.tracking.recorder import get_click_recorder, record_click
from main import create_app

TEST_ORIGIN = "http://localhost:3000"
# Made fresh for each test run; see `_test_totp_key`.
TEST_TOTP_KEY = Fernet.generate_key().decode()

ClientFactory = Callable[[], Awaitable[AsyncClient]]


class MemoryRateLimitCounter:
    """Rate limit counts in memory, for test apps whose database session is a fake.

    Tests on PostgreSQL (`api_client`) use the real counter: its counts are written in the
    rolled-back test transaction, so every test starts from zero.
    """

    def __init__(self) -> None:
        self.counts: dict[tuple[str, datetime], int] = {}

    async def add(self, bucket: str, window_start: datetime, expires_at: datetime) -> int:
        key = (bucket, window_start)
        self.counts[key] = self.counts.get(key, 0) + 1
        return self.counts[key]

    async def current(self, bucket: str, window_start: datetime) -> int:
        return self.counts.get((bucket, window_start), 0)

    async def clear(self, buckets: list[str], prefixes: list[str]) -> int:
        doomed = [
            key
            for key in self.counts
            if key[0] in buckets or any(key[0].startswith(prefix) for prefix in prefixes)
        ]
        for key in doomed:
            del self.counts[key]
        return len(doomed)


def use_memory_rate_limits(app: FastAPI) -> MemoryRateLimitCounter:
    """Count the app's rate limits in memory (for apps on a fake database session)."""
    counter = MemoryRateLimitCounter()
    app.dependency_overrides[get_rate_limit_counter] = lambda: counter
    return counter


def dependency_calls(dependant: Dependant) -> list[object]:
    """Every dependency a route uses, nested ones included, for tests that walk all routes."""
    calls: list[object] = []
    for dependency in dependant.dependencies:
        calls.append(dependency.call)
        calls.extend(dependency_calls(dependency))
    return calls


def api_routes() -> list[APIRoute]:
    """Every route of the routers main.py includes."""
    routers = [value for value in vars(main).values() if isinstance(value, APIRouter)]
    return [route for router in routers for route in router.routes if isinstance(route, APIRoute)]


@pytest.fixture(autouse=True)
def _keep_clicks_out_of_the_dev_database(monkeypatch: pytest.MonkeyPatch) -> None:
    """No test may record a click through the app's real session factory (the dev database).

    `api_client` routes recording into the test transaction; every other test app gets this
    factory, whose error the click writer logs and swallows like any recording failure.
    """

    def refuse() -> NoReturn:
        raise RuntimeError("Tests record clicks only through the api_client override.")

    monkeypatch.setattr(recorder, "async_session_factory", refuse)


@pytest.fixture(autouse=True)
def _test_totp_key(monkeypatch: pytest.MonkeyPatch) -> None:
    """Tests run with admin 2FA switched on (it is off by default) and encrypt 2FA secrets with
    their own key, never the one in backend/.env. test_two_factor_off.py switches 2FA off."""
    monkeypatch.setattr(settings, "admin_two_factor_enabled", True)
    monkeypatch.setattr(settings, "totp_encryption_key", TEST_TOTP_KEY)
    monkeypatch.setattr(settings, "totp_encryption_old_keys", "")


@pytest.fixture(autouse=True)
def _admin_writes_from_the_test_origin(monkeypatch: pytest.MonkeyPatch) -> None:
    """Every test sends TEST_ORIGIN, so admin writes are allowed from it here.
    test_admin_origins.py checks the real split between the customer and admin origins."""
    monkeypatch.setattr(settings, "admin_origins", TEST_ORIGIN)


@pytest.fixture(autouse=True)
def _steady_rate_limit_clock(monkeypatch: pytest.MonkeyPatch) -> None:
    """Rate limits count in fixed windows (for example per minute). One instant for the whole test
    keeps all its requests in one window, so a window ending mid-test can't reset a count and fail
    the test by chance. test_rate_limits.py sets its own clock where time has to pass."""
    instant = datetime.now(UTC)
    monkeypatch.setattr(rate_limit, "_now", lambda: instant)


@pytest.fixture(autouse=True)
def _no_real_dns(monkeypatch: pytest.MonkeyPatch) -> None:
    """No test may ask real DNS servers; domain tests install their own fake TXT lookup."""

    async def refuse(name: str) -> list[str]:
        raise RuntimeError("Tests use a fake TXT lookup.")

    monkeypatch.setattr(dns_check, "lookup_txt", refuse)


@pytest.fixture
async def pg_session() -> AsyncIterator[AsyncSession]:
    if not settings.test_database_url:
        pytest.skip("TEST_DATABASE_URL is not set; skipping PostgreSQL integration tests.")
    if settings.test_database_url == settings.database_url:
        pytest.fail("TEST_DATABASE_URL must point to a separate database, not DATABASE_URL.")

    engine = create_async_engine(settings.test_database_url, poolclass=NullPool)
    async with engine.connect() as connection:
        transaction = await connection.begin()
        # Commits inside the app release a savepoint; the outer transaction is rolled back below.
        session = AsyncSession(
            bind=connection,
            join_transaction_mode="create_savepoint",
            expire_on_commit=False,
        )
        try:
            yield session
        finally:
            await session.close()
            await transaction.rollback()
    await engine.dispose()


@pytest.fixture
async def api_client(pg_session: AsyncSession) -> AsyncIterator[ClientFactory]:
    """Factory for ASGI clients that share the test transaction (one client per user)."""
    app = create_app()

    async def override_get_db() -> AsyncIterator[AsyncSession]:
        yield pg_session

    app.dependency_overrides[get_db] = override_get_db

    @asynccontextmanager
    async def shared_session() -> AsyncIterator[AsyncSession]:
        yield pg_session

    async def record_now(click: Click) -> None:
        await record_click(shared_session, click)

    # Clicks are written at once (no batching) into the same rolled-back test transaction.
    app.dependency_overrides[get_click_recorder] = lambda: record_now
    clients: list[AsyncClient] = []

    async def make_client() -> AsyncClient:
        client = AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://localhost:8000",
            headers={"Origin": TEST_ORIGIN},
        )
        clients.append(client)
        return client

    yield make_client

    for client in clients:
        await client.aclose()


def current_totp(secret: str) -> str:
    """The authenticator code of `secret` right now."""
    key = base64.b32decode(secret + "=" * (-len(secret) % 8))
    return two_factor.hotp(key, two_factor.time_step(datetime.now(UTC)))


async def enable_two_factor(client: AsyncClient, session: AsyncSession, user_id: int) -> str:
    """Turn on 2FA for an admin directly in the database, then pass the check in `client`.

    Returns the authenticator secret. The client's session cookie then carries the 2FA stamp.
    """
    user = await session.get(User, user_id)
    assert user is not None
    secret = two_factor.new_secret()
    user.totp_secret = two_factor.encrypt_secret(secret)
    user.totp_enabled_at = datetime.now(UTC)
    user.totp_last_step = None
    await session.commit()
    res = await client.post("/api/v1/admin/two-factor/verify", json={"code": current_totp(secret)})
    assert res.status_code == 200, res.text
    return secret


async def sign_up(
    api_client: ClientFactory,
    name: str,
    *,
    role: str = "user",
    session: AsyncSession | None = None,
    with_two_factor: bool = True,
) -> tuple[AsyncClient, int]:
    """Register `name`@example.com in its own client (CSRF header set) and return (client, id).

    A role other than "user" is set directly in the database, the way the owner's CLI or a super
    admin would; the public API can't assign roles. Admin accounts also get 2FA turned on and
    passed in the client (ADR-023), unless `with_two_factor=False`.
    """
    client = await api_client()
    res = await client.post(
        "/api/v1/auth/register",
        json={
            "name": name.title(),
            "email": f"{name}@example.com",
            "password": "password123",
            "terms_accepted": True,
        },
    )
    assert res.status_code == 201, res.text
    client.headers["X-CSRF-Token"] = res.json()["csrf_token"]
    user_id = res.json()["user"]["id"]
    if role != "user":
        assert session is not None, "pass the pg_session to set a role"
        user = await session.get(User, user_id)
        assert user is not None
        user.role = role
        await session.commit()
        if role in ADMIN_ROLES and with_two_factor:
            await enable_two_factor(client, session, user_id)
    return client, user_id
