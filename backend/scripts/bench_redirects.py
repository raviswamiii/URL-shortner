"""Measure short-link redirect latency against a running backend (Phase 10).

Run it only against a throwaway database: it inserts benchmark links, and every redirect
records a click. The database name must end in "_bench".

    python scripts/bench_redirects.py \
        --database-url postgresql://user:pass@127.0.0.1:5434/shrto9_bench \
        --base-url http://127.0.0.1:8001

It reports p50, p95 and p99 latency, requests per second and errors for each concurrency
level, plus the highest number of database connections seen (a pool that is used up shows
as connections stuck at the pool limit and a growing tail latency).
"""

from __future__ import annotations

import argparse
import asyncio
import random
import statistics
import time
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from urllib.parse import urlsplit

import asyncpg
import httpx

CODE_PREFIX = "bench"


@dataclass
class RunResult:
    concurrency: int
    latencies_ms: list[float]
    errors: Counter[str]
    seconds: float
    max_connections: int
    max_active: int


def plain_dsn(database_url: str) -> str:
    """asyncpg wants postgresql://, not SQLAlchemy's postgresql+asyncpg://."""
    return database_url.replace("postgresql+asyncpg://", "postgresql://", 1)


def database_name(dsn: str) -> str:
    return urlsplit(dsn).path.lstrip("/")


async def seed_links(dsn: str, count: int) -> list[str]:
    """Insert `count` default-domain links once and return their codes."""
    codes = [f"{CODE_PREFIX}{index:06d}" for index in range(count)]
    connection = await asyncpg.connect(dsn)
    try:
        await connection.executemany(
            "INSERT INTO links (short_code, original_url) VALUES ($1, $2) ON CONFLICT DO NOTHING",
            [(code, f"https://example.com/page/{code}") for code in codes],
        )
    finally:
        await connection.close()
    return codes


async def sample_connections(dsn: str, stop: asyncio.Event) -> tuple[int, int]:
    """Watch pg_stat_activity: the most connections, and the most busy at once."""
    name = database_name(dsn)
    connection = await asyncpg.connect(dsn)
    most, most_active = 0, 0
    try:
        while not stop.is_set():
            row = await connection.fetchrow(
                "SELECT count(*) AS total, count(*) FILTER (WHERE state = 'active') AS active "
                "FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()",
                name,
            )
            most = max(most, row["total"])
            most_active = max(most_active, row["active"])
            await asyncio.sleep(0.05)
    finally:
        await connection.close()
    return most, most_active


async def _drive(
    base_url: str, codes: list[str], concurrency: int, total: int
) -> tuple[list[float], Counter[str]]:
    """One client process: `concurrency` parallel clients sharing `total` redirects."""
    queue: asyncio.Queue[str] = asyncio.Queue()
    for _ in range(total):
        queue.put_nowait(random.choice(codes))
    latencies: list[float] = []
    errors: Counter[str] = Counter()
    limits = httpx.Limits(max_connections=concurrency, max_keepalive_connections=concurrency)

    async with httpx.AsyncClient(
        base_url=base_url, follow_redirects=False, limits=limits, timeout=30
    ) as client:

        async def worker() -> None:
            while True:
                try:
                    code = queue.get_nowait()
                except asyncio.QueueEmpty:
                    return
                started = time.perf_counter()
                try:
                    response = await client.get(f"/{code}")
                    if response.status_code != 302:
                        errors[f"HTTP {response.status_code}"] += 1
                except httpx.HTTPError as exc:
                    errors[type(exc).__name__] += 1
                latencies.append((time.perf_counter() - started) * 1000)

        await asyncio.gather(*(worker() for _ in range(concurrency)))
    return latencies, errors


def client_process(
    base_url: str, codes: list[str], concurrency: int, total: int
) -> tuple[list[float], Counter[str]]:
    return asyncio.run(_drive(base_url, codes, concurrency, total))


async def run_level(
    executor: ProcessPoolExecutor,
    base_url: str,
    dsn: str,
    codes: list[str],
    concurrency: int,
    total: int,
    processes: int,
) -> RunResult:
    """Spread the clients over several processes: one Python client process tops out at
    roughly 100-200 requests per second, which would otherwise be measured instead of the
    server."""
    processes = max(1, min(processes, concurrency))
    loop = asyncio.get_running_loop()
    shares = [
        (
            concurrency // processes + (index < concurrency % processes),
            total // processes + (index < total % processes),
        )
        for index in range(processes)
    ]
    stop = asyncio.Event()
    sampler = asyncio.create_task(sample_connections(dsn, stop))
    started = time.perf_counter()
    results = await asyncio.gather(
        *(
            loop.run_in_executor(executor, client_process, base_url, codes, clients, count)
            for clients, count in shares
        )
    )
    seconds = time.perf_counter() - started
    # Let background click inserts finish before the next level starts.
    await asyncio.sleep(1)
    stop.set()
    max_connections, max_active = await sampler
    latencies = [value for values, _ in results for value in values]
    errors = sum((counts for _, counts in results), Counter())
    return RunResult(concurrency, latencies, errors, seconds, max_connections, max_active)


def percentile(values: list[float], fraction: float) -> float:
    ordered = sorted(values)
    index = min(len(ordered) - 1, round(fraction * (len(ordered) - 1)))
    return ordered[index]


def report(result: RunResult) -> str:
    values = result.latencies_ms
    line = (
        f"{result.concurrency:>11} | {len(values):>8} | {percentile(values, 0.50):>7.1f} | "
        f"{percentile(values, 0.95):>7.1f} | {percentile(values, 0.99):>7.1f} | "
        f"{statistics.fmean(values):>7.1f} | {len(values) / result.seconds:>7.0f} | "
        f"{result.errors.total():>6} | {result.max_connections:>5} | {result.max_active:>6}"
    )
    if result.errors:
        kinds = ", ".join(f"{kind}: {count}" for kind, count in result.errors.most_common())
        line += f"\n{'':>11}   errors: {kinds}"
    return line


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--database-url", required=True)
    parser.add_argument("--base-url", default="http://127.0.0.1:8001")
    parser.add_argument("--links", type=int, default=1000)
    parser.add_argument("--requests", type=int, default=2000, help="per concurrency level")
    parser.add_argument("--concurrency", default="1,20,50")
    parser.add_argument("--processes", type=int, default=4, help="client processes")
    args = parser.parse_args()

    dsn = plain_dsn(args.database_url)
    if not database_name(dsn).endswith("_bench"):
        raise SystemExit("Refusing to run: the database name must end in '_bench'.")

    codes = await seed_links(dsn, args.links)
    levels = [int(level) for level in args.concurrency.split(",")]
    with ProcessPoolExecutor(max_workers=args.processes) as executor:
        # Warm-up (not reported): starts the client processes and the server's connections.
        await run_level(executor, args.base_url, dsn, codes, 8, 200, args.processes)
        print(
            "concurrency | requests |  p50 ms |  p95 ms |  p99 ms | mean ms |   req/s | "
            "errors | conns | active"
        )
        for level in levels:
            result = await run_level(
                executor, args.base_url, dsn, codes, level, args.requests, args.processes
            )
            print(report(result))


if __name__ == "__main__":
    asyncio.run(main())
