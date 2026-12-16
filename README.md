# SHRTO9

SHRTO9 is a URL shortener: it turns long URLs into short links that redirect to the original address. It is planned to support link management, click analytics, branded domains, QR codes and a public API.

The application name is defined once in [`frontend/src/config/site.ts`](frontend/src/config/site.ts). Code that needs the name imports it from there.

> **Status:** Phase 1 of 11 (public website) is built. Pages: Home, Features, How it works, Plans, API docs (preview), About us, Contact us, FAQ, the four legal policies (drafts), Log in, Sign up, and a 404 page. Light and dark themes are both available. The forms validate input but do not send anything yet: link shortening, accounts and the API arrive in later phases. See [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md).

## Technology

| Part | Technology |
|---|---|
| Frontend | Next.js 16 (App Router) with React 19, TypeScript and Tailwind CSS 4, in [`frontend/`](frontend/) |
| Backend | FastAPI (Python), planned, not built yet |
| Database | PostgreSQL, planned, not built yet |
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

### Frontend scripts

Run these inside `frontend/`:

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm start` | Run the production build |
| `npm run lint` | Run ESLint |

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
