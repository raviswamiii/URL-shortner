import math
import time
from collections import deque

from fastapi import Request


class SlidingWindowRateLimiter:
    """Simple in-memory sliding-window rate limiter keyed by client identifier."""

    def __init__(self, max_requests: int, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = {}

    def check(self, key: str) -> int | None:
        """Record a request if under limit; return Retry-After seconds when exceeded."""
        if self.max_requests <= 0:
            return None

        now = time.monotonic()
        cutoff = now - self.window_seconds
        bucket = self._hits.setdefault(key, deque())

        while bucket and bucket[0] <= cutoff:
            bucket.popleft()

        if len(bucket) >= self.max_requests:
            retry_after = max(1, math.ceil(bucket[0] + self.window_seconds - now))
            return retry_after

        bucket.append(now)

        # Periodically prune idle keys so memory does not grow unboundedly.
        if len(self._hits) > 1000:
            stale = [k for k, v in self._hits.items() if not v or v[-1] <= cutoff]
            for stale_key in stale:
                del self._hits[stale_key]

        return None

    def reset(self) -> None:
        """Clear recorded request windows (useful in tests)."""
        self._hits.clear()


def get_client_ip(request: Request) -> str:
    """Return the direct client host IP for rate-limiting."""
    if request.client and request.client.host:
        return request.client.host
    return "unknown"
