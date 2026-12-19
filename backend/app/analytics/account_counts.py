"""The analytics overview's counts, read from the account's rollups (Phase 10, ADR-023).

The rollups (kept by `app/tracking/rollups.py`) count every link the account has, deleted ones
included. For a range from `starts_at` to `ends_at` (the local midnights, as instants):

- times: the quarter hours in the range (`account_click_times`). Local midnights fall on quarter
  hours, so the buckets cover the range exactly.
- values (referrers, countries, cities, ...): the whole UTC days inside the range
  (`account_click_values`), plus the live links' own clicks in the partial days at each end (less
  than a day each).
- both subtract the clicks of the account's deleted links over the part read from the rollups.
  Those clicks are read from `clicks` joined to the account's deleted links. PostgreSQL may answer
  that join with a (parallel) scan of the whole `clicks` table rather than the
  `(link_id, clicked_at)` index, so its cost grows with the table, not only with the deleted
  links' clicks: about 0.5 s per statement for an account with 120,000 deleted-link clicks in a
  5,000,000-click table (ADR-023, "Known limits").
- top links: counted from `clicks` for the live links, through the `(link_id, clicked_at)` index.

The answer is the same as counting the live links' clicks directly, as `queries.py` does for a
single link; `tests/test_account_rollups.py` checks that.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import UTC, datetime, time, timedelta
from typing import Any

from sqlalchemy import RowMapping, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.tracking.rollups import CLICK_VALUES_SQL

QUARTER_HOUR = timedelta(minutes=15)
_EPOCH = datetime(2000, 1, 1, tzinfo=UTC)

_TIMES = text(
    """
WITH counted AS (
    SELECT bucket_start AS at, clicks
    FROM account_click_times
    WHERE user_id = :user_id AND bucket_start >= :starts_at AND bucket_start < :ends_at
    UNION ALL
    SELECT c.clicked_at, -1
    FROM clicks c
    JOIN links l ON l.id = c.link_id
    WHERE l.user_id = :user_id AND l.deleted_at IS NOT NULL
      AND c.clicked_at >= :starts_at AND c.clicked_at < :ends_at
), local_times AS (
    SELECT timezone(CAST(:tz AS text), at) AS local_at, clicks FROM counted
), parts AS (
    SELECT date_trunc(CAST(:interval AS text), local_at) AS period,
           extract(isodow FROM local_at) AS weekday,
           extract(hour FROM local_at) AS hour,
           clicks
    FROM local_times
)
SELECT GROUPING(period) AS is_weekday_hour, period, weekday, hour, sum(clicks) AS clicks
FROM parts
GROUP BY GROUPING SETS ((period), (weekday, hour))
HAVING sum(clicks) <> 0
"""
)

_VALUES = text(
    f"""
WITH counted AS (
    SELECT dimension, value, country_code, clicks
    FROM account_click_values
    WHERE user_id = :user_id AND day >= :first_day AND day < :end_day
    UNION ALL
    SELECT d.dimension, d.value, d.country_code, 1
    FROM clicks c
    JOIN links l ON l.id = c.link_id
    {CLICK_VALUES_SQL}
    WHERE l.user_id = :user_id AND l.deleted_at IS NULL
      AND ((c.clicked_at >= :starts_at AND c.clicked_at < :days_start)
           OR (c.clicked_at >= :days_end AND c.clicked_at < :ends_at))
    UNION ALL
    SELECT d.dimension, d.value, d.country_code, -1
    FROM clicks c
    JOIN links l ON l.id = c.link_id
    {CLICK_VALUES_SQL}
    WHERE l.user_id = :user_id AND l.deleted_at IS NOT NULL
      AND c.clicked_at >= :days_start AND c.clicked_at < :days_end
), totals AS (
    SELECT dimension, value, country_code, sum(clicks) AS clicks
    FROM counted
    GROUP BY dimension, value, country_code
), ranked AS (
    SELECT dimension, value, country_code, clicks,
           row_number() OVER (
               PARTITION BY dimension
               ORDER BY clicks DESC, value ASC NULLS LAST, country_code ASC NULLS LAST
           ) AS rank
    FROM totals
    WHERE clicks > 0
)
SELECT dimension, value, country_code, clicks
FROM ranked
WHERE rank <= :top_items
ORDER BY dimension, rank
"""
)

_TOP_LINKS = text(
    """
