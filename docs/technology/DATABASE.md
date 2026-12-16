# Database Engineering Guidelines

These guidelines apply to relational and non-relational databases, including PostgreSQL, MySQL, MongoDB, SQLite and others.

## Project Database Stack

Selected in ADR-006 and ADR-009:
- PostgreSQL 16 (`postgres:16-alpine`) via root `docker-compose.yml` with persistent volume `postgres_data` and `pg_isready` healthcheck.
- SQLAlchemy 2.0 async engine + `asyncpg` in `backend/app/database.py`.
- Models in `backend/app/models.py` (`User` → `users` table, `Link` → `links` table with nullable `user_id` FK, `ContactMessage` → `contact_messages` table).
- Migrations managed by Alembic (`backend/alembic/`); run `.venv\Scripts\python.exe -m alembic upgrade head` inside `backend/`. Every migration has a working `downgrade()`; test both directions on `shrto9_test` before applying to the dev database.
- Links are soft-deleted (`deleted_at`); every list and owner query must filter `deleted_at IS NULL`. Tags are a `VARCHAR(32)[]` column with a GIN index, queried with `@>` (`Link.tags.contains([...])`) (ADR-012).
- Integration tests use a separate `shrto9_test` database in the same container (`TEST_DATABASE_URL`), never the dev database.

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