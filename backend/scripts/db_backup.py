"""Back up and restore the PostgreSQL database with pg_dump and pg_restore (Phase 10, ADR-023).

Run from backend/. A backup is one custom-format file (compressed, restorable table by table):

    python scripts/db_backup.py backup [--output-dir backups] [--docker-container NAME]

It reads DATABASE_URL (backend/.env or the environment), or --database-url. A restore always names
its target and repeats the database name, because it replaces everything in that database:

    python scripts/db_backup.py restore FILE --database-url URL --confirm DBNAME
        [--docker-container NAME]

The target database must exist; restore into a new, empty one first and check it before using
it in place of the old one. The restore runs in one transaction, so a failure leaves the target
as it was. Both commands print each table's row count, to compare the copy with the original.

--docker-container runs pg_dump/pg_restore inside the PostgreSQL container (for machines without
the PostgreSQL client tools); the database is then reached at --container-port (5432) inside it.
The password is passed in the PGPASSWORD environment variable, never on the command line.

Backups contain personal data (accounts, emails, links): keep them as private as the database.
Restoring also needs the same JWT_SECRET_KEY (sessions, rate-limit hashes) and, when admin 2FA
is used, TOTP_ENCRYPTION_KEY: keep those with the backups, separately (README).
"""

from __future__ import annotations

import argparse
import asyncio
import os
import subprocess
import sys
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import unquote, urlsplit

import asyncpg

BACKEND_DIR = Path(__file__).resolve().parent.parent


@dataclass(frozen=True)
class Target:
    host: str
    port: int
    user: str
    password: str
    database: str

    @classmethod
    def from_url(cls, database_url: str) -> Target:
        parts = urlsplit(database_url.replace("postgresql+asyncpg://", "postgresql://", 1))
        if parts.scheme != "postgresql" or not parts.path.strip("/"):
            raise SystemExit("The database URL must look like postgresql://user:pass@host/db.")
        return cls(
            host=parts.hostname or "localhost",
            port=parts.port or 5432,
            user=unquote(parts.username or ""),
            password=unquote(parts.password or ""),
            database=parts.path.strip("/"),
        )


def default_database_url() -> str:
    sys.path.insert(0, str(BACKEND_DIR))
    from app.config import settings

    return settings.database_url


def tool_command(tool: str, target: Target, args: argparse.Namespace) -> list[str]:
    """The pg_dump/pg_restore command, run directly or inside the container."""
    if args.docker_container:
        # "-e PGPASSWORD" without a value copies it from this process's environment.
        docker = ["docker", "exec", "-i", "-e", "PGPASSWORD", args.docker_container]
        return [*docker, tool, "-h", "localhost", "-p", str(args.container_port), "-U", target.user]
    return [tool, "-h", target.host, "-p", str(target.port), "-U", target.user]


def tool_environment(target: Target) -> dict[str, str]:
    return {**os.environ, "PGPASSWORD": target.password}


async def table_counts(target: Target) -> dict[str, int]:
    connection = await asyncpg.connect(
        host=target.host,
        port=target.port,
        user=target.user,
        password=target.password,
        database=target.database,
    )
    try:
        tables = await connection.fetch(
            "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
        )
        counts = {}
        for row in tables:
            # Names come from the catalog, quoted as identifiers.
            name = row["tablename"].replace('"', '""')
            counts[row["tablename"]] = await connection.fetchval(f'SELECT count(*) FROM "{name}"')
        return counts
    finally:
        await connection.close()


def print_counts(title: str, counts: dict[str, int]) -> None:
    print(title)
    for table, count in counts.items():
        print(f"  {table:28} {count:>12,}")


def backup(args: argparse.Namespace) -> None:
    target = Target.from_url(args.database_url or default_database_url())
    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    final = output_dir / f"{target.database}-{stamp}.dump"
    partial = final.with_suffix(".dump.partial")
    command = [
        *tool_command("pg_dump", target, args),
        "--format=custom",
        "--no-owner",
        "--no-privileges",
        # Rate-limit counts (UNLOGGED, ADR-023) only matter for minutes; a restore starts fresh.
        "--no-unlogged-table-data",
        target.database,
    ]
    with partial.open("wb") as out:
        result = subprocess.run(command, stdout=out, env=tool_environment(target), check=False)
    if result.returncode != 0:
        partial.unlink(missing_ok=True)
        raise SystemExit(f"pg_dump failed (exit {result.returncode}); no backup was written.")
    partial.chmod(0o600)  # owner only, where the file system supports it
    partial.replace(final)
    print(f"Backup written: {final} ({final.stat().st_size:,} bytes)")
    print_counts(f"Rows in {target.database}:", asyncio.run(table_counts(target)))


def restore(args: argparse.Namespace) -> None:
    target = Target.from_url(args.database_url)
    if args.confirm != target.database:
        raise SystemExit(
            f"Refusing to restore: pass --confirm {target.database} to replace that database."
        )
    source = Path(args.file)
    if not source.is_file():
        raise SystemExit(f"No backup file at {source}.")
    command = [
        *tool_command("pg_restore", target, args),
        "--clean",
        "--if-exists",
        "--no-owner",
        "--no-privileges",
        "--single-transaction",
        "--exit-on-error",
        "-d",
        target.database,
    ]
    with source.open("rb") as dump:
        result = subprocess.run(command, stdin=dump, env=tool_environment(target), check=False)
    if result.returncode != 0:
        raise SystemExit(f"pg_restore failed (exit {result.returncode}); nothing was changed.")
    print(f"Restored {source} into {target.database}.")
    print_counts(f"Rows in {target.database}:", asyncio.run(table_counts(target)))


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ("backup", "restore"):
        command = commands.add_parser(name)
        command.add_argument("--docker-container", help="run the tools in this container")
        command.add_argument("--container-port", type=int, default=5432)
        if name == "backup":
            command.add_argument("--database-url", help="default: DATABASE_URL")
            command.add_argument("--output-dir", default=str(BACKEND_DIR / "backups"))
            command.set_defaults(handler=backup)
        else:
            command.add_argument("file")
            command.add_argument("--database-url", required=True, help="the database to replace")
            command.add_argument("--confirm", required=True, help="the target database's name")
            command.set_defaults(handler=restore)
    return parser


def main(argv: list[str] | None = None) -> None:
    args = build_parser().parse_args(argv)
    args.handler(args)


if __name__ == "__main__":
    main()
