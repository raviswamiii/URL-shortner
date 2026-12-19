"""Rate limits shared by every backend worker, counted in PostgreSQL (ADR-023).

Each limit counts requests in fixed windows (for example 10 per 15 minutes, starting at :00, :15,
:30 and :45). A window is never longer than 24 hours and nothing is ever locked permanently: when
a window ends its count starts again from zero.

The counts live in the UNLOGGED table `rate_limit_counters` (migration 0013). Each counted
request is one atomic upsert, committed at once, so every worker sees the same count and a later
error in the request can't undo it. After a database crash PostgreSQL empties UNLOGGED tables, so
every count starts from zero (see docs/DECISIONS.md ADR-023). Rows of ended windows are deleted
now and then during normal requests.

Counter names never hold raw keys: every part (an IP address, an email, an id) is replaced by a
keyed hash, so the table holds no personal data.

If the database can't be reached, a limited endpoint answers 503 instead of skipping its limit.
"""

import hashlib
import hmac
import itertools
import logging
import math
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Annotated, NoReturn, Protocol

from fastapi import Depends, HTTPException, status
from sqlalchemy import ColumnElement, delete, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.models import RateLimitCount

logger = logging.getLogger(__name__)

MAX_WINDOW_SECONDS = 24 * 60 * 60
# Ended windows are deleted on every this-many-th counted request of a worker.
CLEANUP_EVERY = 500
UNAVAILABLE_MESSAGE = "This service is temporarily unavailable. Try again in a minute."

_BUCKET_KEY = hashlib.sha256(b"shrto9 rate limit|" + settings.jwt_secret_key.encode()).digest()
_counted = itertools.count(1)


@dataclass(frozen=True)
class RateLimitResult:
    """One request's outcome: the budget, what is left of it, and the wait when it ran out."""

    limit: int
    remaining: int
    retry_after: int | None

    @property
    def allowed(self) -> bool:
        return self.retry_after is None


class RateLimitCounter(Protocol):
    """Where counts are kept. The app uses PostgreSQL; tests of fake sessions use memory."""

    async def add(self, bucket: str, window_start: datetime, expires_at: datetime) -> int:
        """Count one request in the window and return the window's new count."""
        ...

    async def current(self, bucket: str, window_start: datetime) -> int:
        """The window's count so far, without counting anything."""
        ...

    async def clear(self, buckets: list[str], prefixes: list[str]) -> int:
        """Delete these counters (exact names, or names starting with a prefix)."""
        ...


class PostgresRateLimitCounter:
    """Counts in `rate_limit_counters`, through the request's own database session.

    Each `add` commits at once. Limits are checked at the start of a request, before it changes
    anything, so the commit never saves half of the request's own work.
    """

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def add(self, bucket: str, window_start: datetime, expires_at: datetime) -> int:
        statement = (
            insert(RateLimitCount)
            .values(bucket=bucket, window_start=window_start, count=1, expires_at=expires_at)
            .on_conflict_do_update(
                index_elements=[RateLimitCount.bucket, RateLimitCount.window_start],
                set_={"count": RateLimitCount.count + 1},
            )
            .returning(RateLimitCount.count)
        )
        try:
            count = (await self.db.execute(statement)).scalar_one()
            if next(_counted) % CLEANUP_EVERY == 0:
                await self.db.execute(
                    delete(RateLimitCount).where(RateLimitCount.expires_at < _now())
                )
            await self.db.commit()
        except (SQLAlchemyError, OSError) as exc:
            await self._unavailable(exc)
        return count

    async def current(self, bucket: str, window_start: datetime) -> int:
        try:
            count = await self.db.scalar(
                select(RateLimitCount.count).where(
                    RateLimitCount.bucket == bucket, RateLimitCount.window_start == window_start
                )
            )
        except (SQLAlchemyError, OSError) as exc:
            await self._unavailable(exc)
        return count or 0

    async def clear(self, buckets: list[str], prefixes: list[str]) -> int:
        conditions: list[ColumnElement[bool]] = [
            RateLimitCount.bucket.startswith(prefix, autoescape=True) for prefix in prefixes
        ]
        if buckets:
            conditions.append(RateLimitCount.bucket.in_(buckets))
        if not conditions:
            return 0
        deleted = await self.db.scalars(
            delete(RateLimitCount).where(or_(*conditions)).returning(RateLimitCount.bucket)
        )
        return len(deleted.all())

    async def _unavailable(self, exc: Exception) -> NoReturn:
        await self.db.rollback()
        logger.error("Rate limit counter unavailable: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=UNAVAILABLE_MESSAGE
        ) from exc


