"""Admin writes come only from the admin panel's origins (`ADMIN_ORIGINS`, ADR-023 step 8).

The customer site and the admin panel share the session cookie and both sit in `CORS_ORIGINS`.
Without a separate list, a script running on the customer site could act for a signed-in admin.
The rest of the suite allows admin writes from `TEST_ORIGIN`; this module sets the real split.
"""

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.authorization import get_admin_session_for_write
from app.config import settings
from app.models import BlockedDomain
from tests.conftest import TEST_ORIGIN, ClientFactory, api_routes, dependency_calls, sign_up

ADMIN_ORIGIN = "http://localhost:3001"
BLOCK = {"hostname": "bad-example.com", "reason": "test"}


def separate_admin_origin(monkeypatch: pytest.MonkeyPatch) -> None:
    """Called after `sign_up`, whose 2FA verification is itself an admin write from TEST_ORIGIN."""
    monkeypatch.setattr(settings, "cors_origins", f"{TEST_ORIGIN},{ADMIN_ORIGIN}")
    monkeypatch.setattr(settings, "admin_origins", ADMIN_ORIGIN)


async def test_admin_writes_from_the_customer_site_are_refused(
    api_client: ClientFactory, pg_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    owner, _ = await sign_up(api_client, "sara", role="super_admin", session=pg_session)
    separate_admin_origin(monkeypatch)

    # The browser stamps its own origin; a script on the customer site can't change it.
    refused = await owner.post("/api/v1/admin/blocked-domains", json=BLOCK)
    assert refused.status_code == 403, refused.text
    assert refused.json() == {"detail": "Origin not allowed."}
    assert await pg_session.scalar(select(BlockedDomain.id)) is None

    allowed = await owner.post(
        "/api/v1/admin/blocked-domains", json=BLOCK, headers={"Origin": ADMIN_ORIGIN}
    )
    assert allowed.status_code == 201, allowed.text


async def test_a_missing_origin_is_refused_for_admin_writes(
    api_client: ClientFactory, pg_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    owner, _ = await sign_up(api_client, "sara", role="super_admin", session=pg_session)
    separate_admin_origin(monkeypatch)
    del owner.headers["Origin"]
    res = await owner.post("/api/v1/admin/blocked-domains", json=BLOCK)
    assert res.status_code == 403, res.text
    assert await pg_session.scalar(select(BlockedDomain.id)) is None


async def test_customer_writes_and_admin_reads_still_work_from_the_customer_site(
    api_client: ClientFactory, pg_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    owner, _ = await sign_up(api_client, "sara", role="super_admin", session=pg_session)
    separate_admin_origin(monkeypatch)
    # Only admin writes are limited; an admin's own account on the customer site still works.
    link = await owner.post("/api/v1/links", json={"url": "https://example.com/page"})
    assert link.status_code == 201, link.text
    assert (await owner.get("/api/v1/admin/stats")).status_code == 200


def test_every_admin_write_checks_the_admin_origin() -> None:
    writes = [
        (method, route)
        for route in api_routes()
        if route.path.startswith("/api/v1/admin")
        for method in route.methods or ()
        if method != "GET"
    ]
    assert writes
    for method, route in writes:
        calls = dependency_calls(route.dependant)
        assert get_admin_session_for_write in calls, (method, route.path)
