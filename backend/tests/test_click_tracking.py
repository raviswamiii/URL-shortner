"""Click recording on redirects and click counts in the link APIs (Phase 5, ADR-016).

PostgreSQL tests use `api_client`, which writes clicks into the rolled-back test transaction.
The unit tests at the top need no database.
"""

import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from typing import Any, cast

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.requests import Request

from app.database import get_db
from app.models import Click, Link, User
from app.tracking import recorder
from app.tracking.geo import GeoLookup
from app.tracking.recorder import ClickWriter, build_click, get_click_recorder, record_click
from main import create_app
from tests.conftest import ClientFactory, sign_up

IPHONE = (
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 "
    "(KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
)
WINDOWS_CHROME = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/126.0.0.0 Safari/537.36"
)
GOOGLEBOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"
WHATSAPP = "WhatsApp/2.23.20.0"


def _request(headers: dict[str, str], client_ip: str) -> Request:
    return Request(
        {
            "type": "http",
            "method": "GET",
            "path": "/abc1234",
            "headers": [(k.lower().encode(), v.encode()) for k, v in headers.items()],
            "client": (client_ip, 50000),
        }
    )


class _BerlinReader:
    def get(self, ip_address: str) -> object:
        return {"country": {"iso_code": "DE"}, "city": {"names": {"en": "Berlin"}}}


def test_build_click_fills_every_field() -> None:
    request = _request(
        {
            "User-Agent": WINDOWS_CHROME,
            "Referer": "https://news.example.org/story",
            "Accept-Language": "de-DE,de;q=0.9",
        },
        "8.8.8.8",
    )
    click = build_click(42, request, GeoLookup(None, reader=_BerlinReader()))
    assert click is not None
    assert (
        click.link_id,
        click.referrer_host,
        click.country_code,
        click.city,
        click.language,
        click.device_type,
        click.os,
        click.browser,
    ) == (42, "news.example.org", "DE", "Berlin", "de-DE", "desktop", "Windows", "Chrome")


def test_build_click_handles_a_request_with_no_headers() -> None:
    click = build_click(7, _request({}, "127.0.0.1"), GeoLookup(None))
    assert click is not None
    assert (click.referrer_host, click.country_code, click.language, click.device_type) == (
        None,
        None,
        None,
        "other",
    )


def test_build_click_skips_bots() -> None:
    assert build_click(1, _request({"User-Agent": GOOGLEBOT}, "8.8.8.8"), GeoLookup(None)) is None


async def test_record_click_logs_and_swallows_database_errors(
    caplog: pytest.LogCaptureFixture,
) -> None:
    class FailingSession:
        async def __aenter__(self) -> "FailingSession":
            return self

        async def __aexit__(self, *exc_info: object) -> None:
            return None

        def add_all(self, _clicks: list[Click]) -> None:
            return None

        async def flush(self) -> None:
            raise OperationalError("INSERT", {}, Exception("connection refused"))

    await record_click(cast(Any, FailingSession), Click(link_id=1, device_type="other"))
    assert "Could not record a click: OperationalError" in caplog.text


# Click writer (batches) -----------------------------------------------------------------------


class _RecordingSession:
    """Stands in for a database session and keeps each committed batch."""

    def __init__(self, batches: list[list[Click]], fail: bool = False) -> None:
        self.batches = batches
        self.fail = fail
        self.pending: list[Click] = []

    async def __aenter__(self) -> "_RecordingSession":
        return self

    async def __aexit__(self, *exc_info: object) -> None:
        return None

    def add_all(self, clicks: list[Click]) -> None:
        self.pending = list(clicks)

    async def flush(self) -> None:
        return None

    async def execute(self, *_args: object) -> None:
        """The rollup statements (tests/test_account_rollups.py covers them on PostgreSQL)."""
        return None

    async def commit(self) -> None:
        if self.fail:
            raise OperationalError("INSERT", {}, Exception("connection refused"))
        self.batches.append(self.pending)


def _writer(batches: list[list[Click]], fail: bool = False, **options: Any) -> ClickWriter:
    # _RecordingSession stands in for AsyncSession; it has only what the writer calls.
    session_factory = cast(Any, lambda: _RecordingSession(batches, fail))
    return ClickWriter(lambda: session_factory, **options)