SELECT c.link_id, count(*) AS clicks
FROM clicks c
WHERE c.link_id IN (SELECT id FROM links WHERE user_id = :user_id AND deleted_at IS NULL)
  AND c.clicked_at >= :starts_at AND c.clicked_at < :ends_at
GROUP BY c.link_id
ORDER BY clicks DESC, c.link_id DESC
LIMIT :top_items
"""
)


@dataclass(frozen=True)
class AccountCounts:
    timeline: list[RowMapping]  # period, clicks
    weekday_hour: list[RowMapping]  # weekday (1 = Monday), hour, clicks
    # Top rows per click column (`CLICK_VALUE_DIMENSIONS`): {column: value, "clicks": n};
    # city rows also carry "country_code".
    values: dict[str, list[Mapping[Any, Any]]]
    top_links: list[RowMapping]  # link_id, clicks


def on_quarter_hours(*instants: datetime) -> bool:
    """Whether the rollups can serve a range with these ends (true for every zone in use)."""
    return all((instant - _EPOCH) % QUARTER_HOUR == timedelta(0) for instant in instants)


def _utc_midnight(instant: datetime) -> datetime:
    return datetime.combine(instant.astimezone(UTC).date(), time(), UTC)


def _whole_utc_days(starts_at: datetime, ends_at: datetime) -> tuple[datetime, datetime]:
    """The whole UTC days inside the range, as (first midnight, last midnight)."""
    days_start = _utc_midnight(starts_at)
    if days_start < starts_at:
        days_start += timedelta(days=1)
    days_end = _utc_midnight(ends_at)
    if days_start >= days_end:
        # No whole day: the partial-day part covers the whole range.
        return ends_at, ends_at
    return days_start, days_end


async def fetch_account_counts(
    db: AsyncSession,
    *,
    user_id: int,
    tz: str,
    interval: str,
    starts_at: datetime,
    ends_at: datetime,
    top_items: int,
    include_top_links: bool,
) -> AccountCounts:
    """The overview's counts for the account's live links between `starts_at` and `ends_at`.

    Both ends must be on quarter hours (`on_quarter_hours`).
    """
    bounds = {"user_id": user_id, "starts_at": starts_at, "ends_at": ends_at}
    times = (await db.execute(_TIMES, {**bounds, "tz": tz, "interval": interval})).mappings()
    timeline: list[RowMapping] = []
    weekday_hour: list[RowMapping] = []
    for row in times:
        (weekday_hour if row["is_weekday_hour"] else timeline).append(row)

    days_start, days_end = _whole_utc_days(starts_at, ends_at)
    value_rows = await db.execute(
        _VALUES,
        {
            **bounds,
            "days_start": days_start,
            "days_end": days_end,
            "first_day": days_start.astimezone(UTC).date(),
            "end_day": days_end.astimezone(UTC).date(),
            "top_items": top_items,
        },
    )
    values: dict[str, list[Mapping[Any, Any]]] = {}
    for dimension, value, country_code, clicks in value_rows.all():
        item: dict[str, Any] = {dimension: value, "clicks": clicks}
        if dimension == "city":
            item["country_code"] = country_code
        values.setdefault(dimension, []).append(item)

    top_links: list[RowMapping] = []
    if include_top_links:
        found = await db.execute(_TOP_LINKS, {**bounds, "top_items": top_items})
        top_links = list(found.mappings())
    return AccountCounts(timeline, weekday_hour, values, top_links)
