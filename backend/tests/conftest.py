"""Shared test fixtures.

PostgreSQL integration tests use `pg_session` / `api_client`. They run against TEST_DATABASE_URL
(a separate, migrated database such as `shrto9_test`) and are skipped when it is not set. Each
test runs inside one transaction that is rolled back, so tests never leave data behind.
"""

from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from typing import NoReturn

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

from app.api_keys.auth import api_key_failure_rate_limiter, api_key_rate_limiter
from app.api_keys.routes import api_key_create_rate_limiter
from app.config import settings
from app.database import get_db
from app.domains import dns_check
from app.domains.routes import domain_check_rate_limiter, domain_verify_rate_limiter
from app.models import User
from app.routes import (
    anon_rate_limiter,
    contact_rate_limiter,
    login_rate_limiter,
    password_change_rate_limiter,
    register_rate_limiter,
)
from app.tracking import recorder
from app.tracking.recorder import get_click_session_factory
from main import create_app

RATE_LIMITERS = (
    anon_rate_limiter,
    login_rate_limiter,
    register_rate_limiter,
    contact_rate_limiter,
    domain_verify_rate_limiter,
    domain_check_rate_limiter,
    api_key_rate_limiter,
    api_key_failure_rate_limiter,
    api_key_create_rate_limiter,
    password_change_rate_limiter,
)
TEST_ORIGIN = "http://localhost:3000"

ClientFactory = Callable[[], Awaitable[AsyncClient]]


@pytest.fixture(autouse=True)
def _reset_rate_limiters() -> None:
    for limiter in RATE_LIMITERS:
        limiter.reset()
    yield
    for limiter in RATE_LIMITERS:
        limiter.reset()


@pytest.fixture(autouse=True)
def _keep_clicks_out_of_the_dev_database(monkeypatch: pytest.MonkeyPatch) -> None:
    """No test may record a click through the app's real session factory (the dev database).

    `api_client` routes recording into the test transaction; every other test app gets this
    factory, whose error `record_click` logs and swallows like any recording failure.
    """

    def refuse() -> NoReturn:
        raise RuntimeError("Tests record clicks only through the api_client override.")

    monkeypatch.setattr(recorder, "async_session_factory", refuse)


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

    # Background click recording writes into the same rolled-back test transaction.
    app.dependency_overrides[get_click_session_factory] = lambda: shared_session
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


async def sign_up(
    api_client: ClientFactory,
    name: str,
    *,
    role: str = "user",
    session: AsyncSession | None = None,
) -> tuple[AsyncClient, int]:
    """Register `name`@example.com in its own client (CSRF header set) and return (client, id).

    A role other than "user" is set directly in the database, the way the owner's CLI or a super
    admin would; the public API can't assign roles.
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
    return client, user_id
