"""Analytics aggregations and endpoints (Phase 6, ADR-017).

Query tests call `fetch_analytics` with fixed past dates, so time zone and daylight-saving cases
never depend on today's date. Endpoint tests use dates relative to today, as the API requires.
"""

from datetime import UTC, date, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.analytics.queries import (
    AnalyticsQuery,
    fetch_analytics,
    link_scope,
    owner_scope,
    period_starts,
)
from app.analytics.schemas import AnalyticsRange, AnalyticsResponse, Interval
from app.models import Click, Link
from tests.conftest import ClientFactory, sign_up

WINDOWS_CHROME = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/126.0.0.0 Safari/537.36"
)

# --- Periods without a database ---


def test_day_periods_cover_every_day_inclusive() -> None:
    assert period_starts(date(2026, 2, 27), date(2026, 3, 2), "day") == [
        date(2026, 2, 27),
        date(2026, 2, 28),
        date(2026, 3, 1),
        date(2026, 3, 2),
    ]


def test_week_periods_start_on_the_monday_before_the_range() -> None:
    # 2026-03-01 is a Sunday; its week started on Monday 2026-02-23.
    assert period_starts(date(2026, 3, 1), date(2026, 3, 16), "week") == [
        date(2026, 2, 23),
        date(2026, 3, 2),
        date(2026, 3, 9),
        date(2026, 3, 16),
    ]


def test_month_periods_cross_the_year_and_short_months() -> None:
    assert period_starts(date(2025, 11, 30), date(2026, 3, 1), "month") == [
        date(2025, 11, 1),
        date(2025, 12, 1),
        date(2026, 1, 1),
        date(2026, 2, 1),
        date(2026, 3, 1),
    ]


def test_a_one_day_range_has_one_period() -> None:
    assert period_starts(date(2026, 5, 5), date(2026, 5, 5), "day") == [date(2026, 5, 5)]


# --- Aggregations on PostgreSQL ---


async def _owner_and_link(
    pg_session: AsyncSession, api_client: ClientFactory, name: str = "ana"
) -> tuple[AsyncClient, int, int]:
    client, user_id = await sign_up(api_client, name)
    res = await client.post("/api/v1/links", json={"url": "https://example.com/a"})
    assert res.status_code == 201, res.text
    return client, user_id, res.json()["id"]


def _utc(year: int, month: int, day: int, hour: int, minute: int = 0) -> datetime:
    return datetime(year, month, day, hour, minute, tzinfo=UTC)


async def _add_clicks(session: AsyncSession, link_id: int, *times: datetime, **fields) -> None:
    for clicked_at in times:
        session.add(
            Click(
                link_id=link_id,
                clicked_at=clicked_at,
                device_type=fields.get("device_type", "desktop"),
                referrer_host=fields.get("referrer_host"),
                country_code=fields.get("country_code"),
                city=fields.get("city"),
                language=fields.get("language"),
                os=fields.get("os"),
                browser=fields.get("browser"),
            )
        )
    await session.flush()


async def _analytics(
    session: AsyncSession,
    link_id: int,
    start: date,
    end: date,
    tz: str = "UTC",
    interval: Interval = "day",
) -> AnalyticsResponse:
    period = AnalyticsRange(start=start, end=end, tz=tz, interval=interval)
    query = AnalyticsQuery(scope=link_scope(link_id), period=period)
    return await fetch_analytics(session, query, include_top_links=False)


def _daily(result: AnalyticsResponse) -> dict[date, int]:
    return {point.period: point.clicks for point in result.timeline}


async def test_days_and_hours_follow_the_viewers_time_zone(
    pg_session: AsyncSession, api_client: ClientFactory
) -> None:
    _, _, link_id = await _owner_and_link(pg_session, api_client)
    # Tuesday 2026-03-10 23:30 UTC is Wednesday 05:00 in Kolkata (UTC+5:30) and Tuesday 16:30
    # in Los Angeles (UTC-7 after the 8 March change).
    await _add_clicks(pg_session, link_id, _utc(2026, 3, 10, 23, 30))
    tuesday, wednesday = date(2026, 3, 10), date(2026, 3, 11)

    utc = await _analytics(pg_session, link_id, tuesday, wednesday)
    kolkata = await _analytics(pg_session, link_id, tuesday, wednesday, "Asia/Kolkata")
    los_angeles = await _analytics(pg_session, link_id, tuesday, wednesday, "America/Los_Angeles")

    assert _daily(utc) == {tuesday: 1, wednesday: 0}
    assert utc.by_weekday_hour[1][23] == 1
    assert _daily(kolkata) == {tuesday: 0, wednesday: 1}
    assert kolkata.by_weekday_hour[2][5] == 1
    assert _daily(los_angeles) == {tuesday: 1, wednesday: 0}
    assert los_angeles.by_weekday_hour[1][16] == 1
    for result in (utc, kolkata, los_angeles):
        assert sum(map(sum, result.by_weekday_hour)) == 1


