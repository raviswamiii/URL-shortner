# SHRTO9

SHRTO9 is a URL shortener: it turns long URLs into short links that redirect to the original address. It supports link management, click analytics, branded domains, QR codes and a public API.

The application name is defined once in [`frontend/src/config/site.ts`](frontend/src/config/site.ts). Code that needs the name imports it from there.

> **Status:** Phases 1–9 are built across [`frontend/`](frontend/) and [`backend/`](backend/): the public website, the core URL shortener, user accounts, link management, click tracking, the analytics dashboard, branded domains, QR codes and the public API.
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
> Performance and security work comes next (Phase 10). See [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md).

## Technology

| Part | Technology |
|---|---|
| Frontend | Next.js 16 (App Router) with React 19, TypeScript and Tailwind CSS 4, plus `uqr` (QR codes), in [`frontend/`](frontend/) |
| Admin panel | A second Next.js 16 app with the same stack and design, in [`admin/`](admin/) |
| Backend | FastAPI (Python 3.11) with SQLAlchemy 2.0 (`asyncpg`), Alembic and `dnspython` (branded domain checks), in [`backend/`](backend/) |
| Database | PostgreSQL 16 (via Docker Compose for local development) |
| Cache | Redis, only if needed later |

## Getting Started (frontend)

Prerequisites: [Node.js](https://nodejs.org/) and npm. The project was set up with Node.js 24 and npm 11.

```bash
cd frontend
npm install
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
backend/.venv/Scripts/python.exe -m pip install -r backend/requirements-dev.txt
cd backend
.venv/Scripts/python.exe -m alembic upgrade head
.venv/Scripts/python.exe -m uvicorn main:app --reload
```

Verify with `http://127.0.0.1:8000/health` (or interactive API docs at `http://127.0.0.1:8000/docs`). Run backend checks inside `backend/`: `.venv/Scripts/python.exe -m ruff check .` and `.venv/Scripts/python.exe -m pytest`.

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

Locally every visit comes from `127.0.0.1`, so the location stays empty in development. Behind a reverse proxy the backend must be told to trust forwarded client addresses before locations work (planned for deployment).

### Branded domains locally

A domain is verified with a TXT record on `_shrto9-verify.<domain>`, which only works for a real public domain. Tests fake the DNS lookup. To try the flow locally, add a domain on `/dashboard/domains` and mark that test domain verified in the database. Then open a link with a `Host` header, for example `curl -H "Host: go.example.com" http://127.0.0.1:8000/<code>`. Only `localhost`, `127.0.0.1` and the hosts of `SHORT_BASE_URL` and `FRONTEND_URL` serve default links; any other host answers `404`. `BRANDED_DOMAIN_TARGET` (the CNAME target users are told to use) and HTTPS for branded domains are set up at deployment (Phase 11).

### Deleting old clicks

Clicks are kept for `CLICK_RETENTION_DAYS` days (default 730, the 2 years the analytics page and the privacy page promise). Older clicks are deleted by a command, run once a day by the server's scheduler (cron, a systemd timer, or the host's scheduled jobs), from inside `backend/`:

```bash
.venv/Scripts/python.exe -m app.cli purge-old-clicks --dry-run   # only counts
.venv/Scripts/python.exe -m app.cli purge-old-clicks
```

On a Linux server the crontab line is, for example, `15 3 * * * cd /srv/shrto9/backend && .venv/bin/python -m app.cli purge-old-clicks`. It deletes in batches of 10,000, each in its own transaction, and records one "Deleted old clicks" entry in the admin activity log when it deleted anything. The app itself never deletes clicks, so several workers can't race each other.

PostgreSQL is published on `127.0.0.1` only. Rate limits (`ANON_RATE_LIMIT_PER_MINUTE`, `AUTH_RATE_LIMIT_PER_MINUTE`, `CONTACT_RATE_LIMIT_PER_HOUR`, `DOMAIN_VERIFY_RATE_LIMIT_PER_MINUTE`, `DOMAIN_CHECK_RATE_LIMIT_PER_MINUTE`, `API_KEY_RATE_LIMIT_PER_MINUTE`, `API_KEY_FAILURE_RATE_LIMIT_PER_MINUTE`) and the other backend settings are listed in `backend/.env.example`. Rate limits are kept in memory: each backend worker counts on its own and a restart resets them (a shared store comes in Phase 10). For production, set `COOKIE_SECURE=true` (HTTPS only) and `ENABLE_API_DOCS=false`.

## Admin panel

The admin panel is its own Next.js app in [`admin/`](admin/), on port 3001. It uses the same backend and the same session cookie as the customer site. Only accounts with the `admin` or `super_admin` role can use it.

1. Run the backend (above) and apply migration `0005_admin_roles` (`alembic upgrade head`).
2. Make sure `CORS_ORIGINS` in `backend/.env` includes `http://localhost:3001` (see `backend/.env.example`), then restart the backend.
3. Register an account on the customer site, then make it a super admin from inside `backend/`:

   ```bash
   .venv/Scripts/python.exe -m app.cli grant-super-admin you@example.com
   ```

   `revoke-super-admin <email>` removes the role again (it refuses to remove the last super admin). Super admin access can only be changed this way, never from the panel or the API. Both commands are recorded in the panel's activity log. In Git Bash use forward slashes (`.venv/Scripts/python.exe`).
4. Start the panel:

   ```bash
   cd admin
   npm install
   npm run dev
   ```

   Open http://localhost:3001 and log in. `npm run build`, `npm start`, `npm run lint` and `npm test` work as in `frontend/`. Copy `admin/.env.example` to `admin/.env.local` to change the URLs.

An account's page in the panel lists its branded domains and API keys (never a key or a verification token); admins can remove a domain (its links are deleted too) or revoke a key, under the same rules as blocking the account. The Users, Links, Messages and Activity lists keep their filters and page in the address bar, so a reload or a shared address shows the same list.

Super admins create admin accounts in the panel. Each new admin gets a temporary password, shown once, and must replace it at first sign-in. Locally both apps share the cookie (cookies ignore the port), so logging out of one logs out of the other. In production, serve the panel on the same site as the API (for example `admin.` and `api.` subdomains of one domain), add its origin to `CORS_ORIGINS`, and set `COOKIE_SECURE=true`. See [`admin/README.md`](admin/README.md) and ADR-014.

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
