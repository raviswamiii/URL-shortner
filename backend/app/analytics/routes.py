"""Analytics endpoints: every click number a link owner can see, for one link or all their links.

Owner-only: the per-link endpoint answers 404 for links the user doesn't own, exactly like the
other link routes. Dates are calendar days in the viewer's time zone (`tz`).
"""

from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy.exc import SQLAlchemyError

from app.analytics.queries import (
    AnalyticsQuery,
    fetch_analytics,
    link_scope,
    owner_scope,
    today_in_zone,
)
from app.analytics.schemas import AnalyticsRange, AnalyticsResponse, Interval
from app.api_keys.auth import ApiReader
from app.routes import DbSession, database_unavailable, get_owned_link

# Every account keeps 2 years of history until plans exist (ADR-017). Counted back from today,
# so the longest range is 731 calendar days including today.
HISTORY_DAYS = 730
DEFAULT_RANGE_DAYS = 30

router = APIRouter(prefix="/api/v1", tags=["analytics"])

StartDate = Annotated[date | None, Query(description="First day (default: 30 days ago).")]
EndDate = Annotated[date | None, Query(description="Last day, inclusive (default: today).")]
TimeZone = Annotated[
    str,
    Query(
        min_length=1,
        max_length=64,
        pattern=r"^[A-Za-z0-9_+\-/]+$",
        description="IANA time zone name, such as Europe/Berlin.",
    ),
]


def _invalid(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=detail)


async def resolve_range(
    db: DbSession, start: date | None, end: date | None, tz: str, interval: Interval
) -> AnalyticsRange:
    """Fill in default dates and check the range against today in `tz` and the 2-year limit."""
    try:
        today = await today_in_zone(db, tz)
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "reading the time zone", "Unable to load analytics right now."
        ) from exc
    if today is None:
        raise _invalid("Unknown time zone.")

    earliest = today - timedelta(days=HISTORY_DAYS)
    end = end or today
    start = start or max(end - timedelta(days=DEFAULT_RANGE_DAYS - 1), earliest)
    if end > today:
        raise _invalid("The end date can't be in the future.")
    if start > end:
        raise _invalid("The start date must be on or before the end date.")
    if start < earliest:
        raise _invalid("Analytics go back at most 2 years.")
    return AnalyticsRange(start=start, end=end, tz=tz, interval=interval)


async def _load(
    db: DbSession, query: AnalyticsQuery, *, include_top_links: bool
) -> AnalyticsResponse:
    try:
        return await fetch_analytics(db, query, include_top_links=include_top_links)
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "loading analytics", "Unable to load analytics right now."
        ) from exc


@router.get("/analytics", response_model=AnalyticsResponse)
async def my_analytics(
    current_user: ApiReader,
    db: DbSession,
    start: StartDate = None,
    end: EndDate = None,
    tz: TimeZone = "UTC",
    interval: Interval = "day",
) -> AnalyticsResponse:
    """Clicks on all the user's links (deleted links excluded), with the most-clicked links."""
    period = await resolve_range(db, start, end, tz, interval)
    query = AnalyticsQuery(
        scope=owner_scope(current_user.id), period=period, account_id=current_user.id
    )
    return await _load(db, query, include_top_links=True)


@router.get("/links/{link_id}/analytics", response_model=AnalyticsResponse)
async def link_analytics(
    link_id: int,
    current_user: ApiReader,
    db: DbSession,
    start: StartDate = None,
    end: EndDate = None,
    tz: TimeZone = "UTC",
    interval: Interval = "day",
) -> AnalyticsResponse:
    """Clicks on one of the user's links; 404 for anyone else's link or a deleted one."""
    link = await get_owned_link(db, link_id, current_user)
    period = await resolve_range(db, start, end, tz, interval)
    query = AnalyticsQuery(scope=link_scope(link.id), period=period)
    return await _load(db, query, include_top_links=False)
