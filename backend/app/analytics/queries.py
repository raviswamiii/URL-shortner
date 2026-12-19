"""SQL aggregations behind the analytics API.

Grouping by day, week, month, weekday and hour happens in PostgreSQL on
`clicked_at AT TIME ZONE tz`, so periods follow the viewer's local clock, daylight-saving
changes included. Every query is limited to one link or one owner's links and to the requested
window, which the `(link_id, clicked_at)` index on `clicks` serves. All the counts come from one
pass over those clicks (GROUPING SETS), so a link with a million clicks is read once, not ten
times (Phase 10, ADR-023). An account's overview reads its pre-counted clicks instead
(`account_counts.py`), so its cost doesn't grow with every click the account ever had.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import (
    ColumnElement,
    DateTime,
    Select,
    extract,
    func,
    literal,
    or_,
    select,
    text,
    tuple_,
)
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import InstrumentedAttribute

from app.analytics.account_counts import fetch_account_counts, on_quarter_hours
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
    # Set for an account's overview (the scope is `owner_scope(account_id)`): its counts are read
    # from the account's rollups instead of every click (`account_counts.py`, ADR-023).
    account_id: int | None = None


def _local_midnight(day: date, tz: str) -> ColumnElement[datetime]:
    """The instant `day` starts in `tz` (timestamp AT TIME ZONE zone gives a timestamptz)."""
    return func.timezone(tz, literal(datetime.combine(day, time()), DateTime()))


async def _range_instants(db: AsyncSession, period: AnalyticsRange) -> tuple[datetime, datetime]:
    """When the range starts and ends, worked out by PostgreSQL in the viewer's zone.

    Asked separately so the click query compares `clicked_at` with plain values. With the zone
    arithmetic inside it, the planner couldn't see the range, expected a single row and chose
    plans that took seconds on a link with a million clicks.
    """
    end = period.end + timedelta(days=1)
    row = await db.execute(
        select(_local_midnight(period.start, period.tz), _local_midnight(end, period.tz))
    )
    starts_at, ends_at = row.one()
    return starts_at, ends_at


# What each part of the page counts: the response field and the click columns it groups by.
_BREAKDOWNS: dict[str, str] = {
    "referrers": "referrer_host",
    "countries": "country_code",
    "languages": "language",
    "devices": "device_type",
    "operating_systems": "os",
    "browsers": "browser",
}
_GROUPS: dict[str, tuple[str, ...]] = {
    "timeline": ("period",),
    "weekday_hour": ("weekday", "hour"),
    "cities": ("city", "country_code"),
    "top_links": ("link_id",),
    **{name: (column,) for name, column in _BREAKDOWNS.items()},
}
# Kept whole; every other group keeps only its top rows.
_UNRANKED_GROUPS = ("timeline", "weekday_hour")
# Ties are broken by value, empty values last (top links: newest link first).
_TIE_BREAKS = ("referrer_host", "city", "country_code", "language", "device_type", "os", "browser")


def _grouping_id(columns: list[str], grouped: tuple[str, ...]) -> int:
    """PostgreSQL's GROUPING(columns...) for a row of the grouping set `grouped`: one bit per
    column, the first column highest, set when the column is not part of the set."""
    bits = len(columns)
    return sum(1 << (bits - 1 - index) for index, name in enumerate(columns) if name not in grouped)


def _counts_query(
    scope: ColumnElement[bool],
    period: AnalyticsRange,
    starts_at: datetime,
    ends_at: datetime,
    groups: dict[str, tuple[str, ...]],
) -> tuple[Select, dict[int, str]]:
    """Every count on the page in one pass over the clicks (GROUPING SETS), each group cut to
    its top rows. Returns the query and the group name for each GROUPING() value."""
    local_time = func.timezone(period.tz, Click.clicked_at)
    candidates: dict[str, ColumnElement[Any] | InstrumentedAttribute[Any]] = {
        "period": func.date_trunc(period.interval, local_time),
        "weekday": extract("isodow", local_time),  # 1 = Monday ... 7 = Sunday
        "hour": extract("hour", local_time),
        "link_id": Click.link_id,
        **{column: getattr(Click, column) for column in _TIE_BREAKS},
    }
    # GROUPING() and SELECT may only name columns some grouping set uses.
    columns = [name for name in candidates if any(name in names for names in groups.values())]
    scoped = (
        select(*(candidates[name].label(name) for name in columns))
        .where(scope, Click.clicked_at >= starts_at, Click.clicked_at < ends_at)
        .subquery("scoped_clicks")
    )
    grouped = (
        select(
            func.grouping(*scoped.c).label("grouping_id"),
            *scoped.c,
            func.count().label("clicks"),
        )
        .group_by(
            func.grouping_sets(
                *(tuple_(*(scoped.c[name] for name in names)) for names in groups.values())
            )
        )
        .subquery("grouped")
    )
    g = grouped.c
    rank = func.row_number().over(
        partition_by=g.grouping_id,
        order_by=[
            g.clicks.desc(),
            *(g[column].asc().nulls_last() for column in _TIE_BREAKS),
            *([g.link_id.desc()] if "link_id" in columns else []),
        ],
    )
    ranked = select(grouped, rank.label("rank")).subquery("ranked")
    ids = {_grouping_id(columns, names): name for name, names in groups.items()}
    unranked = [group_id for group_id, name in ids.items() if name in _UNRANKED_GROUPS]
    query = (
        select(ranked)
        .where(or_(ranked.c.rank <= TOP_ITEMS, ranked.c.grouping_id.in_(unranked)))
        .order_by(ranked.c.grouping_id, ranked.c.rank)
    )
    return query, ids


async def _top_links(db: AsyncSession, rows: list[Mapping[Any, Any]]) -> list[TopLink]:
    """The links behind the top link counts, in the same order."""
    clicks = {row["link_id"]: row["clicks"] for row in rows}
    if not clicks:
        return []
    found = await db.execute(
        select(Link.id, Link.short_code, Link.original_url, Domain.hostname)
        .outerjoin(Domain, Domain.id == Link.domain_id)
        .where(Link.id.in_(clicks))
    )
    details = {link_id: (code, url, host) for link_id, code, url, host in found.all()}
    return [
        TopLink(
            id=link_id,
            short_code=details[link_id][0],
            short_url=short_url_on(details[link_id][0], details[link_id][2]),
            url=details[link_id][1],
            clicks=count,
        )
        for link_id, count in clicks.items()
    ]


def _breakdown(rows: list[Mapping[Any, Any]], column: str, total: int) -> Breakdown:
    items = [BreakdownItem(value=row[column], clicks=row["clicks"]) for row in rows]
    return Breakdown(items=items, other=total - sum(item.clicks for item in items))


def _city_breakdown(rows: list[Mapping[Any, Any]], total: int) -> CityBreakdown:
    items = [
        CityItem(value=row["city"], country_code=row["country_code"], clicks=row["clicks"])
        for row in rows
    ]
    return CityBreakdown(items=items, other=total - sum(item.clicks for item in items))


GroupRows = dict[str, list[Mapping[Any, Any]]]


async def _click_rows(
    db: AsyncSession,
    scope: ColumnElement[bool],
    period: AnalyticsRange,
    starts_at: datetime,
    ends_at: datetime,
    include_top_links: bool,
) -> GroupRows:
    """Each group's rows, counted from the clicks themselves."""
    groups = {
        name: names for name, names in _GROUPS.items() if include_top_links or name != "top_links"
    }
    counts_query, group_names = _counts_query(scope, period, starts_at, ends_at, groups)
    rows_by_group: GroupRows = {name: [] for name in groups}
    for row in (await db.execute(counts_query)).mappings():
        rows_by_group[group_names[row["grouping_id"]]].append(row)
    return rows_by_group


