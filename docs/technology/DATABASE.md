# Database Engineering Guidelines

These guidelines apply to relational and non-relational databases, including PostgreSQL, MySQL, MongoDB, SQLite and others.

## Project Database Stack

Selected in ADR-006 and ADR-009, tuned in ADR-023:
- PostgreSQL 16 (`postgres:16-alpine`) via root `docker-compose.yml` with persistent volume `postgres_data` and `pg_isready` healthcheck. Docker's default 64 MB `/dev/shm` is too small for parallel maintenance on large tables: give production containers a larger `shm_size`, or set `max_parallel_maintenance_workers = 0` for that session.
- SQLAlchemy 2.1 async engine + `asyncpg` in `backend/app/database.py`: pool sizes and recycling from `DB_POOL_*`, pre-ping off, a per-statement timeout (`DB_STATEMENT_TIMEOUT_MS`, 10 s; a long owner command such as the rollup rebuild turns it off with `SET LOCAL` for its own transaction), and `hide_parameters=True` so SQL errors never show bound values. Use `127.0.0.1`, not `localhost`, in database URLs on Windows (about 2 s per new connection otherwise).
- Models in `backend/app/models.py`; every table and column is described in ARCHITECTURE.md ("Database Architecture").
- Migrations managed by Alembic (`backend/alembic/`); run `.venv\Scripts\python.exe -m alembic upgrade head` inside `backend/`. Every migration has a working `downgrade()`; test upgrade, downgrade and upgrade on `shrto9_test` before applying to the dev database, then run `alembic check`. A migration that fills a table from existing data uses frozen SQL in the migration itself, not application code.
- Links are soft-deleted (`deleted_at`); every list and owner query must filter `deleted_at IS NULL`. Tags are a `VARCHAR(32)[]` column with a GIN index, queried with `@>` (`Link.tags.contains([...])`) (ADR-012).
- Indexes follow measured queries: check plans with `EXPLAIN ANALYZE` or `auto_explain` on the synthetic `_bench` database (`scripts/seed_synthetic.py`, `scripts/bench_queries.py`; README) before adding one.
- Counters that may be lost on a crash (rate limits) live in an UNLOGGED table; a crash resets them to a fresh window (ADR-023).
- Pre-counted data (the account rollups) is changed in the same transaction as the rows it counts, in key order so concurrent writers don't deadlock, and can always be rebuilt from the source rows (`python -m app.cli rebuild-click-rollups`).
- Backups: `scripts/db_backup.py backup|restore` (`pg_dump` custom format; a restore needs `--confirm DBNAME` and runs in one transaction). Backups hold personal data; secrets (`JWT_SECRET_KEY`, `TOTP_ENCRYPTION_KEY`) are kept apart from them (README "Backups").
- Integration tests use a separate `shrto9_test` database in the same container (`TEST_DATABASE_URL`), never the dev database. Throwaway databases for measurements end in `_bench` and are dropped afterwards.

## 1. Technology Detection

- Identify the actual database and data-access technology.
- Inspect existing schemas, models, migrations and configuration.
- Follow database-specific best practices.

## 2. Data Modeling

- Design schemas according to actual business requirements.
- Use appropriate data types.
- Define constraints and relationships.
- Avoid unnecessary duplication.
- Avoid unnecessary complexity in data models.

## 3. Data Integrity

- Enforce important constraints.
- Validate data at appropriate application and database boundaries.
- Maintain referential integrity where applicable.
- Use transactions for operations requiring atomicity.

## 4. Query Design

- Write efficient and understandable queries.
- Avoid unnecessary database requests.
- Watch for N+1 query problems.
- Use pagination when appropriate.
- Introduce indexes based on query patterns and measured needs.

## 5. Migrations and Schema Changes

- Use the migration approach supported by the selected technology.
- Never make destructive schema changes without reviewing their impact.
- Preserve existing data.
- Document important schema changes.
- Verify migrations before production deployment.

## 6. Security

- Use secure database credentials.
- Never expose database credentials in frontend code.
- Use parameterized queries or safe query builders.
- Apply appropriate access restrictions.
- Protect sensitive data.
- Avoid logging confidential information.

## 7. Backup and Recovery

- Consider backup and recovery requirements.
- Document important recovery procedures.
- Verify backup strategies where applicable.

## 8. Final Review

Check:
- Schema correctness.
- Relationships and constraints.
- Query efficiency.
- Indexes.
- Migration safety.
- Data integrity.
- Security.