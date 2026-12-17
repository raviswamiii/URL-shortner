"""SQL aggregations behind the analytics API.

Grouping by day, week, month, weekday and hour happens in PostgreSQL on
`clicked_at AT TIME ZONE tz`, so periods follow the viewer's local clock, daylight-saving
changes included. Every query is limited to one link or one owner's links and to the requested
window, which the `(link_id, clicked_at)` index on `clicks` serves.
"""

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta

from sqlalchemy import ColumnElement, DateTime, extract, func, literal, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.analytics.schemas import (
    AnalyticsRange,
    AnalyticsResponse,
    Breakdown,
    BreakdownItem,
    CityBreakdown,
    CityItem,
    Interval,
    TimelinePoint,
    TopLink,
)
from app.models import Click, Domain, Link
from app.shortener import short_url_on

TOP_ITEMS = 10
TOP_LINKS = 10
DAYS_PER_WEEK = 7
HOURS_PER_DAY = 24

# Validates the zone and reads today's date there in one step. PostgreSQL does all the time zone
# arithmetic, so its own zone list is the one that decides what a valid zone is.
_TODAY_IN_ZONE = text(
    "SELECT (now() AT TIME ZONE name)::date FROM pg_timezone_names WHERE name = :tz"
)


async def today_in_zone(db: AsyncSession, tz: str) -> date | None:
    """Today's date in `tz`, or None when PostgreSQL doesn't know the zone."""
    return await db.scalar(_TODAY_IN_ZONE, {"tz": tz})


def link_scope(link_id: int) -> ColumnElement[bool]:
    """Clicks on one link."""
    return Click.link_id == link_id


def owner_scope(user_id: int) -> ColumnElement[bool]:
    """Clicks on the user's links. Deleted links, hidden from the owner everywhere else, are left
    out; their clicks stay in the database until the link row itself goes."""
    return Click.link_id.in_(
        select(Link.id).where(Link.user_id == user_id, Link.deleted_at.is_(None))
    )


def _next_period(period: date, interval: Interval) -> date:
    if interval == "day":
        return period + timedelta(days=1)
    if interval == "week":
        return period + timedelta(days=DAYS_PER_WEEK)
    # Day 28 exists in every month, and 4 days later is always in the next one.
    return (period.replace(day=28) + timedelta(days=4)).replace(day=1)


def period_starts(start: date, end: date, interval: Interval) -> list[date]:
    """Every period touching `start`..`end`, matching PostgreSQL's date_trunc (weeks start on
    Monday). Used to show periods without clicks as zero."""
    if interval == "day":
        period = start
    elif interval == "week":
        period = start - timedelta(days=start.weekday())
    else:
        period = start.replace(day=1)
    periods = []
    while period <= end:
        periods.append(period)
        period = _next_period(period, interval)
    return periods


@dataclass(frozen=True)
class AnalyticsQuery:
    scope: ColumnElement[bool]
    period: AnalyticsRange


def _local_midnight(day: date, tz: str) -> ColumnElement[datetime]:
    """The instant `day` starts in `tz` (timestamp AT TIME ZONE zone gives a timestamptz)."""
    return func.timezone(tz, literal(datetime.combine(day, time()), DateTime()))


async def _breakdown(
    db: AsyncSession, column: ColumnElement, conditions: tuple, total: int
) -> Breakdown:
    clicks = func.count().label("clicks")
    rows = await db.execute(
        select(column, clicks)
        .where(*conditions)
        .group_by(column)
        .order_by(clicks.desc(), column.asc().nulls_last())
        .limit(TOP_ITEMS)
    )
    items = [BreakdownItem(value=value, clicks=count) for value, count in rows.all()]
    return Breakdown(items=items, other=total - sum(item.clicks for item in items))


async def _city_breakdown(db: AsyncSession, conditions: tuple, total: int) -> CityBreakdown:
    clicks = func.count().label("clicks")
    rows = await db.execute(
        select(Click.city, Click.country_code, clicks)
        .where(*conditions)
        .group_by(Click.city, Click.country_code)
        .order_by(clicks.desc(), Click.city.asc().nulls_last(), Click.country_code)
        .limit(TOP_ITEMS)
    )
    items = [
        CityItem(value=city, country_code=country, clicks=count)
        for city, country, count in rows.all()
    ]
    return CityBreakdown(items=items, other=total - sum(item.clicks for item in items))


