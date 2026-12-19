"""The analytics overview read from each account's rollups (Phase 10, ADR-023).

The rollup path must give exactly the answer of counting the live links' clicks directly (the
path single links still use), in every time zone, across daylight-saving changes and with
deleted links. PostgreSQL integration tests (see conftest.py).
"""

import random
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.analytics.account_counts import on_quarter_hours
from app.analytics.queries import AnalyticsQuery, fetch_analytics, owner_scope
from app.analytics.schemas import AnalyticsRange, AnalyticsResponse, Interval
from app.cli import _parser
from app.models import Click, Link
from app.tracking import rollups
from app.tracking.recorder import write_clicks
from app.tracking.retention import purge_old_clicks
from tests.conftest import ClientFactory, sign_up

REFERRERS = [None, *(f"site-{n:02}.example" for n in range(13))]
PLACES = [(None, None), ("FR", "Paris"), ("US", "Paris"), ("DE", "Berlin"), ("IN", None)]
LANGUAGES = [None, "en", "de", "hi"]
DEVICES = ["desktop", "mobile", "tablet", "other"]
BROWSERS = [None, "Chrome", "Firefox", "Safari"]
SYSTEMS = [None, "Windows", "Android", "iOS"]


def _random_click(rng: random.Random, link_id: int, first: datetime, days: int) -> Click:
    country, city = rng.choice(PLACES)
    return Click(
        link_id=link_id,
        clicked_at=first + timedelta(minutes=rng.randrange(days * 24 * 60)),
        referrer_host=rng.choice(REFERRERS),
        country_code=country,
        city=city,
        language=rng.choice(LANGUAGES),
        device_type=rng.choice(DEVICES),
        os=rng.choice(SYSTEMS),
        browser=rng.choice(BROWSERS),
    )


async def _write(session: AsyncSession, clicks: list[Click]) -> None:
    """Save clicks as the click writer does: insert, then count them into the rollups."""
    session.add_all(clicks)
    await session.flush()
    await rollups.add_clicks(session, [click.id for click in clicks])


async def _new_link(client: Any, path: str) -> int:
    res = await client.post("/api/v1/links", json={"url": f"https://example.com/{path}"})
    assert res.status_code == 201, res.text
    return res.json()["id"]


async def _overview(
    session: AsyncSession,
    user_id: int,
    start: date,
    end: date,
    tz: str,
    interval: Interval = "day",
    *,
    from_rollups: bool,
) -> AnalyticsResponse:
    period = AnalyticsRange(start=start, end=end, tz=tz, interval=interval)
    query = AnalyticsQuery(
        owner_scope(user_id), period, account_id=user_id if from_rollups else None
    )
    return await fetch_analytics(session, query, include_top_links=True)


async def _snapshot(session: AsyncSession) -> tuple[list[Any], list[Any]]:
    """Every rollup row: quarter hours, then daily values."""
    times = await session.execute(
        text("SELECT user_id, bucket_start, clicks FROM account_click_times ORDER BY 1, 2")
    )
    values = await session.execute(
        text(
            "SELECT user_id, day, dimension, value, country_code, clicks FROM account_click_values "
            "ORDER BY 1, 2, 3, 4 NULLS FIRST, 5 NULLS FIRST"
        )
    )
    return [tuple(row) for row in times], [tuple(row) for row in values]


@pytest.fixture
async def accounts(
    pg_session: AsyncSession, api_client: ClientFactory
) -> AsyncIterator[dict[str, int]]:
    """Ana (three links, one deleted after it was clicked), Bob (one link), an anonymous link,
    and 1,200 random clicks from 2026-01-20 to 2026-04-10 (New York's clocks changed on 8 March),
    plus clicks recorded on the deleted link after its deletion."""
    ana, ana_id = await sign_up(api_client, "ana")
    bob, bob_id = await sign_up(api_client, "bob")
    first, second, deleted = [await _new_link(ana, path) for path in ("a", "b", "c")]
    bobs = await _new_link(bob, "d")
    anonymous = Link(short_code="anon-rollup", original_url="https://example.com/anon")
    pg_session.add(anonymous)
    await pg_session.flush()

    rng = random.Random(2026)
    start = datetime(2026, 1, 20, tzinfo=UTC)
    links = [first, second, second, deleted, bobs, anonymous.id]
    clicks = [_random_click(rng, rng.choice(links), start, 80) for _ in range(1200)]
    await _write(pg_session, clicks)
    assert (await ana.delete(f"/api/v1/links/{deleted}")).status_code == 204
    await _write(pg_session, [_random_click(rng, deleted, start, 80) for _ in range(40)])
    yield {"ana": ana_id, "bob": bob_id, "deleted": deleted, "anonymous": anonymous.id}


@pytest.mark.parametrize(
    "tz",
    [
        "UTC",
        "Asia/Kolkata",  # +05:30
        "Asia/Kathmandu",  # +05:45
        "America/New_York",  # daylight saving starts on 2026-03-08
        "Pacific/Chatham",  # +13:45
    ],
)
@pytest.mark.parametrize(
    ("start", "end", "interval"),
    [
        (date(2026, 3, 6), date(2026, 3, 10), "day"),  # a few days across New York's change
        (date(2026, 1, 25), date(2026, 4, 5), "week"),  # ten weeks, months cut at both ends
        (date(2026, 2, 1), date(2026, 3, 31), "month"),  # two whole months
        (date(2026, 3, 8), date(2026, 3, 8), "day"),  # one local day: no whole UTC day inside
    ],
)
async def test_the_rollups_give_the_same_overview_as_the_clicks(
    pg_session: AsyncSession,
    accounts: dict[str, int],
    tz: str,
    start: date,
    end: date,
    interval: Interval,
) -> None:
    ana = accounts["ana"]
    live = await _overview(pg_session, ana, start, end, tz, interval, from_rollups=False)
    rolled = await _overview(pg_session, ana, start, end, tz, interval, from_rollups=True)

    assert live.total_clicks > 0
    assert rolled.model_dump() == live.model_dump()


