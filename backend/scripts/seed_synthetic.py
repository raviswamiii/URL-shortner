"""Fill a throwaway database with large synthetic data for query and index checks (Phase 10).

Run it only against an empty database migrated to head whose name ends in "_bench":

    python scripts/seed_synthetic.py \
        --database-url postgresql://user:pass@127.0.0.1:5434/shrto9_bench

Defaults: 20,000 users, 1,000,000 links and 5,000,000 clicks over two years. The first user is a
super admin and the second a heavy user owning 200,000 links, one of which ("the hot link") holds
a fifth of the clicks. Every account gets the same sign-in value, generated here and printed
once; `scripts/bench_queries.py` takes it to time the list and analytics endpoints. Clicks are
loaded straight into `clicks`, so the analytics rollups are rebuilt from them at the end.
"""

from __future__ import annotations

import argparse
import asyncio
import secrets
import sys
import time
from pathlib import Path
from urllib.parse import urlsplit

import asyncpg
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.security import hash_password  # noqa: E402
from app.tracking.rollups import rebuild_click_rollups  # noqa: E402

DAYS = 730
EMAIL_DOMAIN = "example.com"

CLICKS_SQL = """
    INSERT INTO clicks (link_id, clicked_at, referrer_host, country_code, city, language,
                        device_type, os, browser)
    SELECT {link_id},
           now() - random() * $2 * interval '1 day',
           CASE WHEN i % 5 = 0 THEN NULL ELSE 'site-' || (i % 401) || '.example' END,
           (ARRAY['US', 'IN', 'DE', 'GB', 'BR', 'FR', 'JP', NULL])[1 + i % 8],
           CASE WHEN i % 7 = 0 THEN NULL ELSE 'City ' || (i % 2003) END,
           (ARRAY['en-US', 'hi-IN', 'de-DE', 'en-GB', NULL])[1 + i % 5],
           (ARRAY['mobile', 'desktop', 'tablet', 'other'])[1 + i % 4],
           (ARRAY['Android', 'Windows', 'iOS', 'macOS', 'Linux'])[1 + i % 5],
           (ARRAY['Chrome', 'Safari', 'Firefox', 'Edge'])[1 + i % 4]
    FROM generate_series(1, $1) AS i
"""


async def rebuild_rollups(dsn: str) -> None:
    """Count the loaded clicks into the accounts' analytics rollups (ADR-023)."""
    started = time.perf_counter()
    engine = create_async_engine(dsn.replace("postgresql://", "postgresql+asyncpg://", 1))
    try:
        async with AsyncSession(engine) as session:
            await rebuild_click_rollups(session)
            await session.commit()
    finally:
        await engine.dispose()
    print(f"analytics rollups: rebuilt in {time.perf_counter() - started:.1f}s", flush=True)


def plain_dsn(database_url: str) -> str:
    """asyncpg wants postgresql://, not SQLAlchemy's postgresql+asyncpg://."""
    return database_url.replace("postgresql+asyncpg://", "postgresql://", 1)


async def timed(connection: asyncpg.Connection, label: str, sql: str, *args: object) -> None:
    started = time.perf_counter()
    status = await connection.execute(sql, *args)
    print(f"{label}: {status} in {time.perf_counter() - started:.1f}s", flush=True)


async def seed_accounts_and_links(
    connection: asyncpg.Connection, sign_in: str, users: int, links: int, heavy_links: int
) -> None:
    await timed(
        connection,
        "users",
        """
        INSERT INTO users (name, email, password_hash, role, created_at, blocked_at, deleted_at)
        SELECT 'Bench user ' || i, 'bench-user-' || i || '@' || $3, $1,
               CASE WHEN i = 1 THEN 'super_admin' WHEN i % 500 = 0 THEN 'admin' ELSE 'user' END,
               now() - (i % $4) * interval '1 day',
               CASE WHEN i > 2 AND i % 100 = 0 THEN now() END,
               CASE WHEN i > 2 AND i % 150 = 0 THEN now() END
        FROM generate_series(1, $2) AS i
        """,
        hash_password(sign_in),
        users,
        EMAIL_DOMAIN,
        DAYS,
    )
    # One INSERT in a fresh database: the ids are consecutive.
    first_user = await connection.fetchval("SELECT min(id) FROM users")
    await timed(
        connection,
        "links",
        """
        INSERT INTO links (short_code, original_url, user_id, tags, expires_at, deleted_at,
                           disabled_at, created_at)
        SELECT 'syn' || to_hex(i),
               'https://example.com/' || md5(i::text) || '/page',
               CASE WHEN i <= $2 THEN $3 + 1
                    WHEN i % 10 = 0 THEN NULL
                    ELSE $3 + 2 + (i % ($4 - 2)) END,
               CASE WHEN i % 3 = 0
                    THEN ARRAY[(ARRAY['news', 'promo', 'docs', 'social', 'email'])[1 + i % 5]]
                    ELSE '{}' END::varchar(32)[],
               CASE WHEN i % 10 = 1 THEN now() + ((i % 60) - 30) * interval '1 day' END,
               CASE WHEN i % 20 = 2 THEN now() END,
               CASE WHEN i % 200 = 3 THEN now() END,
               now() - (i % $5) * interval '1 day' - (i % 86400) * interval '1 second'
        FROM generate_series(1, $1) AS i
        """,
        links,
        heavy_links,
        first_user,
        users,
        DAYS,
    )


