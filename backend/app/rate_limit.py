"""Rate limits kept in this process's memory.

Limitations (ADR-010, ADR-020): the counts are lost when the server restarts, and each backend
worker process keeps its own, so with N workers a client can make up to N times the limit.
Phase 10 can swap in a shared (Redis) limiter: callers only use `hit`, `check` and `reset`.
"""

import math
import time
from collections import deque
from dataclasses import dataclass

from fastapi import Request


@dataclass(frozen=True)
class RateLimitResult:
    """One request's outcome: the budget, what is left of it, and the wait when it ran out."""

    limit: int
    remaining: int
    retry_after: int | None

    @property
    def allowed(self) -> bool:
        return self.retry_after is None


class SlidingWindowRateLimiter:
    """Simple in-memory sliding-window rate limiter keyed by client identifier."""

    def __init__(self, max_requests: int, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = {}

    def check(self, key: str) -> int | None:
        """Record a request if under limit; return Retry-After seconds when exceeded."""
        return self.hit(key).retry_after

    def hit(self, key: str) -> RateLimitResult:
        """Record a request if under the limit and report the remaining budget.

        A limit of 0 or less turns the limiter off (every request allowed).
        """
        if self.max_requests <= 0:
            return RateLimitResult(limit=0, remaining=0, retry_after=None)

        now = time.monotonic()
        cutoff = now - self.window_seconds
        bucket = self._hits.setdefault(key, deque())

        while bucket and bucket[0] <= cutoff:
            bucket.popleft()

        if len(bucket) >= self.max_requests:
            retry_after = max(1, math.ceil(bucket[0] + self.window_seconds - now))
            return RateLimitResult(limit=self.max_requests, remaining=0, retry_after=retry_after)

        bucket.append(now)
        result = RateLimitResult(
            limit=self.max_requests,
            remaining=self.max_requests - len(bucket),
            retry_after=None,
        )

        # Periodically prune idle keys so memory does not grow unboundedly.
        if len(self._hits) > 1000:
            stale = [k for k, v in self._hits.items() if not v or v[-1] <= cutoff]
            for stale_key in stale:
                del self._hits[stale_key]

        return result

    def reset(self) -> None:
        """Clear recorded request windows (useful in tests)."""
        self._hits.clear()


def get_client_ip(request: Request) -> str:
    """Return the direct client host IP for rate-limiting."""
    if request.client and request.client.host:
        return request.client.host
    return "unknown"
