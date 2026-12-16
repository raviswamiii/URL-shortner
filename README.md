# SHRTO9

SHRTO9 is a URL shortener: it turns long URLs into short links that redirect to the original address. It is planned to support link management, click analytics, branded domains, QR codes and a public API.

The application name is defined once in [`frontend/src/config/site.ts`](frontend/src/config/site.ts). Code that needs the name imports it from there.

> **Status:** Phases 1–3 (public website, core URL shortener, and user authentication + dashboard) are built across [`frontend/`](frontend/) and [`backend/`](backend/). Visitors can shorten URLs anonymously (rate-limited) or register/log in to save and view their links on `/dashboard`. Link editing, analytics, branded domains, QR codes, and the public API arrive in later phases. See [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md).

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

PostgreSQL is published on `127.0.0.1` only. Rate limits (`ANON_RATE_LIMIT_PER_MINUTE`, `AUTH_RATE_LIMIT_PER_MINUTE`) and the other backend settings are listed in `backend/.env.example`. For production, set `COOKIE_SECURE=true` (HTTPS only) and `ENABLE_API_DOCS=false`.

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
