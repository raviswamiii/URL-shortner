# SHRTO9

SHRTO9 is a URL shortener: it turns long URLs into short links that redirect to the original address.

The application name is defined once in [`frontend/src/config/site.ts`](frontend/src/config/site.ts). Code that needs the name imports it from there.

> **Status:** Early development. The Home, Features, Plans, About us and Contact us pages, with a light/dark theme, are built. No URL-shortening features work yet. Backend and database are not yet chosen.

## Technology

| Part | Technology |
|---|---|
| Frontend | Next.js 16 (App Router) with React 19, TypeScript and Tailwind CSS 4, in [`frontend/`](frontend/) |
| Backend | Not yet chosen |
| Database | Not yet chosen |

## Getting Started (frontend)

Prerequisites: [Node.js](https://nodejs.org/) and npm. The scaffold was set up with Node.js 24 and npm 11.

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000 to see the home page. Switch between light and dark themes from the Settings (gear) button in the navbar. The Privacy and Terms links in the footer are not built yet.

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
| [AGENTS.md](AGENTS.md) | Universal engineering rules for developers and AI agents |
| [CLAUDE.md](CLAUDE.md) | Claude Code-specific instructions |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System architecture |
| [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md) | Roadmap, milestones and open questions |
| [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) | Current progress and next steps |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Architectural decision records |
| [docs/AI_WORKFLOW.md](docs/AI_WORKFLOW.md) | AI development workflow |
| [docs/technology/](docs/technology/) | Frontend, backend, database, language and testing guidelines |

## Contributing

Read [AGENTS.md](AGENTS.md) and [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) before making changes.