async def test_range_edges_are_local_midnights(
    pg_session: AsyncSession, api_client: ClientFactory
) -> None:
    _, _, link_id = await _owner_and_link(pg_session, api_client)
    await _add_clicks(pg_session, link_id, _utc(2026, 3, 10, 23, 30))
    tuesday = date(2026, 3, 10)

    assert (await _analytics(pg_session, link_id, tuesday, tuesday)).total_clicks == 1
    # Already Wednesday in Kolkata, so outside a Tuesday-only range there.
    kolkata = await _analytics(pg_session, link_id, tuesday, tuesday, "Asia/Kolkata")
    assert kolkata.total_clicks == 0
    assert kolkata.timeline[0].clicks == 0


async def test_spring_forward_day_has_23_hours(
    pg_session: AsyncSession, api_client: ClientFactory
) -> None:
    """New York moved from UTC-5 to UTC-4 at 02:00 on Sunday 2026-03-08."""
    _, _, link_id = await _owner_and_link(pg_session, api_client)
    await _add_clicks(
        pg_session,
        link_id,
        _utc(2026, 3, 8, 4, 30),  # Sat 23:30 EST
        _utc(2026, 3, 8, 6, 30),  # Sun 01:30 EST
        _utc(2026, 3, 8, 7, 30),  # Sun 03:30 EDT (02:00-03:00 never happened)
        _utc(2026, 3, 9, 3, 59),  # Sun 23:59 EDT
        _utc(2026, 3, 9, 4, 0),  # Mon 00:00 EDT
    )
    tz = "America/New_York"

    week = await _analytics(pg_session, link_id, date(2026, 3, 7), date(2026, 3, 9), tz)
    assert _daily(week) == {date(2026, 3, 7): 1, date(2026, 3, 8): 3, date(2026, 3, 9): 1}
    sunday = week.by_weekday_hour[6]
    assert (sunday[1], sunday[2], sunday[3], sunday[23]) == (1, 0, 1, 1)
    assert week.by_weekday_hour[5][23] == 1  # Saturday
    assert week.by_weekday_hour[0][0] == 1  # Monday

    only_sunday = await _analytics(pg_session, link_id, date(2026, 3, 8), date(2026, 3, 8), tz)
    assert only_sunday.total_clicks == 3


async def test_fall_back_day_has_25_hours(
    pg_session: AsyncSession, api_client: ClientFactory
) -> None:
    """New York moved from UTC-4 back to UTC-5 at 02:00 on Sunday 2025-11-02: 01:00-02:00
    happened twice."""
    _, _, link_id = await _owner_and_link(pg_session, api_client)
    await _add_clicks(
        pg_session,
        link_id,
        _utc(2025, 11, 2, 5, 30),  # 01:30 EDT
        _utc(2025, 11, 2, 6, 30),  # 01:30 EST, the repeated hour
        _utc(2025, 11, 3, 4, 30),  # Sun 23:30 EST, still Sunday
        _utc(2025, 11, 3, 5, 0),  # Mon 00:00 EST
    )
    tz = "America/New_York"

    sunday = await _analytics(pg_session, link_id, date(2025, 11, 2), date(2025, 11, 2), tz)
    assert sunday.total_clicks == 3
    assert sunday.by_weekday_hour[6][1] == 2
    assert sunday.by_weekday_hour[6][23] == 1


async def test_weeks_and_months_are_zero_filled(
    pg_session: AsyncSession, api_client: ClientFactory
) -> None:
    _, _, link_id = await _owner_and_link(pg_session, api_client)
    await _add_clicks(
        pg_session,
        link_id,
        _utc(2026, 3, 1, 12),  # Sunday
        _utc(2026, 3, 2, 12),  # Monday
        _utc(2026, 1, 20, 12),
    )

    weeks = await _analytics(
        pg_session, link_id, date(2026, 3, 1), date(2026, 3, 14), interval="week"
    )
    assert _daily(weeks) == {date(2026, 2, 23): 1, date(2026, 3, 2): 1, date(2026, 3, 9): 0}

    months = await _analytics(
        pg_session, link_id, date(2026, 1, 15), date(2026, 3, 10), interval="month"
    )
    assert _daily(months) == {date(2026, 1, 1): 1, date(2026, 2, 1): 0, date(2026, 3, 1): 2}
    assert months.range.interval == "month"


