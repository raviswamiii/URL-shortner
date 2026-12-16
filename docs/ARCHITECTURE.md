# Project Architecture

> **Implementation status (2026-12-16):** Phases 1–3 are built across `frontend/` and `backend/`. Visitors can shorten links anonymously (rate-limited) or sign up/log in using HttpOnly cookie sessions + CSRF protection, create owned links, and view their saved links on `/dashboard`. Contact form remains UI-only; link editing, aliases, tags, and expiry arrive in Phase 4.

## 1. Project Overview

**Project Name:** SHRTO9 (ADR-004). In code, the name comes from `frontend/src/config/site.ts`. The repository folder is still named "URL Shortner".

**Project Type:** URL shortening service with link management, click analytics, branded domains, QR codes and a public API.

**Purpose:** Turn long URLs into short links that are easy to share, customise and measure (from the owner's project document).

**Target Users:** People and teams who share links, such as marketers, creators and small businesses, and developers who use the API.

## 2. Technology Stack

| Layer | Technology | Version | Status |
|---|---|---|---|
| Frontend | Next.js (App Router, Turbopack) + React | Next.js 16.5.1, React 19.3.1 | Implemented (ADR-002) |
| Frontend language | TypeScript (`strict: true`) | ^5 | Implemented |
| Frontend linting | ESLint (`eslint-config-next`: core-web-vitals + typescript) | ESLint ^10 | Implemented |
| Frontend styling | Tailwind CSS via `@tailwindcss/turbopack` (ADR-003); token-based light/dark theme (ADR-005) | Tailwind 4.3.5 | Implemented |
| Package manager | npm | 11.13.0 (Node.js 24.16.0) | Implemented |
| Backend | FastAPI (Python 3.11) + Uvicorn + `pwdlib[argon2]` + `PyJWT` | FastAPI 0.168.1 | Implemented (Phases 2–3, ADR-006/009/010) |
| Database | PostgreSQL (Docker `postgres:16-alpine`) + SQLAlchemy 2.0 + `asyncpg` + Alembic | PostgreSQL 16, SQLAlchemy 2.1.10 | Implemented (`users`, `links`, ADR-009/010) |
| Cache | Redis, only when needed | — | Approved, not built (ADR-006) |
| Authentication | Argon2 + JWT in HttpOnly cookies + CSRF double-submit | pwdlib 0.4.2, PyJWT 2.15.1 | Implemented (Phase 3, ADR-010) |
| Deployment | Not yet decided | — | — |
| Testing | `pytest` + `pytest-asyncio` + `httpx` (backend); frontend TBD | pytest 9.2.0 | Implemented for backend (ADR-009); frontend pending |

## 3. High-Level Architecture

**Planned (ADR-006):** the Next.js website and third-party clients call a FastAPI REST API, which stores links and clicks in PostgreSQL. Short links redirect through the backend. Redis is added only if measurements show it is needed.

**Implemented:** the Next.js website in `frontend/` and the FastAPI REST service + PostgreSQL (`users`, `links`) in `backend/`. Users can register, log in/out via HttpOnly cookies, view saved links on `/dashboard`, and shorten/redirect links.

## 4. Actual Folder Structure

```
.
├── .agents/skills/        Antigravity project skills (session-start, verify-frontend, task-handoff)
├── AGENTS.md              Primary engineering rules for Antigravity and all developers
├── CLAUDE.md              Retained Claude Code instructions (imports AGENTS.md)
├── README.md              Public project overview
├── .gitignore
├── .env.example           Docker PostgreSQL env template
├── docker-compose.yml     Local PostgreSQL 16 container with persistent volume & healthcheck
├── backend/               FastAPI + SQLAlchemy 2.0 + Alembic backend service
│   ├── .env.example       Documents DATABASE_URL, JWT_SECRET_KEY, COOKIE_SECURE, ANON_RATE_LIMIT_PER_MINUTE, AUTH_RATE_LIMIT_PER_MINUTE, SHORT_BASE_URL, FRONTEND_URL, CORS_ORIGINS, ENABLE_API_DOCS
│   ├── pyproject.toml     pytest and ruff configuration
│   ├── requirements.txt   Runtime dependencies (FastAPI, Uvicorn, SQLAlchemy, asyncpg, Alembic, pwdlib, PyJWT)
│   ├── requirements-dev.txt  Test & lint dependencies (pytest, pytest-asyncio, httpx, ruff)
│   ├── alembic.ini        Alembic configuration
│   ├── alembic/           Async migration environment and versions (`0001_create_links_table.py`, `0002_add_users_and_link_owner.py`)
│   ├── main.py            FastAPI entrypoint, CORS (`allow_credentials=True`), lifespan, router wiring
│   ├── app/
│   │   ├── config.py      Settings loaded from `backend/.env`
│   │   ├── database.py    AsyncEngine, async_sessionmaker, Base, get_db dependency
│   │   ├── models.py      User and Link ORM models (`users`, `links` tables)
│   │   ├── rate_limit.py  In-memory sliding-window rate limiter (anonymous shortening, login, sign-up)
│   │   ├── schemas.py     Auth, health, and link Pydantic schemas
│   │   ├── security.py    Argon2 hashing, JWT HttpOnly cookies, CSRF checks, auth dependencies
│   │   ├── shortener.py   URL validation, Base62 short-code generator, collision retry
│   │   └── routes.py      Auth (`/api/v1/auth/*`), link (`/api/v1/links*`), `/health`, and `/{short_code}`
│   └── tests/             Backend unit & API tests (`test_links.py`, `test_auth.py`)
├── frontend/               Next.js + TypeScript web application
│   ├── AGENTS.md           Next.js-generated agent notes (re-added by `next dev`; keep it)
│   ├── .env.example        Documents NEXT_PUBLIC_SITE_URL and NEXT_PUBLIC_API_URL
│   ├── src/app/            App Router: root layout, global styles and theme tokens, one folder per page,
│   │                       not-found.tsx, error.tsx, icon.svg, apple-icon.tsx, opengraph-image.tsx, sitemap.ts, robots.ts
│   ├── src/components/
│   │   ├── layout/         Navbar, AuthNavActions, MainNav, MobileMenu, Footer
│   │   ├── shared/         Used by several pages: PageHeader, SectionHeading, InPageNav, CallToAction, FaqList,
│   │   │                   IconCardGrid, StepList, DnsRecordTable, DocLayout, DataTable
│   │   ├── forms/          useValidatedForm hook and accessible field components (TextField, SelectField, ...)
│   │   ├── auth/           AuthProvider, AuthShell, LoginForm, RegisterForm
│   │   ├── dashboard/      DashboardClient (protected saved-links view)
│   │   ├── legal/          LegalPage: shared layout for the four policies
│   │   ├── home/           Home page sections
│   │   ├── features/       Features page: FeatureGroup and its example panels
│   │   ├── plans/          Plans page: PlanCards, PlanComparison
│   │   ├── contact/        ContactForm
│   │   ├── theme/          Theme state helpers and ThemeToggle (sun/moon navbar button)
│   │   └── ui/             Small primitives: icons, Logo, StatusPill, CheckList, Code (InlineCode, CodeBlock), styles.ts
│   ├── src/content/        Copy shared between pages: faqs.ts (grouped FAQ), plans.ts (placeholder prices)
│   ├── src/config/
│   │   ├── site.ts         Site name, description, public URL (`NEXT_PUBLIC_SITE_URL`), backend API URL (`NEXT_PUBLIC_API_URL`)
│   │   └── navigation.ts   Navbar, footer, legal and auth links
│   ├── src/lib/            url.ts, email.ts, api.ts (credentials + CSRF), auth.ts, links.ts, metadata.ts (createPageMetadata)
│   ├── public/             Static assets served as-is (currently empty)
│   ├── next.config.ts      Next.js configuration
│   ├── eslint.config.mjs   ESLint configuration
│   ├── tsconfig.json       TypeScript configuration (`@/*` maps to `src/*`)
│   └── package.json        Frontend scripts and dependencies
└── docs/
    ├── ARCHITECTURE.md     System architecture (this file)
    ├── DEVELOPMENT_PLAN.md 11-phase roadmap and milestones
    ├── PROJECT_STATUS.md   Current progress and handoff notes
    ├── DECISIONS.md        Architectural decision records
    ├── AI_WORKFLOW.md      Step-by-step AI development workflow
    └── technology/         Engineering guidelines per area (FRONTEND, BACKEND, DATABASE, LANGUAGE, TESTING)
```

## 5. Frontend Architecture

**Routes** (all statically prerendered):

| Route | Page |
|---|---|
| `/` | Home |
| `/features` | Features: Create, Track, Manage and API groups |
| `/how-it-works` | Four-step journey, what happens on a click, what is recorded |
| `/plans` | Plan cards and comparison (placeholder prices) |
| `/api-docs` | API documentation, marked as a preview |
| `/about`, `/contact` | About us; contact form, tips and a short FAQ |
| `/faq` | All questions, grouped by topic |
| `/privacy`, `/terms`, `/cookies`, `/acceptable-use` | Legal policies, marked as drafts |
| `/login`, `/register`, `/dashboard` | Auth pages and protected user dashboard (`noindex`) |
| `/sitemap.xml`, `/robots.txt`, `/opengraph-image` | SEO files generated by Next.js |
| any other path | `not-found.tsx` (HTTP 404) |

**Page structure:**
- Every non-home page starts with `PageHeader`, which holds the page's only h1, and usually ends with `CallToAction`.
- Long documents (FAQ, API docs, legal pages) use `DocLayout`: a sticky "On this page" list beside the sections.
- Legal pages go through `LegalPage`, which adds the "Last updated" date and the draft notice.
- Tables use `DataTable`, which scrolls sideways on small screens instead of widening the page.

**Forms:**
- Contact, Log in and Sign up use `useValidatedForm` and the field components in `components/forms/`.
- On submit, the hook validates the fields, shows each error under its field with `aria-invalid` and `aria-describedby`, and moves focus to the first invalid field.
- A valid Contact form shows a `role="status"` message saying that nothing was sent, because there is no contact endpoint.
- `LoginForm` and `RegisterForm` authenticate against `/api/v1/auth/login` and `/api/v1/auth/register`, store session state via `AuthProvider` (backed by HttpOnly cookies, no `localStorage`), and redirect to `/dashboard`.
- The URL form (`ShortenForm`) validates with `isShortenableUrl` (`src/lib/url.ts`), submits with credentials + CSRF token via `createShortLink` (`src/lib/links.ts`), displays `short_url`, and provides a copy-to-clipboard button.

**Navigation** (`src/config/navigation.ts`):
- **Navbar:** Features, Plans, About us and Contact us, plus Log in and Sign up. The navbar is kept short on purpose.
- **Secondary pages:** How it works, API docs and FAQ are reached from the footer and from related sections:
  - "How it works" next to "See all features" on the home page;
  - "Read the API docs" in the API section of Features;
  - "See all questions" in the home and Contact FAQ sections.
- **Breakpoint:** the full nav shows from `lg` (1024px). Below that, the mobile menu holds the links.
- **Footer:** groups the links as Product, Company (with FAQ) and Legal.

**SEO and sharing:**
- The root layout sets `metadataBase` from `siteConfig.url`, the default and template titles, Open Graph and Twitter tags.
- Every page builds its metadata with `createPageMetadata` (`src/lib/metadata.ts`), which provides:
  - title and description;
  - canonical URL;
  - Open Graph and Twitter tags;
  - the generated sharing image.
- The helper is needed because Next.js merges metadata shallowly: a page's `openGraph` replaces the layout's whole object.
- `sitemap.ts` lists the home page and every footer link, and leaves out the auth pages. `robots.ts` allows all crawlers and points to the sitemap.
- `siteConfig.url` reads `NEXT_PUBLIC_SITE_URL` and defaults to `http://localhost:3000`. Set the variable in production so canonical and sitemap URLs are correct.

**Theming (ADR-005):**
- Design tokens are CSS variables in `globals.css` (`:root` for light, `.dark` for dark), exposed to Tailwind through `@theme inline`.
- The `dark` variant is class-based. The theme choice persists in `localStorage["theme"]` and is applied by an inline script before first paint.

**Other:**
- **Fonts:** Outfit (display), DM Sans (body) and DM Mono (URLs, data and code), loaded with `next/font/google`.
- **Icons:** inline SVG components in `src/components/ui/icons.tsx`; there is no icon dependency.
- **Footer year:** Cache Components forbids `new Date()` during prerender, so `Footer` reads the year through a `"use cache"` function with `cacheLife("max")`.
- **Error page:** `error.tsx` receives `{ error, retry }` (this Next.js version's prop names) and offers "Try again".
- **Import alias:** `@/*` points to `frontend/src/*`.

Note: this Next.js version ships its own docs in `frontend/node_modules/next/dist/docs/`. Check them before writing Next.js code.

## 6. Backend Architecture

Implemented for Phases 2–3 in `backend/` (FastAPI 0.168.1, Python 3.11):
- **Auth endpoints:** `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`.
- **Link endpoints:**
  - `POST /api/v1/links`: optional owner. Anonymous requests are rate-limited per IP; authenticated cookie requests are CSRF-checked. With `?require_auth=true`, a request without a valid session gets `401` instead of creating an unowned link.
  - `GET /api/v1/links`: the owner's links.
  - `GET /api/v1/links/{id}`: owner-only; another user's link answers `404`.
  - `GET /{short_code}`: `302` redirect. An unknown code gets an HTML "not found" page for browsers and a JSON `404` otherwise.
  - `GET /health`: `SELECT 1`.
- **Rate limits:** per-IP, in-memory sliding windows for anonymous link creation, login and sign-up (`app/rate_limit.py`).
- **CORS:** Configured from `CORS_ORIGINS` (`http://localhost:3000`, `http://127.0.0.1:3000`) with `allow_credentials=True`.
- **Security headers:** middleware in `main.py` (ADR-011). Interactive API docs can be turned off with `ENABLE_API_DOCS=false`.

## 7. Database Architecture

PostgreSQL 16 runs via Docker (`docker-compose.yml`, named volume `postgres_data`) and is accessed asynchronously via SQLAlchemy 2.0 + `asyncpg`. Schema changes are managed with Alembic (`backend/alembic/`).
- **`users` table (`0002_users_and_owner`):** `id` (`BIGINT` PK), `name` (`VARCHAR(120)`), `email` (`VARCHAR(255)`, unique indexed), `password_hash` (`VARCHAR(255)`), `created_at` (`TIMESTAMPTZ`).
- **`links` table (`0001_create_links`, `0002_users_and_owner`):** `id` (`BIGINT` PK), `short_code` (`VARCHAR(16)`, unique indexed), `original_url` (`TEXT`), `user_id` (`BIGINT` nullable FK → `users.id`, indexed), `created_at` (`TIMESTAMPTZ`).

## 8. Authentication and Security

Implemented in Phase 3 (ADR-010):
- Passwords hashed with Argon2 (`pwdlib[argon2]`).
- Expiring JWTs (`PyJWT`, `HS256`) stored in `HttpOnly`, `SameSite=Lax` cookie `shrto9_access` (no `localStorage` tokens).
- Double-submit `shrto9_csrf` cookie + `X-CSRF-Token` header + `Origin` validation on cookie-authenticated mutations.
- Protected endpoints return `401` on missing/expired sessions, `403` on CSRF failure, and `404` for links the user does not own. No secrets are committed to Git.
- Login and sign-up are rate-limited per IP; login runs Argon2 even for unknown emails so response time does not reveal registered accounts (ADR-011).
- Security headers: the API sends a strict CSP, `nosniff`, `X-Frame-Options: DENY` and `Referrer-Policy` (HSTS when `COOKIE_SECURE=true`). The Next.js site sets the same family of headers in `next.config.ts`, including `Permissions-Policy` and HSTS in production.
- PostgreSQL is published on `127.0.0.1` only (`docker-compose.yml`).

## 9. Data Flow

`AuthProvider` loads session state via `GET /api/v1/auth/me` with `credentials: "include"`. `ShortenForm` sends `POST /api/v1/links` (with CSRF when signed in, setting `user_id`, or anonymously under per-IP rate limiting). On `/dashboard` the form adds `?require_auth=true`; a `401` expires the session and redirects to `/login`. `/dashboard` fetches `GET /api/v1/links` for the signed-in user. Visiting `GET /{short_code}` redirects (`302`) to `original_url`.

## 10. External Integrations

Google Fonts (fetched at build time by `next/font`). No runtime integrations.

## 11. Architectural Constraints

- All work follows AGENTS.md.
- Technology must be recorded in DECISIONS.md before implementation.
- Work proceeds one roadmap phase at a time, as the owner directs.

## 12. Last Updated

2026-12-16: Security hardening after the Phase 1–3 audit (dashboard `require_auth`, login/sign-up rate limits, HTML 404 for unknown short links, security headers, docs toggle, localhost-only PostgreSQL; ADR-011).

2026-12-16: Implemented Phase 3 authentication & authorization (`users` table, Argon2 + JWT HttpOnly cookies, CSRF protection, anonymous rate limiting, `/login`, `/register`, `/dashboard`, navbar auth state; ADR-010).

2026-12-16: Connected `ShortenForm` to `POST /api/v1/links` with copy-to-clipboard and loading/error states (Phase 2 Step 3 complete).

2026-12-16: Implemented Phase 2 Step 2 backend core (`backend/`, Docker PostgreSQL 16, Alembic `links` table, `/health`, `POST /api/v1/links`, `GET /{short_code}` redirect, `pytest` tests; ADR-009).

2026-12-16: Migrated AI workflow configuration to Google Antigravity (`AGENTS.md` + `.agents/skills/`, ADR-008); application architecture and Phase 1 state unchanged.

2026-12-15: Phase 1 public website completed (new pages, forms, legal pages, SEO). Backend stack recorded (ADR-006).

2026-12-15: Domain and Resources pages replaced by About us and Contact us, at the project owner's request.

2026-12-15: Features, Plans, Domain and Resources pages added; shared building blocks and content files.

2026-12-15: Home page, navbar, footer and light/dark theming added (ADR-005).

2026-12-14: App named SHRTO9 (ADR-004); Tailwind CSS (ADR-003); Next.js + TypeScript scaffold (ADR-002).

2026-12-14: Initialized during the documentation audit.

IMPORTANT:
Only document architecture that actually exists or has been formally approved. Clearly distinguish planned architecture from implemented architecture.
