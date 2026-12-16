# SHRTO9

SHRTO9 is a URL shortener: it turns long URLs into short links that redirect to the original address. It is planned to support link management, click analytics, branded domains, QR codes and a public API.

The application name is defined once in [`frontend/src/config/site.ts`](frontend/src/config/site.ts). Code that needs the name imports it from there.

> **Status:** Phases 1–4 are built across [`frontend/`](frontend/) and [`backend/`](backend/): the public website, the core URL shortener, user accounts, and link management.
> - Visitors can shorten URLs anonymously (rate-limited).
> - Signed-in users manage their links on `/dashboard`: custom aliases (with a live availability check), tags, search, filters, sorting, editing, deleting, and expiration (Never, 90 days or a custom date, plus an account-wide default).
> - Expired and deleted short links show a clear page instead of redirecting.
> - The Contact page sends messages to the team (stored in the database; rate-limited).
>
> Click analytics, branded domains, QR codes and the public API arrive in later phases. See [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md).

## Technology

| Part | Technology |
|---|---|
| Frontend | Next.js 16 (App Router) with React 19, TypeScript and Tailwind CSS 4, in [`frontend/`](frontend/) |
| Backend | FastAPI (Python 3.11) with SQLAlchemy 2.0 (`asyncpg`) and Alembic, in [`backend/`](backend/) |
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

PostgreSQL is published on `127.0.0.1` only. Rate limits (`ANON_RATE_LIMIT_PER_MINUTE`, `AUTH_RATE_LIMIT_PER_MINUTE`, `CONTACT_RATE_LIMIT_PER_HOUR`) and the other backend settings are listed in `backend/.env.example`. For production, set `COOKIE_SECURE=true` (HTTPS only) and `ENABLE_API_DOCS=false`.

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