async def _timeline(
    db: AsyncSession, local_time: ColumnElement, conditions: tuple, period: AnalyticsRange
) -> list[TimelinePoint]:
    # One expression object in SELECT and GROUP BY, so both use the same bound parameters.
    bucket = func.date_trunc(period.interval, local_time).label("period")
    rows = await db.execute(select(bucket, func.count()).where(*conditions).group_by(bucket))
    counts = {started.date(): count for started, count in rows.all()}
    return [
        TimelinePoint(period=start, clicks=counts.get(start, 0))
        for start in period_starts(period.start, period.end, period.interval)
    ]


async def _weekday_hours(
    db: AsyncSession, local_time: ColumnElement, conditions: tuple
) -> list[list[int]]:
    weekday = extract("isodow", local_time).label("weekday")  # 1 = Monday ... 7 = Sunday
    hour = extract("hour", local_time).label("hour")
    rows = await db.execute(
        select(weekday, hour, func.count()).where(*conditions).group_by(weekday, hour)
    )
    grid = [[0] * HOURS_PER_DAY for _ in range(DAYS_PER_WEEK)]
    for day, hour_of_day, count in rows.all():
        grid[int(day) - 1][int(hour_of_day)] = count
    return grid


async def _top_links(db: AsyncSession, conditions: tuple) -> list[TopLink]:
    clicks = func.count(Click.id).label("clicks")
    rows = await db.execute(
        select(Link.id, Link.short_code, Link.original_url, Domain.hostname, clicks)
        .join(Click, Click.link_id == Link.id)
        .outerjoin(Domain, Domain.id == Link.domain_id)
        .where(*conditions)
        .group_by(Link.id, Domain.hostname)
        .order_by(clicks.desc(), Link.id.desc())
        .limit(TOP_LINKS)
    )
    return [
        TopLink(
            id=link_id,
            short_code=short_code,
            short_url=short_url_on(short_code, hostname),
            url=url,
            clicks=count,
        )
        for link_id, short_code, url, hostname, count in rows.all()
    ]


def _empty_breakdown() -> Breakdown:
    return Breakdown(items=[], other=0)


async def fetch_analytics(
    db: AsyncSession, query: AnalyticsQuery, *, include_top_links: bool
) -> AnalyticsResponse:
    """Every number on the analytics page for `query.scope` within `query.period`."""
    period = query.period
    local_time = func.timezone(period.tz, Click.clicked_at)
    conditions = (
        query.scope,
        Click.clicked_at >= _local_midnight(period.start, period.tz),
        Click.clicked_at < _local_midnight(period.end + timedelta(days=1), period.tz),
    )

    total = await db.scalar(select(func.count()).select_from(Click).where(*conditions)) or 0
    timeline = await _timeline(db, local_time, conditions, period)
    if total == 0:
        # Nothing else to group: skip the remaining queries.
        return AnalyticsResponse(
            range=period,
            total_clicks=0,
            timeline=timeline,
            referrers=_empty_breakdown(),
            countries=_empty_breakdown(),
            cities=CityBreakdown(items=[], other=0),
            languages=_empty_breakdown(),
            devices=_empty_breakdown(),
            operating_systems=_empty_breakdown(),
            browsers=_empty_breakdown(),
            by_weekday_hour=[[0] * HOURS_PER_DAY for _ in range(DAYS_PER_WEEK)],
            top_links=[] if include_top_links else None,
        )

    return AnalyticsResponse(
        range=period,
        total_clicks=total,
        timeline=timeline,
        referrers=await _breakdown(db, Click.referrer_host, conditions, total),
        countries=await _breakdown(db, Click.country_code, conditions, total),
        cities=await _city_breakdown(db, conditions, total),
        languages=await _breakdown(db, Click.language, conditions, total),
        devices=await _breakdown(db, Click.device_type, conditions, total),
        operating_systems=await _breakdown(db, Click.os, conditions, total),
        browsers=await _breakdown(db, Click.browser, conditions, total),
        by_weekday_hour=await _weekday_hours(db, local_time, conditions),
        top_links=await _top_links(db, conditions) if include_top_links else None,
    )
