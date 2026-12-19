"""Keeping each account's pre-counted clicks in step with `clicks` (Phase 10, ADR-023).

The analytics overview of a large account read millions of clicks on every view; two years of
3,400,000 clicks ran past the statement timeout. Two tables hold the same counts in far fewer
rows, and the overview reads those instead (`app/analytics/account_counts.py`):
- `account_click_times`: clicks per quarter hour (UTC);
- `account_click_values`: clicks per UTC day and value (referrer, country, city, ...).

The counts change in the same transaction as the clicks they count:
- the click writer adds the clicks it inserts (`add_clicks`);
- the retention purge takes away the clicks it deletes (`remove_clicks`), then drops the rows
  that reached zero.
Anonymous links (no owner) have no overview, so their clicks are not counted here. Deleting a
link changes nothing here: the overview subtracts deleted links' clicks when it reads them, so
the counts never depend on the order of a deletion and a click written just after it.

`rebuild_click_rollups` recounts everything from `clicks` (`python -m app.cli
rebuild-click-rollups`), for data loaded straight into `clicks` or if the counts are ever in doubt.
"""

from collections.abc import Collection

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

# Quarter hours counted from a fixed UTC instant. Every time zone offset in use is a whole number
# of quarter hours, so a bucket never straddles a local day or hour.
QUARTER_HOUR_SQL = "date_bin('15 minutes', c.clicked_at, TIMESTAMPTZ '2000-01-01 00:00+00')"

# One row per click and dimension: (dimension, value, country of a city). The dimension names are
# the click columns (`CLICK_VALUE_DIMENSIONS` in app/models.py).
CLICK_VALUES_SQL = """
CROSS JOIN LATERAL (VALUES
    ('referrer_host', c.referrer_host::text, NULL::char(2)),
    ('country_code', c.country_code::text, NULL::char(2)),
    ('city', c.city::text, c.country_code),
    ('language', c.language::text, NULL::char(2)),
    ('device_type', c.device_type::text, NULL::char(2)),
    ('os', c.os::text, NULL::char(2)),
    ('browser', c.browser::text, NULL::char(2))
) AS d (dimension, value, country_code)
"""

_TABLES = ("account_click_times", "account_click_values")


def _count_times(where: str) -> str:
    # Rows are written in key order, so two transactions changing the same rows (two workers'
    # click batches, or a batch and the purge) take their row locks in the same order and don't
    # deadlock.
    return f"""
INSERT INTO account_click_times AS t (user_id, bucket_start, clicks)
SELECT l.user_id, {QUARTER_HOUR_SQL}, :sign * count(*)
FROM clicks c
JOIN links l ON l.id = c.link_id
WHERE l.user_id IS NOT NULL AND {where}
GROUP BY 1, 2
ORDER BY 1, 2
ON CONFLICT (user_id, bucket_start) DO UPDATE SET clicks = t.clicks + EXCLUDED.clicks
"""


def _count_values(where: str) -> str:
    return f"""
INSERT INTO account_click_values AS v (user_id, day, dimension, value, country_code, clicks)
SELECT l.user_id, (c.clicked_at AT TIME ZONE 'UTC')::date, d.dimension, d.value, d.country_code,
    :sign * count(*)
FROM clicks c
JOIN links l ON l.id = c.link_id
{CLICK_VALUES_SQL}
WHERE l.user_id IS NOT NULL AND {where}
GROUP BY 1, 2, 3, 4, 5
ORDER BY 1, 2, 3, 4, 5
ON CONFLICT (user_id, day, dimension, value, country_code)
DO UPDATE SET clicks = v.clicks + EXCLUDED.clicks
"""


_BY_ID = "c.id = ANY(:click_ids)"
_COUNT_BY_ID = [text(_count_times(_BY_ID)), text(_count_values(_BY_ID))]
_COUNT_ALL = [text(_count_times("TRUE")), text(_count_values("TRUE"))]


async def _change_counts(db: AsyncSession, click_ids: Collection[int], sign: int) -> None:
    if not click_ids:
        return
    params = {"click_ids": list(click_ids), "sign": sign}
    for statement in _COUNT_BY_ID:
        await db.execute(statement, params)


async def add_clicks(db: AsyncSession, click_ids: Collection[int]) -> None:
    """Count clicks just inserted (flushed, same transaction) into their accounts' rollups."""
    await _change_counts(db, click_ids, 1)


async def remove_clicks(db: AsyncSession, click_ids: Collection[int]) -> None:
    """Take clicks about to be deleted (same transaction) out of their accounts' rollups."""
    await _change_counts(db, click_ids, -1)


async def drop_empty_rollups(db: AsyncSession) -> None:
    """Delete rollup rows whose clicks were all removed."""
    for table in _TABLES:
        await db.execute(text(f"DELETE FROM {table} WHERE clicks = 0"))


async def rebuild_click_rollups(db: AsyncSession) -> None:
    """Recount every account's rollups from `clicks`, in the caller's transaction.

    The lock keeps the click writer and the purge from changing the rollups meanwhile. A click
    batch committed before the lock is counted from `clicks`; one still open waits for the lock
    and adds its own clicks after the rebuild, unless it waits longer than the statement timeout:
    then it is dropped and logged like any failed batch. Analytics reads go on (they only read).
    """
    # Reading every click takes minutes on a large database (933 s for 5,000,000 clicks), far
    # past the app's statement timeout. LOCAL limits this to the rebuild's own transaction.
    await db.execute(text("SET LOCAL statement_timeout = 0"))
    await db.execute(text(f"LOCK TABLE {', '.join(_TABLES)} IN EXCLUSIVE MODE"))
    for table in _TABLES:
        await db.execute(text(f"DELETE FROM {table}"))
    for statement in _COUNT_ALL:
        await db.execute(statement, {"sign": 1})
