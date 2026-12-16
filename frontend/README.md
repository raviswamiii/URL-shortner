# SHRTO9 frontend

The SHRTO9 website: Next.js 16 (App Router), React 19, TypeScript (strict) and Tailwind CSS 4.

For the project overview, roadmap and engineering rules, see the [root README](../README.md), [AGENTS.md](../AGENTS.md) and [docs/](../docs/).

## Getting started

Requires Node.js 24 and npm 11 (the versions used to set up the project).

```bash
npm install
cp .env.example .env.local   # optional: defaults work for local development
npm run dev
```

Open http://localhost:3000.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm start` | Run the production build |
| `npm run lint` | Run ESLint |
| `npx tsc --noEmit` | Type check |

## Configuration

| Variable | Purpose | Default |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Public URL of the site, used for canonical links, `sitemap.xml`, `robots.txt` and sharing tags. Set it to the real domain in production. | `http://localhost:3000` |
| `NEXT_PUBLIC_API_URL` | Base URL of the FastAPI backend (use `http://localhost:8000` locally to match `http://localhost:3000` for session cookies). | `http://localhost:8000` |

## Where things live

| Path | Contents |
|---|---|
| `src/app/` | Routes (one folder per page), root layout, theme tokens in `globals.css`, 404 and error pages, icons, sharing image, sitemap, robots |
| `src/components/` | UI components, grouped by page (`home/`, `features/`, ...) plus `layout/`, `shared/`, `forms/` and `ui/` |
| `src/config/` | Site name and URL (`site.ts`), navigation links (`navigation.ts`) |
| `src/content/` | Copy shared between pages: FAQs, plans |
| `src/lib/` | Validation helpers, `api.ts`, `auth.ts`, `links.ts`, and `createPageMetadata` |

Conventions are in [docs/technology/FRONTEND.md](../docs/technology/FRONTEND.md). This Next.js version may differ from older ones: read the bundled docs in `node_modules/next/dist/docs/` before writing Next.js code (see [AGENTS.md](AGENTS.md) in this folder).

## Current state

Phases 1–4 (public website, home page shortener, authentication, and the `/dashboard` link manager with aliases, tags, expiration, search, editing and deleting) are wired to `backend/`. The Contact form validates in the browser only.