async def _account_rows(
    db: AsyncSession,
    account_id: int,
    period: AnalyticsRange,
    starts_at: datetime,
    ends_at: datetime,
    include_top_links: bool,
) -> GroupRows:
    """Each group's rows for an account's overview, read from its rollups."""
    counts = await fetch_account_counts(
        db,
        user_id=account_id,
        tz=period.tz,
        interval=period.interval,
        starts_at=starts_at,
        ends_at=ends_at,
        top_items=TOP_ITEMS,
        include_top_links=include_top_links,
    )
    return {
        "timeline": list(counts.timeline),
        "weekday_hour": list(counts.weekday_hour),
        "cities": counts.values.get("city", []),
        "top_links": list(counts.top_links),
        **{name: counts.values.get(column, []) for name, column in _BREAKDOWNS.items()},
    }


async def fetch_analytics(
    db: AsyncSession, query: AnalyticsQuery, *, include_top_links: bool
) -> AnalyticsResponse:
    """Every number on the analytics page for `query.scope` within `query.period`."""
    period = query.period
    starts_at, ends_at = await _range_instants(db, period)
    if query.account_id is not None and on_quarter_hours(starts_at, ends_at):
        rows_by_group = await _account_rows(
            db, query.account_id, period, starts_at, ends_at, include_top_links
        )
    else:
        rows_by_group = await _click_rows(
            db, query.scope, period, starts_at, ends_at, include_top_links
        )

    # Every click in the range falls in exactly one period.
    per_period = {row["period"].date(): row["clicks"] for row in rows_by_group["timeline"]}
    total = sum(per_period.values())
    grid = [[0] * HOURS_PER_DAY for _ in range(DAYS_PER_WEEK)]
    for row in rows_by_group["weekday_hour"]:
        grid[int(row["weekday"]) - 1][int(row["hour"])] = row["clicks"]
    top_links = await _top_links(db, rows_by_group["top_links"]) if include_top_links else None
    breakdown = {
        name: _breakdown(rows_by_group[name], column, total) for name, column in _BREAKDOWNS.items()
    }
    return AnalyticsResponse(
        range=period,
        total_clicks=total,
        timeline=[
            TimelinePoint(period=start, clicks=per_period.get(start, 0))
            for start in period_starts(period.start, period.end, period.interval)
        ],
        referrers=breakdown["referrers"],
        countries=breakdown["countries"],
        cities=_city_breakdown(rows_by_group["cities"], total),
        languages=breakdown["languages"],
        devices=breakdown["devices"],
        operating_systems=breakdown["operating_systems"],
        browsers=breakdown["browsers"],
        by_weekday_hour=grid,
        top_links=top_links,
    )
