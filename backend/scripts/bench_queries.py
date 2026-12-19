"""Time the list, search and analytics endpoints against a running backend (Phase 10).

Use it with a database filled by `scripts/seed_synthetic.py`; the backend must use that
database. Every request is a read, so nothing changes apart from the logins.

    python scripts/bench_queries.py --base-url http://127.0.0.1:8001 --sign-in <value>

The sign-in value is the one `seed_synthetic.py` printed (it can also come from the
BENCH_SIGN_IN environment variable). For each endpoint it prints the median and the slowest
of `--repeat` requests, in milliseconds, and flags anything that didn't answer 200.
"""

from __future__ import annotations

import argparse
import asyncio
import os
import statistics
import time
from datetime import date, timedelta

import httpx

ADMIN_EMAIL = "bench-user-1@example.com"
HEAVY_EMAIL = "bench-user-2@example.com"


def user_paths(hot_link: int) -> list[str]:
    two_years_ago = (date.today() - timedelta(days=730)).isoformat()
    analytics = f"/api/v1/links/{hot_link}/analytics"
    return [
        "/api/v1/links",
        "/api/v1/links?page=10000&page_size=20",
        "/api/v1/links?q=abc",
        "/api/v1/links?tag=news",
        "/api/v1/links?status=active",
        "/api/v1/links?status=expiring",
        "/api/v1/links?status=expired",
        "/api/v1/links?sort=oldest",
        "/api/v1/links?sort=alias",
        "/api/v1/links?sort=expiring",
        "/api/v1/links/summary",
        "/api/v1/tags",
        analytics,
        f"{analytics}?start={two_years_ago}&interval=month",
        f"{analytics}?start={two_years_ago}&interval=day&tz=Asia/Kolkata",
        "/api/v1/analytics",
        f"/api/v1/analytics?start={two_years_ago}&interval=month",
    ]


def admin_paths(heavy_user: int) -> list[str]:
    return [
        "/api/v1/admin/stats",
        "/api/v1/admin/users",
        "/api/v1/admin/users?page=900",
        "/api/v1/admin/users?q=bench-user-1999",
        "/api/v1/admin/users?sort=name",
        "/api/v1/admin/users?state=blocked",
        f"/api/v1/admin/users/{heavy_user}",
        f"/api/v1/admin/users/{heavy_user}/links",
        f"/api/v1/admin/users/{heavy_user}/links?status=expired",
        "/api/v1/admin/links",
        "/api/v1/admin/links?page=10000",
        "/api/v1/admin/links?q=syn1f",
        "/api/v1/admin/links?q=example.com/0a",
        "/api/v1/admin/links?status=active",
        "/api/v1/admin/links?status=expired",
        "/api/v1/admin/links?status=disabled",
        "/api/v1/admin/links?status=deleted",
        "/api/v1/admin/links?status=owner_unavailable",
        "/api/v1/admin/links?sort=alias",
        "/api/v1/admin/messages",
        "/api/v1/admin/messages?state=all&q=number 4",
        "/api/v1/admin/activity",
        "/api/v1/admin/activity?q=syn1f",
        "/api/v1/admin/activity?action=user.block",
        "/api/v1/admin/super/admins",
    ]


async def log_in(base_url: str, email: str, sign_in: str) -> httpx.AsyncClient:
    client = httpx.AsyncClient(base_url=base_url, timeout=120)
    response = await client.post("/api/v1/auth/login", json={"email": email, "password": sign_in})
    response.raise_for_status()
    return client


async def time_paths(client: httpx.AsyncClient, paths: list[str], repeat: int) -> None:
    for path in paths:
        timings: list[float] = []
        statuses: set[int | str] = set()
        for _ in range(repeat):
            started = time.perf_counter()
            try:
                statuses.add((await client.get(path)).status_code)
            except httpx.TimeoutException:
                statuses.add("timeout")
            timings.append((time.perf_counter() - started) * 1000)
        flag = "" if statuses == {200} else f"  status {sorted(map(str, statuses))}"
        print(f"{statistics.median(timings):8.1f} {max(timings):8.1f}  {path}{flag}", flush=True)


async def run(base_url: str, sign_in: str, repeat: int) -> None:
    heavy = await log_in(base_url, HEAVY_EMAIL, sign_in)
    admin = await log_in(base_url, ADMIN_EMAIL, sign_in)
    try:
        heavy_user = (await heavy.get("/api/v1/auth/me")).json()["user"]["id"]
        # The seeded "hot link" has the most clicks in any range.
        overview = (await heavy.get("/api/v1/analytics")).json()
        hot_link = overview["top_links"][0]["id"]
        print("  median  slowest  path (ms)")
        await time_paths(heavy, user_paths(hot_link), repeat)
        await time_paths(admin, admin_paths(heavy_user), repeat)
    finally:
        await heavy.aclose()
        await admin.aclose()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--base-url", default="http://127.0.0.1:8001")
    parser.add_argument("--sign-in", default=os.environ.get("BENCH_SIGN_IN"))
    parser.add_argument("--repeat", type=int, default=5)
    args = parser.parse_args()
    if not args.sign_in:
        raise SystemExit("Pass --sign-in or set BENCH_SIGN_IN (printed by seed_synthetic.py).")
    asyncio.run(run(args.base_url, args.sign_in, args.repeat))


if __name__ == "__main__":
    main()
