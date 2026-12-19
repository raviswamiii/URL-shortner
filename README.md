# SHRTO9

SHRTO9 is a URL shortener: it turns long URLs into short links that redirect to the original address. It supports link management, click analytics, branded domains, QR codes and a public API.

The application name is defined once in [`frontend/src/config/site.ts`](frontend/src/config/site.ts). Code that needs the name imports it from there.

> **Status:** Phases 1–10 are built across [`frontend/`](frontend/) and [`backend/`](backend/): the public website, the core URL shortener, user accounts, link management, click tracking, the analytics dashboard, branded domains, QR codes, the public API, and the Phase 10 performance and security work.
> - Visitors can shorten URLs anonymously (rate-limited).
> - Signed-in users manage their links on `/dashboard`: custom aliases (with a live availability check), tags, search, filters, sorting, editing, deleting, and expiration (Never, 90 days or a custom date, plus an account-wide default).
> - Expired and deleted short links show a clear page instead of redirecting.
> - The Contact page sends messages to the team (stored in the database; rate-limited).
> - A separate admin panel in [`admin/`](admin/) lets admins moderate accounts, links, branded domains, API keys and contact messages, with an activity log of every change.
> - Every visit to an active short link records an anonymous click (time, referring site, approximate location, language, device type, operating system and browser; bots excluded). The dashboard and the admin panel show each link's total clicks.
> - `/dashboard/analytics` charts clicks for all links or one link over any range up to 2 years (in the browser's time zone): clicks over time, top referrers, countries, cities, languages, devices, operating systems and browsers, popular days and hours, and top links.
>
> - `/dashboard/domains` connects up to 5 of your own domains (such as `go.yourbrand.com`), verified with a DNS TXT record; new links can use a verified domain. Each domain can send its root address and unknown short links to a page you choose. HTTPS for branded domains comes with deployment (Phase 11).
> - Every short link has a QR code (link list, Shorten page and the home page result), downloadable as PNG (up to 1024 px) or SVG. It opens the short link, so it keeps working when the destination changes.
> - `/dashboard/api-keys` creates API keys (read-only or full access, shown once) for scripts and other services. Keys work on the link, alias check, analytics, tag and domain endpoints described on `/api-docs`, with 60 requests per minute per key. Settings has a password change that can also revoke every key.
>
> - Phase 10 hardened the system: rate limits shared by every worker (in PostgreSQL), no indefinite lockouts, one setting for trusted proxies, destination rules for new links (private addresses, other shorteners, an admin-managed blocklist), sessions ended at logout, optional two-factor authentication for admins (off by default), pinned and audited dependencies, JSON logs with request ids, backup and restore scripts, and faster link lists and analytics for very large accounts.
>
> Deployment (Phase 11) comes next. See [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md).

## Technology

| Part | Technology |
|---|---|
| Frontend | Next.js 16 (App Router) with React 19, TypeScript and Tailwind CSS 4, plus `uqr` (QR codes), in [`frontend/`](frontend/) |
| Admin panel | A second Next.js 16 app with the same stack and design, in [`admin/`](admin/) |
| Backend | FastAPI (Python 3.11) with SQLAlchemy 2.1 (`asyncpg`), Alembic, `dnspython` (branded domain checks) and `cryptography` (admin 2FA secrets); dependencies pinned with hashes by `pip-tools`, in [`backend/`](backend/) |
| Database | PostgreSQL 16 (via Docker Compose for local development) |
| Cache | None; Redis only if measurements show a need (Phase 10 found none) |

## Getting Started (frontend)

Prerequisites: [Node.js](https://nodejs.org/) and npm. The project was set up with Node.js 24 and npm 11.

```bash
cd frontend
npm ci
npm run dev
```

Open http://localhost:3000. Switch between light and dark themes with the sun/moon button in the navbar.

### Configuration

Copy `frontend/.env.example` to `frontend/.env.local` and adjust it if needed:

| Variable | Purpose | Default |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Public URL of the site, used for canonical links, `sitemap.xml`, `robots.txt` and social-sharing tags. Set it to the real domain in production. | `http://localhost:3000` |
| `NEXT_PUBLIC_API_URL` | Base URL of the FastAPI backend (use `http://localhost:8000` locally to match `http://localhost:3000` for session cookies). | `http://localhost:8000` |

### Frontend scripts

Run these inside `frontend/`:

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm start` | Run the production build |
| `npm run lint` | Run ESLint |
| `npm test` | Run the unit tests in `tests/` (Node's built-in test runner) |

## Getting Started (backend & database)

Prerequisites: Docker Desktop (for PostgreSQL) and Python 3.11.

1. Copy `.env.example` to `.env` at the repository root and `backend/.env.example` to `backend/.env`, updating the database credentials (and `POSTGRES_PORT` if `5432` is already in use).
2. Start PostgreSQL, install backend dependencies, run migrations, and start FastAPI:

```bash
docker-compose up -d --wait
py -3.11 -m venv backend/.venv
backend/.venv/Scripts/python.exe -m pip install --require-hashes -r backend/requirements-dev.txt
cd backend
.venv/Scripts/python.exe -m alembic upgrade head
.venv/Scripts/python.exe -m app.serve --reload
```

Admin two-factor authentication is off by default (`ADMIN_TWO_FACTOR_ENABLED=false`). To turn it on, see Admin two-factor authentication.

Verify with `http://127.0.0.1:8000/health` (or interactive API docs at `http://127.0.0.1:8000/docs`). `python -m app.serve` is the supported start command (`--host`, `--port`, `--workers N`, `--reload`): it runs Uvicorn with Uvicorn's own proxy-header handling turned off, because by default Uvicorn believes `X-Forwarded-For` from `127.0.0.1`. Use `127.0.0.1` rather than `localhost` in `DATABASE_URL` and `TEST_DATABASE_URL`: Docker publishes PostgreSQL on `127.0.0.1` only, and on Windows every new connection to `localhost` first tries `::1` and waits about 2 seconds.

Run backend checks inside `backend/`:

```bash
.venv/Scripts/python.exe -m ruff check .
.venv/Scripts/python.exe -m ruff format --check .
.venv/Scripts/python.exe -m mypy
.venv/Scripts/python.exe -m pytest
.venv/Scripts/python.exe -m pip_audit -r requirements-dev.txt --require-hashes
```

### Backend dependencies

`requirements.in` (runtime) and `requirements-dev.in` (tests and tools) list what the backend needs, with version ranges. `requirements.txt` and `requirements-dev.txt` are generated from them by `pip-tools` and pin every package, including indirect ones, with hashes. Never edit the `.txt` files by hand. After changing an `.in` file, from inside `backend/`:

```bash
.venv/Scripts/python.exe -m piptools compile --generate-hashes --strip-extras --allow-unsafe -o requirements.txt requirements.in
.venv/Scripts/python.exe -m piptools compile --generate-hashes --strip-extras --allow-unsafe -o requirements-dev.txt requirements-dev.in
.venv/Scripts/python.exe -m pip install --require-hashes -r requirements-dev.txt
.venv/Scripts/python.exe -m pip_audit -r requirements-dev.txt --require-hashes
```

The files are compiled on Windows. Packages that only install on other systems (such as `uvloop` on Linux) are not in them, so compile them again on the production system before deploying (Phase 11). Review every new dependency before adding it (maintainer, license, release history, known vulnerabilities and what it pulls in) and record it in `docs/DECISIONS.md`.

### Measuring redirects

`scripts/bench_redirects.py` measures redirect latency (p50, p95, p99), requests per second, errors by kind, and database connections at 1, 20 and 50 parallel clients. Run it only against a throwaway database whose name ends in `_bench` (it inserts benchmark links, and every redirect records a click). From inside `backend/`, with a second backend started on that database (Git Bash shown):

```bash
docker exec shrto9-postgres createdb -U <postgres_user> shrto9_bench
DATABASE_URL="<your DATABASE_URL, database shrto9_bench>" .venv/Scripts/python.exe -m alembic upgrade head
DATABASE_URL="<same>" .venv/Scripts/python.exe -m app.serve --port 8001 --workers 4
.venv/Scripts/python.exe scripts/bench_redirects.py --database-url "<same>" --base-url http://127.0.0.1:8001 --processes 8
```

One Python client process can only send about 100–200 requests per second, so `--processes` spreads the clients over several processes. Numbers from a laptop that also runs the clients and Docker are only useful to compare changes; production capacity is measured on the production system (Phase 11).

### Checking queries with large data

`scripts/seed_synthetic.py` fills an empty, migrated `_bench` database with 20,000 users, 1,000,000 links and 5,000,000 clicks over two years (about 6 minutes, then about 15 more to count the clicks into the analytics rollups), including one account with 200,000 links and one link with a million clicks. It prints the sign-in value every seeded account shares. `scripts/bench_queries.py` then times the list, search, analytics and admin endpoints of a backend running on that database (reads only):

```bash
.venv/Scripts/python.exe scripts/seed_synthetic.py --database-url "<your DATABASE_URL, database shrto9_bench>"
DATABASE_URL="<same>" .venv/Scripts/python.exe -m app.serve --port 8001
.venv/Scripts/python.exe scripts/bench_queries.py --base-url http://127.0.0.1:8001 --sign-in "<the printed value>"
```

To see the plans of slow statements, turn on `auto_explain` for that database only, for example `ALTER DATABASE shrto9_bench SET session_preload_libraries = 'auto_explain'` and `ALTER DATABASE shrto9_bench SET auto_explain.log_min_duration = '50ms'`; plans then appear in `docker logs shrto9-postgres`. Drop the database when done.

### Logs

`python -m app.serve` writes one JSON object per line to standard error: time (UTC), level, logger, message, and during a request its `request_id`, plus one line per request with `method`, `path`, `status` and `duration_ms`. Every response carries the same id in its `X-Request-ID` header, and an unexpected error answers `500` with `{"detail": "...", "request_id": "..."}`, so a user's report can be matched to the log entry with the traceback. Logs never hold IP addresses, query strings or SQL values. `LOG_LEVEL` (default `INFO`) and `LOG_FORMAT` (`json`, or `text` for plain lines) are set in `backend/.env`. Starting with plain `uvicorn main:app` skips this setup (and Uvicorn's own access log, which records IP addresses, comes back).

### Backups

`scripts/db_backup.py` backs up and restores the database with `pg_dump`/`pg_restore` (custom format). Without the PostgreSQL client tools installed, `--docker-container shrto9-postgres` runs them inside the container. From inside `backend/`:

```bash
# Writes backups/<database>-<UTC time>.dump (DATABASE_URL from backend/.env) and prints each table's row count.
.venv/Scripts/python.exe scripts/db_backup.py backup --docker-container shrto9-postgres

# Restore into a new, empty database first, compare the printed row counts, then switch over.
docker exec shrto9-postgres createdb -U <postgres_user> shrto9_restored
.venv/Scripts/python.exe scripts/db_backup.py restore backups/<file>.dump \
  --database-url "<DATABASE_URL with database shrto9_restored>" --confirm shrto9_restored \
  --docker-container shrto9-postgres
```

A restore replaces everything in the target database, so it needs the target's URL and its name again in `--confirm`; it runs in one transaction, so a failed restore changes nothing. Rate-limit counts are not backed up (they only last minutes). Backups contain personal data: `backend/backups/` is ignored by git; keep copies encrypted and off the database server, and test a restore regularly. A restored database also needs the same `JWT_SECRET_KEY` and, if admin 2FA is used, `TOTP_ENCRYPTION_KEY` (see [Admin two-factor authentication](#admin-two-factor-authentication)); store those separately from the backups. Scheduling and off-site storage are set up with production (Phase 11).

### Backend integration tests

Some tests (search, tags, expiry, delete) need a real PostgreSQL database. They use a separate `shrto9_test` database and are skipped when `TEST_DATABASE_URL` is not set. Each test's changes are rolled back. To enable them:

1. Create the test database in the running container, using the database user from your root `.env`:

   ```bash
   docker exec shrto9-postgres createdb -U <postgres_user> -O <postgres_user> shrto9_test
   ```

2. Add `TEST_DATABASE_URL` to `backend/.env`. It is your `DATABASE_URL` with the database name changed to `shrto9_test`. Never point it at the development database: the tests refuse to run if the two match.
3. Migrate the test database from inside `backend/` (Git Bash shown):

   ```bash
   DATABASE_URL="<your TEST_DATABASE_URL>" .venv/Scripts/python.exe -m alembic upgrade head
   ```

4. Run `.venv/Scripts/python.exe -m pytest` as usual.

Run step 3 again after every new migration.

### Click locations (optional)

Clicks record an approximate country and city only when a location database is configured. Without it, everything else is still recorded and the location is left empty.

1. Download the free **IP to City Lite** database in MMDB format from [db-ip.com](https://db-ip.com/db/lite.php) (updated monthly, CC BY 4.0; the privacy page already carries the required credit). MaxMind GeoLite2 City also works.
2. Save it as `backend/data/dbip-city-lite.mmdb` (the `backend/data/` folder is git-ignored; never commit the file).
3. Set `GEOIP_DATABASE_PATH=data/dbip-city-lite.mmdb` in `backend/.env` and restart the backend.

Locally every visit comes from `127.0.0.1`, so the location stays empty in development. Behind a reverse proxy, set `TRUSTED_PROXY_IPS` to the proxy's addresses so the visitor's address is read from `X-Forwarded-For` (see `backend/.env.example`).

### Branded domains locally

A domain is verified with a TXT record on `_shrto9-verify.<domain>`, which only works for a real public domain. Tests fake the DNS lookup. To try the flow locally, add a domain on `/dashboard/domains` and mark that test domain verified in the database. Then open a link with a `Host` header, for example `curl -H "Host: go.example.com" http://127.0.0.1:8000/<code>`. Only `localhost`, `127.0.0.1` and the hosts of `SHORT_BASE_URL` and `FRONTEND_URL` serve default links; any other host answers `404`. `BRANDED_DOMAIN_TARGET` (the CNAME target users are told to use) and HTTPS for branded domains are set up at deployment (Phase 11).

### Deleting old clicks

Clicks are kept for `CLICK_RETENTION_DAYS` days (default 730, the 2 years the analytics page and the privacy page promise). Older clicks are deleted by a command, run once a day by the server's scheduler (cron, a systemd timer, or the host's scheduled jobs), from inside `backend/`:

```bash
.venv/Scripts/python.exe -m app.cli purge-old-clicks --dry-run   # only counts
.venv/Scripts/python.exe -m app.cli purge-old-clicks
```

On a Linux server the crontab line is, for example, `15 3 * * * cd /srv/shrto9/backend && .venv/bin/python -m app.cli purge-old-clicks`. It deletes in batches of 10,000, each in its own transaction, and records one "Deleted old clicks" entry in the admin activity log when it deleted anything. The app itself never deletes clicks, so several workers can't race each other.

### Analytics rollups

The "All links" analytics view reads pre-counted clicks per account (`account_click_times`, `account_click_values`, migration `0018`, ADR-023) instead of every click. The click writer and `purge-old-clicks` keep them up to date by themselves. Migration `0018` fills them from the existing clicks once (about 15 minutes per 5,000,000 clicks). Clicks put into the database any other way (an import, `scripts/seed_synthetic.py`, a restore of only the `clicks` table) are not counted until the rollups are rebuilt:

```bash
.venv/Scripts/python.exe -m app.cli rebuild-click-rollups
```

The rebuild locks the rollup tables while it runs. Redirects keep working, but on a large database click batches that wait more than the statement timeout (`DB_STATEMENT_TIMEOUT_MS`, 10 seconds) are dropped and logged, so run it when traffic is low.

### Sessions

A session lasts `ACCESS_TOKEN_EXPIRE_MINUTES` (default 60). Logging out ends it on the server too, so a copy of the cookie stops working; changing the password ends every session of the account.

### Failed-login limits

Only failed logins count toward the account limits: 10 per 15 minutes per account and IP address, and 50 per 15 minutes per account. A browser that has signed in to the account before carries a `shrto9_device` cookie (90 days, kept after logout) and skips the account-wide limit, so someone guessing a password from many addresses can't lock the owner out. The limits end with their 15-minute window; nothing locks an account for longer. To let an account in sooner, from inside `backend/`:

```bash
.venv/Scripts/python.exe -m app.cli clear-login-limits you@example.com
```

The command is recorded in the admin activity log.

### Refused destinations

New links, changed link destinations and branded-domain redirect addresses are refused (`422`) when they point to:

- a private, local or reserved address, in any spelling a browser accepts (`127.1`, `0x7f.1`, `[::ffff:127.0.0.1]` and so on) or a local name (`.local`, `.internal`, `.lan`, `localhost`…);
- this service's own hosts or a verified branded domain (a short link to a short link);
- another link shortener (`bit.ly`, `t.co`, `tinyurl.com` and others listed in `app/abuse.py`);
- a domain an admin blocked on the panel's **Blocked domains** page (its subdomains too).

Existing links are never re-checked or disabled automatically: blocking a domain affects new links and destination changes only. Admins disable existing links by hand.

Each backend worker saves clicks in batches: one transaction for up to 200 clicks, at least every half second. Stopping the server normally writes the waiting clicks first; clicks still waiting when a process is killed are lost (at most about half a second of visits).

PostgreSQL is published on `127.0.0.1` only. Rate limits (`ANON_RATE_LIMIT_PER_MINUTE`, `AUTH_RATE_LIMIT_PER_MINUTE`, `CONTACT_RATE_LIMIT_PER_HOUR`, `DOMAIN_VERIFY_RATE_LIMIT_PER_MINUTE`, `DOMAIN_CHECK_RATE_LIMIT_PER_MINUTE`, `API_KEY_RATE_LIMIT_PER_MINUTE`, `API_KEY_FAILURE_RATE_LIMIT_PER_MINUTE`) and the other backend settings (including the connection pool, `DB_*`, and `TRUSTED_PROXY_IPS`) are listed in `backend/.env.example`. Rate limits are counted in PostgreSQL (`rate_limit_counters`), so every backend worker shares them; per-IP limits count an IPv6 visitor by its /64 network. That table is `UNLOGGED`: a database crash empties it, which only gives everyone a fresh window (ADR-023). Also limited, with defaults in `backend/.env.example`: links per signed-in account per hour, anonymous links per IP per day, failed logins per account, and wrong admin 2FA codes (when 2FA is on). For production, set `COOKIE_SECURE=true` (HTTPS only) and `ENABLE_API_DOCS=false`.

## Admin panel

The admin panel is its own Next.js app in [`admin/`](admin/), on port 3001. It uses the same backend and the same session cookie as the customer site. Only accounts with the `admin` or `super_admin` role can use it.

1. Run the backend (above) and apply migration `0005_admin_roles` (`alembic upgrade head`).
2. Make sure `CORS_ORIGINS` in `backend/.env` includes `http://localhost:3001` (see `backend/.env.example`), then restart the backend. Admin writes are accepted only from the origins in `ADMIN_ORIGINS` (default `http://localhost:3001,http://127.0.0.1:3001`).
3. Register an account on the customer site, then make it a super admin from inside `backend/`:

   ```bash
   .venv/Scripts/python.exe -m app.cli grant-super-admin you@example.com
   ```

   `revoke-super-admin <email>` removes the role again (it refuses to remove the last super admin). `clear-login-limits <email>` resets an account's failed-login limits (see Failed-login limits). Super admin access can only be changed this way, never from the panel or the API. These commands are recorded in the panel's activity log. In Git Bash use forward slashes (`.venv/Scripts/python.exe`).

   With admin 2FA switched on, then give the account its first two-factor setup code (it prints the code once):

   ```bash
   .venv/Scripts/python.exe -m app.cli issue-2fa-code you@example.com
   ```
4. Start the panel:

   ```bash
   cd admin
   npm ci
   npm run dev
   ```

   Open http://localhost:3001 and log in. `npm run build`, `npm start`, `npm run lint` and `npm test` work as in `frontend/`. Copy `admin/.env.example` to `admin/.env.local` to change the URLs.

The **Blocked domains** page lists the domains new links may not point to; admins add one with a reason and remove it again, and both are logged. An account's page in the panel lists its branded domains and API keys (never a key or a verification token); admins can remove a domain (its links are deleted too) or revoke a key, under the same rules as blocking the account. The Users, Links, Messages and Activity lists keep their filters and page in the address bar, so a reload or a shared address shows the same list.

Super admins create admin accounts in the panel. Each new admin gets a temporary password, shown once, and replaces it at first sign-in; with admin 2FA on they also get a two-factor setup code and set up 2FA next. Locally both apps share the cookie (cookies ignore the port), so logging out of one logs out of the other. In production, serve the panel on the same site as the API (for example `admin.` and `api.` subdomains of one domain), add its origin to `CORS_ORIGINS`, set `ADMIN_ORIGINS` to that origin only, and set `COOKIE_SECURE=true`. See [`admin/README.md`](admin/README.md) and ADR-014.

### Admin two-factor authentication

**Off by default.** With `ADMIN_TWO_FACTOR_ENABLED=false` (the default) admins and super admins sign in to the panel with their password only, the 2FA endpoints answer `404`, new admins get no setup code, `issue-2fa-code` refuses to run, and the panel hides its 2FA links and buttons. A password is then the only thing protecting admin access, so use long, unique admin passwords.

To turn it on: make a key with `.venv/Scripts/python.exe -m app.cli generate-totp-key`, put it in `backend/.env` as `TOTP_ENCRYPTION_KEY`, set `ADMIN_TWO_FACTOR_ENABLED=true` and restart. With 2FA on the API refuses to start without the key, and every admin needs a setup code from `issue-2fa-code` (see below) before they can use the panel again. Switching it off later keeps each admin's 2FA setup in the database, unused, so switching back on brings it back.

With 2FA on, every admin and super admin signs in to the panel with a password and a 6-digit code from an authenticator app (Google Authenticator, 1Password, Aegis or any TOTP app). Until 2FA is set up, the panel shows only the setup page. Customer accounts are not affected.

- **First setup.** The admin signs in, enters their password and a one-time **setup code**, scans the QR code, enters a code from the app, and saves the ten **recovery codes** shown once. The setup code comes from a super admin (with the temporary password for a new admin, or **New 2FA setup code** on the Super admin page) or, for super admins, from `python -m app.cli issue-2fa-code <email>`. It works once, for 72 hours. Someone who only knows the password can't set up 2FA, so pass setup codes over a different channel from passwords.
- **Lost phone.** A recovery code opens the panel once in place of an app code. New codes: **Recovery codes** in the panel menu (asks for the password). With no phone and no recovery codes, ask a super admin (or the owner, for a super admin) for a new setup code: issuing one turns the old 2FA off.
- **Wrong codes** are limited to 5 per session and 20 per account per 15 minutes, then the account waits for the window to end. If that happens without you, someone may know your password: change it, which also ends their sessions.
- **After switching it on** every admin, including the first super admin, needs a setup code from `issue-2fa-code` before they can use the panel again.

The encryption key, `TOTP_ENCRYPTION_KEY`:

- Make it with `python -m app.cli generate-totp-key`. It is not `JWT_SECRET_KEY`; never reuse one for the other.
- Keep a copy in a password manager or secret store, **apart from the database backups**. A backup alone then reveals no secrets, and restoring one needs the stored key.
- Lost key: nobody can pass 2FA. Set a new key, run `python -m app.cli reset-2fa --all`, and issue every admin a new setup code.
- Leaked key: rotate it and, if a copy of the database may have leaked too, reset 2FA for every admin.
- Rotation (from inside `backend/`): move the current key to `TOTP_ENCRYPTION_OLD_KEYS`, set a new `TOTP_ENCRYPTION_KEY`, restart, run `.venv/Scripts/python.exe -m app.cli rotate-totp-key`, then remove the old key and restart again.

Every setup, reset, recovery-code use and key rotation is recorded in the activity log.

## Project Documentation

| Document | Purpose |
|---|---|
| [AGENTS.md](AGENTS.md) | Primary engineering rules for Antigravity, AI agents and developers |
| [.agents/skills/](.agents/skills/) | Antigravity skills (`session-start`, `verify-frontend`, `task-handoff`) |
| [CLAUDE.md](CLAUDE.md) | Retained Claude Code instructions |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System architecture |
| [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md) | 11-phase roadmap, milestones and open questions |
| [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) | Current progress and next steps |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Architectural decision records |
| [docs/AI_WORKFLOW.md](docs/AI_WORKFLOW.md) | AI development workflow |
| [docs/technology/](docs/technology/) | Frontend, backend, database, language and testing guidelines |

## Contributing

Read [AGENTS.md](AGENTS.md) and [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) before making changes.