async def test_breakdowns_rank_the_top_ten_and_count_the_rest(
    pg_session: AsyncSession, api_client: ClientFactory
) -> None:
    _, _, link_id = await _owner_and_link(pg_session, api_client)
    moment = _utc(2026, 4, 1, 9)
    # 12 referrers: site-00 with 12 clicks down to site-11 with 1, plus 5 direct visits.
    for rank in range(12):
        clicks = [moment] * (12 - rank)
        await _add_clicks(pg_session, link_id, *clicks, referrer_host=f"site-{rank:02}.example")
    await _add_clicks(pg_session, link_id, *[moment] * 5)

    result = await _analytics(pg_session, link_id, date(2026, 4, 1), date(2026, 4, 1))

    assert result.total_clicks == 78 + 5
    referrers = result.referrers
    assert len(referrers.items) == 10
    assert referrers.items[0].value == "site-00.example"
    assert referrers.items[0].clicks == 12
    # Direct (None) ties with site-07 on 5 clicks and sorts after it.
    assert [(item.value, item.clicks) for item in referrers.items[7:]] == [
        ("site-07.example", 5),
        (None, 5),
        ("site-08.example", 4),
    ]
    assert referrers.other == 3 + 2 + 1
    assert result.devices.items[0].value == "desktop"
    assert result.devices.other == 0


async def test_cities_are_grouped_with_their_country(
    pg_session: AsyncSession, api_client: ClientFactory
) -> None:
    _, _, link_id = await _owner_and_link(pg_session, api_client)
    moment = _utc(2026, 4, 1, 9)
    await _add_clicks(pg_session, link_id, moment, moment, country_code="FR", city="Paris")
    await _add_clicks(pg_session, link_id, moment, country_code="US", city="Paris")
    await _add_clicks(pg_session, link_id, moment, country_code="DE", city="Berlin", language="de")

    result = await _analytics(pg_session, link_id, date(2026, 4, 1), date(2026, 4, 1))

    cities = [(item.value, item.country_code, item.clicks) for item in result.cities.items]
    assert cities == [("Paris", "FR", 2), ("Berlin", "DE", 1), ("Paris", "US", 1)]
    assert [(item.value, item.clicks) for item in result.countries.items] == [
        ("FR", 2),
        ("DE", 1),
        ("US", 1),
    ]
    assert [(item.value, item.clicks) for item in result.languages.items] == [
        (None, 3),
        ("de", 1),
    ]


async def test_a_period_without_clicks_returns_zeros(
    pg_session: AsyncSession, api_client: ClientFactory
) -> None:
    _, _, link_id = await _owner_and_link(pg_session, api_client)
    result = await _analytics(pg_session, link_id, date(2026, 4, 1), date(2026, 4, 7))
    assert result.total_clicks == 0
    assert [point.clicks for point in result.timeline] == [0] * 7
    assert result.referrers.items == [] and result.referrers.other == 0
    assert len(result.by_weekday_hour) == 7
    assert all(len(row) == 24 and sum(row) == 0 for row in result.by_weekday_hour)


async def test_owner_scope_counts_only_the_users_live_links(
    pg_session: AsyncSession, api_client: ClientFactory
) -> None:
    ana, ana_id, first = await _owner_and_link(pg_session, api_client)
    second = (await ana.post("/api/v1/links", json={"url": "https://example.com/b"})).json()["id"]
    deleted = (await ana.post("/api/v1/links", json={"url": "https://example.com/c"})).json()["id"]
    _, _, bobs = await _owner_and_link(pg_session, api_client, "bob")
    moment = _utc(2026, 4, 1, 9)
    await _add_clicks(pg_session, first, moment)
    await _add_clicks(pg_session, second, moment, moment)
    await _add_clicks(pg_session, deleted, moment, moment, moment)
    await _add_clicks(pg_session, bobs, moment, moment, moment, moment)
    assert (await ana.delete(f"/api/v1/links/{deleted}")).status_code == 204

    period = AnalyticsRange(start=date(2026, 4, 1), end=date(2026, 4, 1), tz="UTC", interval="day")
    result = await fetch_analytics(
        pg_session, AnalyticsQuery(owner_scope(ana_id), period), include_top_links=True
    )

    assert result.total_clicks == 3
    assert result.top_links is not None
    assert [(link.id, link.clicks) for link in result.top_links] == [(second, 2), (first, 1)]
    assert result.top_links[0].url == "https://example.com/b"
    assert result.top_links[0].short_url.endswith(f"/{result.top_links[0].short_code}")


# --- Endpoints ---


def _today() -> date:
    return datetime.now(UTC).date()


async def test_analytics_need_a_signed_in_user(api_client: ClientFactory) -> None:
    visitor = await api_client()
    assert (await visitor.get("/api/v1/analytics")).status_code == 401
    assert (await visitor.get("/api/v1/links/1/analytics")).status_code == 401