def _clicks_for(count: int) -> list[Click]:
    return [Click(link_id=index, device_type="desktop") for index in range(count)]


async def test_click_writer_saves_waiting_clicks_in_one_transaction() -> None:
    batches: list[list[Click]] = []
    writer = _writer(batches)
    clicks = _clicks_for(3)
    for click in clicks:
        await writer.record(click)
    await writer.close()
    assert batches == [clicks]


async def test_click_writer_splits_large_batches_and_keeps_every_click() -> None:
    batches: list[list[Click]] = []
    writer = _writer(batches, max_batch=2)
    clicks = _clicks_for(5)
    for click in clicks:
        await writer.record(click)
    await writer.close()
    assert [len(batch) for batch in batches] == [2, 2, 1]
    assert [click for batch in batches for click in batch] == clicks


async def test_click_writer_writes_after_the_delay_without_waiting_for_more() -> None:
    batches: list[list[Click]] = []
    writer = _writer(batches, max_delay=0.05)
    [click] = _clicks_for(1)
    await writer.record(click)
    for _ in range(50):  # up to 1 second
        if batches:
            break
        await asyncio.sleep(0.02)
    assert batches == [[click]]
    await writer.close()


async def test_click_writer_drops_and_reports_clicks_beyond_the_limit(
    caplog: pytest.LogCaptureFixture,
) -> None:
    batches: list[list[Click]] = []
    writer = _writer(batches, max_pending=2)
    clicks = _clicks_for(3)
    for click in clicks:
        await writer.record(click)
    with caplog.at_level(logging.WARNING, logger="app.tracking.recorder"):
        await writer.close()
    assert batches == [clicks[:2]]
    assert "Dropped 1 clicks: too many were waiting to be saved." in caplog.text


async def test_click_writer_logs_a_failed_batch(
    caplog: pytest.LogCaptureFixture,
) -> None:
    batches: list[list[Click]] = []
    writer = _writer(batches, fail=True)
    for click in _clicks_for(2):
        await writer.record(click)
    with caplog.at_level(logging.ERROR, logger="app.tracking.recorder"):
        await writer.close()
    assert batches == []
    assert "Could not record 2 clicks: OperationalError" in caplog.text
    await writer.close()  # closing twice is harmless


# PostgreSQL ---------------------------------------------------------------------------------------


async def _make_link(client: AsyncClient, url: str = "https://example.com/a") -> dict:
    res = await client.post("/api/v1/links", json={"url": url})
    assert res.status_code == 201, res.text
    return res.json()


async def _clicks(session: AsyncSession, *link_ids: int) -> list[Click]:
    # populate_existing reloads server defaults (clicked_at) instead of lazy-loading them.
    result = await session.scalars(
        select(Click).where(Click.link_id.in_(link_ids)).execution_options(populate_existing=True)
    )
    return list(result.all())