async def test_the_overview_reads_the_rollups(
    pg_session: AsyncSession, accounts: dict[str, int]
) -> None:
    """Emptying the rollups changes the overview: it doesn't count those clicks itself."""
    ana, start, end = accounts["ana"], date(2026, 1, 25), date(2026, 3, 20)
    before = await _overview(pg_session, ana, start, end, "UTC", from_rollups=True)
    await pg_session.execute(text("DELETE FROM account_click_times"))
    await pg_session.execute(text("DELETE FROM account_click_values"))
    after = await _overview(pg_session, ana, start, end, "UTC", from_rollups=True)

    assert before.total_clicks > 0
    assert sum(item.clicks for item in before.devices.items) == before.total_clicks
    assert after.total_clicks != before.total_clicks
    # In UTC the range is whole UTC days, so every value count came from the daily rollup.
    assert after.devices.items == []


async def test_anonymous_links_are_not_counted(
    pg_session: AsyncSession, accounts: dict[str, int]
) -> None:
    owners = await pg_session.execute(text("SELECT DISTINCT user_id FROM account_click_times"))
    assert {row[0] for row in owners} == {accounts["ana"], accounts["bob"]}


async def test_a_rebuild_matches_the_counts_kept_as_clicks_arrive(
    pg_session: AsyncSession, accounts: dict[str, int]
) -> None:
    kept = await _snapshot(pg_session)
    await rollups.rebuild_click_rollups(pg_session)

    assert await _snapshot(pg_session) == kept
    assert all(kept)


async def test_a_rebuild_is_not_cut_short_by_the_statement_timeout(
    pg_session: AsyncSession, accounts: dict[str, int]
) -> None:
    """The app's sessions carry a short statement timeout; a rebuild reads every click."""
    kept = await _snapshot(pg_session)
    await pg_session.execute(text("SET LOCAL statement_timeout = '5s'"))
    await rollups.rebuild_click_rollups(pg_session)

    # Switched off for the rest of the rebuild's transaction only (SET LOCAL).
    assert (await pg_session.execute(text("SHOW statement_timeout"))).scalar_one() == "0"
    assert await _snapshot(pg_session) == kept


async def test_the_click_writer_counts_what_it_saves(
    pg_session: AsyncSession, api_client: ClientFactory
) -> None:
    ana, ana_id = await sign_up(api_client, "ana")
    link_id = await _new_link(ana, "w")

    @asynccontextmanager
    async def shared_session() -> AsyncIterator[AsyncSession]:
        yield pg_session

    moment = datetime(2026, 3, 7, 10, 20, tzinfo=UTC)
    clicks = [
        Click(link_id=link_id, clicked_at=moment, device_type="mobile", referrer_host="a.example"),
        Click(link_id=link_id, clicked_at=moment, device_type="desktop"),
    ]
    await write_clicks(shared_session, clicks)

    times, values = await _snapshot(pg_session)
    assert times == [(ana_id, datetime(2026, 3, 7, 10, 15, tzinfo=UTC), 2)]
    assert {row[1] for row in values} == {date(2026, 3, 7)}
    by_value = {(row[2], row[3]): row[5] for row in values}
    assert by_value[("device_type", "mobile")] == 1
    assert by_value[("device_type", "desktop")] == 1
    assert by_value[("referrer_host", "a.example")] == 1
    assert by_value[("referrer_host", None)] == 1
    # The other five dimensions are empty on both clicks, so each has one row with 2 clicks.
    assert len(values) == 4 + 5
    assert all(
        clicks == 2
        for (dimension, _), clicks in by_value.items()
        if dimension
        not in {
            "device_type",
            "referrer_host",
        }
    )


async def test_the_purge_takes_deleted_clicks_out_of_the_rollups(
    pg_session: AsyncSession, accounts: dict[str, int]
) -> None:
    now = datetime(2026, 3, 9, 12, 0, tzinfo=UTC)
    retention_days = 2  # the cutoff, 2026-03-07 12:00 UTC, falls inside a UTC day

    result = await purge_old_clicks(
        pg_session, now=now, retention_days=retention_days, batch_size=50
    )
    purged = await _snapshot(pg_session)
    await rollups.rebuild_click_rollups(pg_session)

    assert result.count > 0
    assert purged == await _snapshot(pg_session)
    assert all(row[-1] > 0 for table in purged for row in table)
    # The days before the cutoff are gone; its own day keeps the clicks from noon on.
    assert min(row[1] for row in purged[1]) == date(2026, 3, 7)


def test_ranges_on_quarter_hours_use_the_rollups() -> None:
    assert on_quarter_hours(
        datetime(2026, 3, 7, 18, 15, tzinfo=UTC), datetime(2026, 3, 8, 0, 0, tzinfo=UTC)
    )
    assert not on_quarter_hours(datetime(2026, 3, 7, 18, 20, tzinfo=UTC))


def test_the_rebuild_command_exists() -> None:
    assert _parser().parse_args(["rebuild-click-rollups"]).command == "rebuild-click-rollups"
