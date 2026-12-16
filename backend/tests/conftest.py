"""Shared test fixtures.

PostgreSQL integration tests use `pg_session` / `api_client`. They run against TEST_DATABASE_URL
(a separate, migrated database such as `shrto9_test`) and are skipped when it is not set. Each
test runs inside one transaction that is rolled back, so tests never leave data behind.
"""

from collections.abc import AsyncIterator, Awaitable, Callable

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

from app.config import settings
from app.database import get_db
from app.routes import (
    anon_rate_limiter,
    contact_rate_limiter,
    login_rate_limiter,
    register_rate_limiter,
)
from main import create_app

RATE_LIMITERS = (anon_rate_limiter, login_rate_limiter, register_rate_limiter, contact_rate_limiter)
TEST_ORIGIN = "http://localhost:3000"

ClientFactory = Callable[[], Awaitable[AsyncClient]]


@pytest.fixture(autouse=True)
def _reset_rate_limiters() -> None:
    for limiter in RATE_LIMITERS:
        limiter.reset()
    yield
    for limiter in RATE_LIMITERS:
        limiter.reset()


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