async def test_active_redirect_records_one_anonymous_click(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    uma, _ = await sign_up(api_client, "uma")
    link = await _make_link(uma)
    visitor = await api_client()

    res = await visitor.get(
        f"/{link['short_code']}",
        follow_redirects=False,
        headers={
            "User-Agent": IPHONE,
            "Referer": "https://www.Example.com/post?id=7",
            "Accept-Language": "en-US,en;q=0.9",
        },
    )

    assert res.status_code == 302
    assert res.headers["location"] == "https://example.com/a"
    assert res.headers["cache-control"] == "no-store"
    assert "set-cookie" not in res.headers
    [click] = await _clicks(pg_session, link["id"])
    assert (click.referrer_host, click.language) == ("example.com", "en-US")
    assert (click.device_type, click.os, click.browser) == ("mobile", "iOS", "Mobile Safari")
    # The test client connects from 127.0.0.1, which has no location.
    assert (click.country_code, click.city) == (None, None)
    assert click.clicked_at is not None
    assert set(Click.__table__.columns.keys()) == {
        "id",
        "link_id",
        "clicked_at",
        "referrer_host",
        "country_code",
        "city",
        "language",
        "device_type",
        "os",
        "browser",
    }


async def test_links_that_do_not_redirect_record_nothing(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    uma, _ = await sign_up(api_client, "uma")
    bob, bob_id = await sign_up(api_client, "bob")
    deleted = await _make_link(uma, "https://example.com/deleted")
    disabled = await _make_link(uma, "https://example.com/disabled")
    expired = await _make_link(uma, "https://example.com/expired")
    owner_blocked = await _make_link(bob, "https://example.com/blocked")
    past = datetime.now(UTC) - timedelta(days=1)
    for link_id, field in (
        (deleted["id"], "deleted_at"),
        (disabled["id"], "disabled_at"),
        (expired["id"], "expires_at"),
    ):
        setattr(await pg_session.get(Link, link_id), field, past)
    owner = await pg_session.get(User, bob_id)
    assert owner is not None
    owner.blocked_at = past
    await pg_session.commit()

    visitor = await api_client()
    for link in (deleted, disabled, expired, owner_blocked):
        res = await visitor.get(f"/{link['short_code']}", follow_redirects=False)
        assert res.status_code == 410
    assert (await visitor.get("/nosuch99", follow_redirects=False)).status_code == 404

    ids = [link["id"] for link in (deleted, disabled, expired, owner_blocked)]
    assert await _clicks(pg_session, *ids) == []


async def test_bots_and_link_previews_are_redirected_but_not_counted(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    uma, _ = await sign_up(api_client, "uma")
    link = await _make_link(uma)
    visitor = await api_client()
    for agent in (GOOGLEBOT, WHATSAPP):
        res = await visitor.get(
            f"/{link['short_code']}", follow_redirects=False, headers={"User-Agent": agent}
        )
        assert res.status_code == 302
    assert await _clicks(pg_session, link["id"]) == []


async def test_redirect_survives_a_failing_recorder(
    pg_session: AsyncSession, caplog: pytest.LogCaptureFixture
) -> None:
    """A test app without the api_client override gets conftest's refusing factory."""
    link = Link(short_code="recfail1", original_url="https://example.com/x")
    pg_session.add(link)
    await pg_session.flush()
    app = create_app()

    async def override_get_db() -> AsyncIterator[AsyncSession]:
        yield pg_session

    app.dependency_overrides[get_db] = override_get_db
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://localhost:8000"
    ) as client:
        with caplog.at_level(logging.ERROR, logger="app.tracking.recorder"):
            res = await client.get("/recfail1", follow_redirects=False)
            await app.state.click_writer.close()  # what the server does at shutdown

    assert res.status_code == 302
    assert "Could not record a click: RuntimeError" in caplog.text
    assert await _clicks(pg_session, link.id) == []


async def test_redirect_releases_its_session_before_the_click_is_recorded(
    pg_session: AsyncSession,
) -> None:
    """A redirect holds at most one pooled connection at a time.

    Its own session must close before the click is handed over for writing, which needs another
    connection. Otherwise, under load, every connection ends up held by a sent redirect waiting
    for its click and the pool deadlocks (found by the Phase 10 redirect benchmark).
    """
    link = Link(short_code="poolsafe", original_url="https://example.com/p")
    pg_session.add(link)
    await pg_session.flush()
    events: list[str] = []
    app = create_app()

    async def override_get_db() -> AsyncIterator[AsyncSession]:
        try:
            yield pg_session
        finally:
            events.append("redirect session closed")

    @asynccontextmanager
    async def click_session() -> AsyncIterator[AsyncSession]:
        yield pg_session

    async def record(click: Click) -> None:
        events.append("click handed over")
        await record_click(click_session, click)

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_click_recorder] = lambda: record
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://localhost:8000"
    ) as client:
        res = await client.get("/poolsafe", follow_redirects=False)

    assert res.status_code == 302
    assert events == ["redirect session closed", "click handed over"]
    assert len(await _clicks(pg_session, link.id)) == 1