async def seed_clicks(connection: asyncpg.Connection, links: int, clicks: int) -> None:
    first_link = await connection.fetchval("SELECT min(id) FROM links")
    hot, heavy = clicks // 5, clicks * 2 // 5
    days = float(DAYS)
    await timed(
        connection, "clicks on the hot link", CLICKS_SQL.format(link_id="$3"), hot, days, first_link
    )
    await timed(
        connection,
        "clicks on the heavy user's first 1,000 links",
        CLICKS_SQL.format(link_id="$3 + (random() * 999)::int"),
        heavy,
        days,
        first_link,
    )
    await timed(
        connection,
        "clicks on all links",
        CLICKS_SQL.format(link_id="$3 + floor(random() * $4)::bigint"),
        clicks - hot - heavy,
        days,
        first_link,
        float(links),
    )


async def seed_admin_data(connection: asyncpg.Connection) -> None:
    admin_id = await connection.fetchval("SELECT min(id) FROM users")
    await timed(
        connection,
        "contact messages",
        """
        INSERT INTO contact_messages (name, email, topic, message, created_at, handled_at)
        SELECT 'Visitor ' || i, 'visitor-' || i || '@' || $2, 'general',
               'Synthetic message number ' || i,
               now() - (i % $3) * interval '1 day',
               CASE WHEN i % 3 = 0 THEN now() END
        FROM generate_series(1, $1) AS i
        """,
        50_000,
        EMAIL_DOMAIN,
        DAYS,
    )
    await timed(
        connection,
        "activity log",
        """
        INSERT INTO admin_activity_logs (admin_id, admin_email, admin_role, action, target_type,
                                         target_id, target_label, created_at)
        SELECT $2, 'bench-user-1@' || $3, 'super_admin',
               (ARRAY['link.disable', 'user.block', 'message.handle', 'link.enable'])[1 + i % 4],
               'link', i, 'syn' || to_hex(i), now() - (i % $4) * interval '1 day'
        FROM generate_series(1, $1) AS i
        """,
        200_000,
        admin_id,
        EMAIL_DOMAIN,
        DAYS,
    )


async def seed(dsn: str, users: int, links: int, heavy_links: int, clicks: int) -> str:
    sign_in = secrets.token_urlsafe(12)
    connection = await asyncpg.connect(dsn)
    try:
        if await connection.fetchval("SELECT count(*) FROM users"):
            raise SystemExit("The database already has users: seed an empty one.")
        await seed_accounts_and_links(connection, sign_in, users, links, heavy_links)
        await seed_clicks(connection, links, clicks)
        await seed_admin_data(connection)
        await rebuild_rollups(dsn)
        await timed(connection, "analyze", "ANALYZE")
    finally:
        await connection.close()
    return sign_in


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--database-url", required=True)
    parser.add_argument("--users", type=int, default=20_000)
    parser.add_argument("--links", type=int, default=1_000_000)
    parser.add_argument("--heavy-links", type=int, default=200_000)
    parser.add_argument("--clicks", type=int, default=5_000_000)
    args = parser.parse_args()
    dsn = plain_dsn(args.database_url)
    if not urlsplit(dsn).path.lstrip("/").endswith("_bench"):
        raise SystemExit("Refusing to run: the database name must end in '_bench'.")
    if args.heavy_links >= args.links or args.users < 3 or args.heavy_links < 1000:
        raise SystemExit("Need at least 3 users, 1,000 heavy links, and more links than those.")
    sign_in = asyncio.run(seed(dsn, args.users, args.links, args.heavy_links, args.clicks))
    print(f"Every account signs in with: {sign_in}")
    print(f"Super admin: bench-user-1@{EMAIL_DOMAIN}; heavy user: bench-user-2@{EMAIL_DOMAIN}")


if __name__ == "__main__":
    main()