def get_rate_limit_counter(db: Annotated[AsyncSession, Depends(get_db)]) -> RateLimitCounter:
    """The counter for this request (FastAPI dependency; tests may override it)."""
    return PostgresRateLimitCounter(db)


RateLimits = Annotated[RateLimitCounter, Depends(get_rate_limit_counter)]


def _now() -> datetime:
    return datetime.now(UTC)


def bucket_part(value: str) -> str:
    """A keyed hash of one key part, so counter names hold no IP addresses or emails."""
    return hmac.new(_BUCKET_KEY, value.encode(), hashlib.sha256).hexdigest()[:32]


class RateLimit:
    """One named limit: at most `max_requests` per fixed window of `window_seconds`.

    A limit of 0 or less turns it off (every request allowed). `max_requests` may be changed at
    run time (tests do).
    """

    def __init__(self, name: str, max_requests: int, window_seconds: int) -> None:
        if not 1 <= window_seconds <= MAX_WINDOW_SECONDS:
            raise ValueError("A rate limit window lasts between 1 second and 24 hours.")
        self.name = name
        self.max_requests = max_requests
        self.window_seconds = window_seconds

    def bucket(self, *key_parts: str) -> str:
        return ":".join([self.name, *(bucket_part(part) for part in key_parts)])

    def _window(self) -> tuple[datetime, datetime, int]:
        """The current window's start and end, and the whole seconds until it ends (at least 1)."""
        now = _now()
        start_seconds = math.floor(now.timestamp() / self.window_seconds) * self.window_seconds
        start = datetime.fromtimestamp(start_seconds, UTC)
        end = start + timedelta(seconds=self.window_seconds)
        return start, end, max(1, math.ceil((end - now).total_seconds()))

    @property
    def enabled(self) -> bool:
        return self.max_requests > 0

    async def hit(self, counter: RateLimitCounter, *key_parts: str) -> RateLimitResult:
        """Count this request, and refuse it when the window was already full."""
        if not self.enabled:
            return RateLimitResult(limit=0, remaining=0, retry_after=None)
        start, end, retry_after = self._window()
        count = await counter.add(self.bucket(*key_parts), start, end)
        if count > self.max_requests:
            return RateLimitResult(limit=self.max_requests, remaining=0, retry_after=retry_after)
        return RateLimitResult(
            limit=self.max_requests, remaining=self.max_requests - count, retry_after=None
        )

    async def enforce(self, counter: RateLimitCounter, *key_parts: str, message: str) -> None:
        """Count this request; raise 429 with Retry-After when it is over the limit.

        `message` may contain a `{retry_after}` placeholder for the wait in seconds.
        """
        result = await self.hit(counter, *key_parts)
        if result.retry_after is not None:
            raise too_many_requests(message, result.retry_after)

    async def retry_after_if_full(self, counter: RateLimitCounter, *key_parts: str) -> int | None:
        """Seconds to wait when the window is already full, without counting this request.

        Used with `record` for limits that count only failures (such as wrong passwords).
        """
        if not self.enabled:
            return None
        start, _, retry_after = self._window()
        count = await counter.current(self.bucket(*key_parts), start)
        return retry_after if count >= self.max_requests else None

    async def record(self, counter: RateLimitCounter, *key_parts: str) -> None:
        """Count one failure (see `retry_after_if_full`)."""
        if self.enabled:
            start, end, _ = self._window()
            await counter.add(self.bucket(*key_parts), start, end)


def too_many_requests(message: str, retry_after: int) -> HTTPException:
    """429 with the wait in `Retry-After` (a 429 always says when to try again)."""
    return HTTPException(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        detail=message.format(retry_after=retry_after),
        headers={"Retry-After": str(retry_after)},
    )
