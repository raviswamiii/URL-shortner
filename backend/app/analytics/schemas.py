"""Response models for the analytics API."""

from datetime import date
from typing import Literal

from pydantic import BaseModel

Interval = Literal["day", "week", "month"]


class AnalyticsRange(BaseModel):
    """The period the numbers cover, as the server understood the request."""

    start: date
    end: date
    """Inclusive: clicks up to the end of this day, in `tz`."""
    tz: str
    interval: Interval


class TimelinePoint(BaseModel):
    period: date
    """First day of the day, week (Monday) or month. The first and last periods can reach outside
    the range; only clicks inside the range are counted."""
    clicks: int


class BreakdownItem(BaseModel):
    value: str | None
    """None when the value is unknown; for referrers, None means a direct visit."""
    clicks: int


class CityItem(BreakdownItem):
    country_code: str | None
    """The same city name can exist in several countries, so cities are grouped with theirs."""


class Breakdown(BaseModel):
    items: list[BreakdownItem]
    """The most-clicked values, most first (at most 10)."""
    other: int
    """Clicks on every value not listed in `items`."""


class CityBreakdown(BaseModel):
    items: list[CityItem]
    other: int


class TopLink(BaseModel):
    id: int
    short_code: str
    short_url: str
    url: str
    clicks: int


class AnalyticsResponse(BaseModel):
    range: AnalyticsRange
    total_clicks: int
    timeline: list[TimelinePoint]
    referrers: Breakdown
    countries: Breakdown
    cities: CityBreakdown
    languages: Breakdown
    devices: Breakdown
    operating_systems: Breakdown
    browsers: Breakdown
    by_weekday_hour: list[list[int]]
    """7 rows (Monday first) of 24 hourly counts, in `tz`."""
    top_links: list[TopLink] | None = None
    """The most-clicked links; only in the all-links answer."""
