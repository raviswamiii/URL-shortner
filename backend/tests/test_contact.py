"""Contact page messages against real PostgreSQL (see conftest.py; skipped without a test DB)."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ContactMessage
from app.routes import contact_rate_limiter
from tests.conftest import ClientFactory


def _message(**overrides: Any) -> dict[str, Any]:
    return {
        "name": "  Ana Lima ",
        "email": " Ana@Example.com ",
        "topic": "Plans and billing",
        "message": "  Do you offer yearly billing for teams?  ",
        **overrides,
    }


async def test_contact_message_is_stored_trimmed(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    client = await api_client()

    res = await client.post("/api/v1/contact", json=_message())

    assert res.status_code == 201, res.text
    assert res.json() == {"status": "received"}
    stored = (await pg_session.execute(select(ContactMessage))).scalars().all()
    assert len(stored) == 1
    assert stored[0].name == "Ana Lima"
    assert stored[0].email == "ana@example.com"
    assert stored[0].topic == "Plans and billing"
    assert stored[0].message == "Do you offer yearly billing for teams?"
    assert stored[0].created_at is not None


async def test_contact_message_validation(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    client = await api_client()

    for overrides in [
        {"name": "   "},
        {"name": "x" * 121},
        {"email": "not-an-email"},
        {"topic": "Something else"},
        {"message": "too short"},
        {"message": "x" * 5001},
    ]:
        res = await client.post("/api/v1/contact", json=_message(**overrides))
        assert res.status_code == 422, (overrides, res.text)

    stored = (await pg_session.execute(select(ContactMessage))).scalars().all()
    assert stored == []


async def test_contact_messages_are_rate_limited_per_ip(api_client: ClientFactory) -> None:
    client = await api_client()
    original_limit = contact_rate_limiter.max_requests
    contact_rate_limiter.max_requests = 2
    try:
        for _ in range(2):
            assert (await client.post("/api/v1/contact", json=_message())).status_code == 201

        limited = await client.post("/api/v1/contact", json=_message())
        assert limited.status_code == 429
        assert int(limited.headers["retry-after"]) > 0
        assert "Try again in" in limited.json()["detail"]
    finally:
        contact_rate_limiter.max_requests = original_limit