async def test_link_analytics_are_owner_only(
    pg_session: AsyncSession, api_client: ClientFactory
) -> None:
    ana, _, link_id = await _owner_and_link(pg_session, api_client)
    bob, _ = await sign_up(api_client, "bob")

    assert (await ana.get(f"/api/v1/links/{link_id}/analytics")).status_code == 200
    res = await bob.get(f"/api/v1/links/{link_id}/analytics")
    assert res.status_code == 404
    assert res.json()["detail"] == "Short link not found."
    assert (await ana.get("/api/v1/links/999999999/analytics")).status_code == 404

    assert (await ana.delete(f"/api/v1/links/{link_id}")).status_code == 204
    assert (await ana.get(f"/api/v1/links/{link_id}/analytics")).status_code == 404


async def test_defaults_are_the_last_30_days_by_day_in_utc(
    pg_session: AsyncSession, api_client: ClientFactory
) -> None:
    ana, _, link_id = await _owner_and_link(pg_session, api_client)
    res = await ana.get(f"/api/v1/links/{link_id}/analytics")
    body = res.json()
    today = _today()
    assert body["range"] == {
        "start": (today - timedelta(days=29)).isoformat(),
        "end": today.isoformat(),
        "tz": "UTC",
        "interval": "day",
    }
    assert len(body["timeline"]) == 30
    assert body["top_links"] is None
    assert (await ana.get("/api/v1/analytics")).json()["top_links"] == []


@pytest.mark.parametrize(
    ("params", "detail"),
    [
        ({"tz": "Mars/Olympus_Mons"}, "Unknown time zone."),
        ({"end": "FUTURE"}, "The end date can't be in the future."),
        (
            {"start": "TODAY", "end": "YESTERDAY"},
            "The start date must be on or before the end date.",
        ),
        ({"start": "TOO_OLD"}, "Analytics go back at most 2 years."),
    ],
)
async def test_invalid_ranges_are_refused(
    pg_session: AsyncSession, api_client: ClientFactory, params: dict, detail: str
) -> None:
    ana, _, link_id = await _owner_and_link(pg_session, api_client)
    today = _today()
    named = {
        "FUTURE": today + timedelta(days=2),
        "TODAY": today,
        "YESTERDAY": today - timedelta(days=1),
        "TOO_OLD": today - timedelta(days=731),
    }
    query = {key: str(named.get(value, value)) for key, value in params.items()}

    for path in (f"/api/v1/links/{link_id}/analytics", "/api/v1/analytics"):
        res = await ana.get(path, params=query)
        assert res.status_code == 422, res.text
        assert res.json()["detail"] == detail


@pytest.mark.parametrize(
    "params",
    [
        {"tz": "UTC'; DROP TABLE clicks; --"},
        {"tz": ""},
        {"interval": "hour"},
        {"start": "2026-02-30"},
    ],
)
async def test_malformed_parameters_are_refused(
    pg_session: AsyncSession, api_client: ClientFactory, params: dict
) -> None:
    ana, _, _ = await _owner_and_link(pg_session, api_client)
    assert (await ana.get("/api/v1/analytics", params=params)).status_code == 422


async def test_the_full_two_years_are_allowed(
    pg_session: AsyncSession, api_client: ClientFactory
) -> None:
    ana, _, _ = await _owner_and_link(pg_session, api_client)
    start = _today() - timedelta(days=730)
    res = await ana.get("/api/v1/analytics", params={"start": str(start), "interval": "month"})
    assert res.status_code == 200, res.text
    assert res.json()["range"]["start"] == start.isoformat()
    assert len(res.json()["timeline"]) in (25, 26)


async def test_a_real_redirect_shows_up_in_the_analytics(
    pg_session: AsyncSession, api_client: ClientFactory
) -> None:
    ana, _, link_id = await _owner_and_link(pg_session, api_client)
    link = await pg_session.get(Link, link_id)
    assert link is not None
    visitor = await api_client()
    res = await visitor.get(
        f"/{link.short_code}",
        follow_redirects=False,
        headers={"User-Agent": WINDOWS_CHROME, "Referer": "https://news.example.org/post"},
    )
    assert res.status_code == 302

    body = (await ana.get(f"/api/v1/links/{link_id}/analytics")).json()
    assert body["total_clicks"] == 1
    assert body["referrers"]["items"] == [{"value": "news.example.org", "clicks": 1}]
    assert body["browsers"]["items"] == [{"value": "Chrome", "clicks": 1}]
    assert body["timeline"][-1]["clicks"] == 1

    overall = (await ana.get("/api/v1/analytics")).json()
    assert overall["total_clicks"] == 1
    assert overall["top_links"][0]["id"] == link_id