async def test_click_writer_saves_redirect_clicks_with_the_visit_time(
    pg_session: AsyncSession,
) -> None:
    """The app's own writer (no test override) saves clicks in one batch, timed at the visit."""
    link = Link(short_code="batched1", original_url="https://example.com/b")
    pg_session.add(link)
    await pg_session.flush()
    app = create_app()

    async def override_get_db() -> AsyncIterator[AsyncSession]:
        yield pg_session

    @asynccontextmanager
    async def click_session() -> AsyncIterator[AsyncSession]:
        yield pg_session

    app.dependency_overrides[get_db] = override_get_db
    # A long delay, so the clicks are still waiting when checked below.
    app.state.click_writer = ClickWriter(lambda: click_session, max_delay=60)
    before = datetime.now(UTC)
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://localhost:8000"
    ) as client:
        for _ in range(3):
            res = await client.get("/batched1", follow_redirects=False)
            assert res.status_code == 302
    after = datetime.now(UTC)
    assert await _clicks(pg_session, link.id) == []  # still waiting in memory
    await app.state.click_writer.close()

    clicks = await _clicks(pg_session, link.id)
    assert len(clicks) == 3
    assert all(before <= click.clicked_at <= after for click in clicks)


async def test_redirect_survives_unreadable_click_details(
    api_client: ClientFactory, pg_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    def broken(_user_agent: str | None) -> None:
        raise ValueError("parser bug")

    monkeypatch.setattr(recorder, "describe_device", broken)
    uma, _ = await sign_up(api_client, "uma")
    link = await _make_link(uma)
    visitor = await api_client()
    res = await visitor.get(f"/{link['short_code']}", follow_redirects=False)
    assert res.status_code == 302
    assert await _clicks(pg_session, link["id"]) == []


async def _visit(client: AsyncClient, short_code: str, times: int) -> None:
    for _ in range(times):
        assert (await client.get(f"/{short_code}", follow_redirects=False)).status_code == 302


async def test_click_counts_in_owner_and_admin_apis(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    uma, uma_id = await sign_up(api_client, "uma")
    bob, _ = await sign_up(api_client, "bob")
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    popular = await _make_link(uma, "https://example.com/popular")
    quiet = await _make_link(uma, "https://example.com/quiet")
    bobs = await _make_link(bob, "https://example.com/bob")
    assert popular["click_count"] == 0  # a new link has no clicks

    visitor = await api_client()
    await _visit(visitor, popular["short_code"], 2)
    await _visit(visitor, bobs["short_code"], 3)

    # Owner: list, detail and edit answers; another user's clicks never appear.
    items = (await uma.get("/api/v1/links")).json()["items"]
    assert {item["id"]: item["click_count"] for item in items} == {
        popular["id"]: 2,
        quiet["id"]: 0,
    }
    assert (await uma.get(f"/api/v1/links/{popular['id']}")).json()["click_count"] == 2
    patched = await uma.patch(f"/api/v1/links/{popular['id']}", json={"tags": ["promo"]})
    assert patched.status_code == 200, patched.text
    assert patched.json()["click_count"] == 2
    bob_items = (await bob.get("/api/v1/links")).json()["items"]
    assert [(item["id"], item["click_count"]) for item in bob_items] == [(bobs["id"], 3)]

    # Admin: links list, one user's links, recent links on the overview, moderation answers.
    listed = (await admin.get("/api/v1/admin/links", params={"page_size": 100})).json()["items"]
    counts = {item["id"]: item["click_count"] for item in listed}
    assert (counts[popular["id"]], counts[quiet["id"]], counts[bobs["id"]]) == (2, 0, 3)
    user_links = (await admin.get(f"/api/v1/admin/users/{uma_id}/links")).json()["items"]
    assert {item["id"]: item["click_count"] for item in user_links} == {
        popular["id"]: 2,
        quiet["id"]: 0,
    }
    recent = (await admin.get("/api/v1/admin/stats")).json()["recent_links"]
    assert {item["id"]: item["click_count"] for item in recent}[bobs["id"]] == 3
    disabled = await admin.post(f"/api/v1/admin/links/{bobs['id']}/disable")
    assert disabled.status_code == 200, disabled.text
    assert disabled.json()["click_count"] == 3
