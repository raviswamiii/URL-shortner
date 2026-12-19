# Architectural Decision Records

This document records important technical and architectural decisions and the reasoning behind them.

## Decision Record Template

### ADR-[Number]: [Decision Title]

**Date:** [Date]

**Status:** Proposed / Accepted / Rejected / Superseded

**Context:**

What problem or requirement led to this decision?

**Options Considered:**

1. Option A.
2. Option B.
3. Option C.

**Decision:**

What approach was selected?

**Reasoning:**

Why was this approach selected?

**Trade-offs:**

What advantages and disadvantages does this introduce?

**Consequences:**

How does this decision affect the architecture, development and maintenance?

---

## Recorded Decisions

### ADR-001: Adopt a technology-independent engineering constitution

**Date:** 2026-12-14

**Status:** Accepted

**Context:**

The project will be developed with help from AI coding agents. Their work must follow consistent standards and continue across sessions without relying on chat history.

**Options Considered:**

1. No written standards.
2. Standards written for one specific technology stack.
3. Technology-independent rules, with agent-specific files and maintained project documents.

**Decision:**

Option 3. AGENTS.md holds the universal rules. Agent-specific files (CLAUDE.md) import or reference it. Project state and design live in docs/.

**Reasoning:**

The stack is not chosen yet. Technology-independent rules stay valid whatever stack is selected. Written status and architecture documents let any agent or developer continue the work.

**Trade-offs:**

Documents must be kept in sync with the code, which costs effort on every significant change.

**Consequences:**

Every significant change must update PROJECT_STATUS.md and any affected documents. Technology guidelines must be adapted once a stack is chosen.

---

### ADR-002: Use Next.js with TypeScript for the frontend

**Date:** 2026-12-14

**Status:** Accepted

**Context:**

The project owner asked for a basic Next.js + TypeScript frontend setup, with no feature development yet.

**Options Considered:**

1. Next.js + TypeScript (chosen by the project owner).

Setup choices made during scaffolding (create-next-app 16.5.1):

- Location `frontend/`, keeping frontend and future backend code separate (AGENTS.md §3).
- App Router, the current Next.js default.
- `src/` directory, so application code is separated from configuration files.
- ESLint enabled; TypeScript `strict` mode on.
- No Tailwind CSS: kept the setup basic with no styling dependency. Plain CSS and CSS Modules work without extra packages. A styling approach can be decided later.
- npm as package manager.

**Decision:**

Next.js 16.5.1, React 19.3.1, TypeScript 5, in `frontend/`, with the choices above.

**Reasoning:**

The project owner selected the framework and language. The setup choices follow AGENTS.md: separation of concerns, strongest practical type safety, and no unnecessary dependencies.

**Trade-offs:**

Next.js can also host API routes. Whether the backend lives inside Next.js or as a separate service is still undecided.

**Consequences:**

Frontend code follows Next.js App Router conventions. Styling, testing tools and the backend still need decisions.

---

### ADR-003: Use Tailwind CSS for frontend styling

**Date:** 2026-12-14

**Status:** Accepted. Supersedes the "No Tailwind CSS" setup choice in ADR-002.

**Context:**

ADR-002 left Tailwind out to keep the first setup minimal. The project owner then asked to add Tailwind CSS.

**Options Considered:**

1. `@tailwindcss/turbopack` loader in `next.config.ts` `turbopack.rules` (the setup the installed Next.js 16.5.1 docs and create-next-app use for Turbopack).
2. `@tailwindcss/postcss` with `postcss.config.mjs` (the documented setup for webpack or Rspack builds only).

**Decision:**

Option 1. Tailwind CSS 4.3.5 with `@tailwindcss/turbopack`, imported in `src/app/globals.css` with `@import "tailwindcss"`. Theme variables (`--background`, `--foreground`, Geist fonts) are exposed to Tailwind through `@theme inline`. Custom base styles are inside `@layer base`.

**Reasoning:**

The project builds with Turbopack, and Option 1 is the documented setup for it. Base styles must be layered: unlayered CSS overrides every Tailwind utility class, which would silently break utilities such as `p-4`.

**Trade-offs:**

If the build ever switches to webpack or Rspack, the Tailwind integration must switch to `@tailwindcss/postcss`. CSS Modules still work alongside Tailwind, so two styling approaches are available. Which one to prefer for new components is not yet decided.

**Consequences:**

Tailwind utility classes are available in all components. Plain CSS added to `globals.css` must go in a cascade layer (normally `@layer base` or `@layer components`).

---

### ADR-004: Application name SHRTO9, defined in one global config file

**Date:** 2026-12-14

**Status:** Accepted

**Context:**

The project owner named the application SHRTO9 and asked for the name to be global and dynamic: defined in one file and used from there wherever it is needed.

**Options Considered:**

1. A TypeScript config module (`frontend/src/config/site.ts`).
2. An environment variable (e.g. `NEXT_PUBLIC_SITE_NAME`).

**Decision:**

Option 1. `siteConfig` in `frontend/src/config/site.ts` holds `name` ("SHRTO9") and `description`. The root layout builds its metadata from it, including the title template `%s | SHRTO9`.

**Reasoning:**

The name is the same in every environment, so an environment variable adds setup without benefit. A typed module gives autocomplete and compile-time checks, and is imported with `@/config/site`.

**Trade-offs:**

Changing the name requires a code change and redeploy. Acceptable, because the brand name rarely changes.

**Consequences:**

No component may hard-code the name. Other site-wide values (e.g. URLs, contact details) can be added to the same file when needed. Documentation uses the name SHRTO9 directly because markdown cannot import code.

---

### ADR-005: Visual design system and light/dark theming

**Date:** 2026-12-15

**Status:** Accepted. Answers the pending "Tailwind only or Tailwind plus CSS Modules" question.

**Context:**

The project owner gave the visual direction "Mature Pastel Neo-Brutalism", which applies to both a light and a dark theme, with light as the default. The direction calls for:
- muted lavender and warm off-white surfaces;
- deep charcoal text and outlines;
- muted lime only for primary actions and highlights, and dusty pink used rarely;
- consistent black outlines;
- hard offset shadows with no blur, on key interactive elements only;
- chunky rounded buttons;
- subtle grain;
- no childish illustration.

**Options Considered:**

1. CSS variable tokens in `globals.css` (`:root` for light, `.dark` for dark), exposed to Tailwind through `@theme inline`, with a class-based dark variant.
2. Tailwind's default `prefers-color-scheme` dark variant with no manual switch.
3. A theming library (e.g. `next-themes`).

**Decision:**

Option 1:
- **Tokens:** colors are `background`, `surface`, `lavender`, `lavender-soft`, `line`, `foreground`, `muted`, `accent`, `accent-contrast`, `pink`, `footer`, `footer-foreground` and `footer-muted`; shadows are `shadow-hard-sm`, `shadow-hard` and `shadow-hard-lg`. Each token has a light and a dark value.
- **Switching:** a `.dark` class on `<html>`, defined with `@custom-variant dark`.
- **Default and persistence:** light is the default. The user's choice is stored in `localStorage["theme"]`. A small inline script in `<head>` applies it before first paint.
- **Fonts:** Outfit for display, DM Sans for body, DM Mono for URLs and data, all through `next/font/google`.
- **Styling approach:** components use Tailwind utilities only. Repeated class sets live in `src/components/ui/styles.ts` (`buttonClass`, `containerClass`, `eyebrowClass`).

**Reasoning:**

- The owner wants light as the default, with a manual theme switch, so the system preference alone (Option 2) is not enough. The switch was first a Settings menu. On 2026-12-15 the owner replaced it with a single sun/moon toggle button in the navbar.
- The switch is about 30 lines of code, so a dependency (Option 3) is not justified.
- Keeping every color in tokens guarantees the two themes stay consistent.

**Trade-offs:**

- The inline script needs `suppressHydrationWarning` on `<html>`.
- The theme is not read from `prefers-color-scheme` on the first visit. Light is always the starting theme until the user switches.

**Consequences:**

- Components must use token colors, never raw hex values.
- Hard shadows are kept for key interactive elements: buttons, the URL input and featured cards. (Changed by ADR-007: all cards now have them.)
- New UI must be checked in both themes.
- CSS Modules are not used. The starter `page.module.css` was removed.

---

### ADR-006: Backend stack and roadmap from the owner's project document

**Date:** 2026-12-15

**Status:** Accepted

**Context:**

The project owner provided a project document. It describes the product (short links, accounts, link management, click tracking, analytics, branded domains, QR codes and a public API) and an 11-phase roadmap. It names the technology for each layer.

**Options Considered:**

1. Follow the stack the owner's document names.
2. Keep the backend inside Next.js (route handlers) with a JavaScript ORM.

**Decision:**

Option 1:
- **Frontend:** Next.js + TypeScript (unchanged, ADR-002).
- **Backend:** FastAPI (Python), as a separate service.
- **Database:** PostgreSQL.
- **Cache:** Redis, added only when it is needed (for example, if redirect lookups need caching or rate limiting needs shared counters).
- **Interface:** both a web UI and a public REST API.
- **Accounts:** yes, from Phase 3.

**Reasoning:**

- It is the owner's stated choice.
- A separate API service fits the requirement for a public REST API used by both the website and third parties.

**Trade-offs:**

- Two languages (TypeScript and Python) and two deployable services.
- The website and the API need a shared contract; the Phase 1 API documentation page was a preview of it and was rewritten from the real API in Phase 9 (ADR-020).

**Consequences:**

- Phase 1 builds only the public website. Forms validate in the browser and say that nothing is sent yet.
- The site's public URL comes from `NEXT_PUBLIC_SITE_URL` (see `frontend/.env.example`), used for canonical URLs, the sitemap and sharing tags.

---

### ADR-007: Design refresh across the public website

**Date:** 2026-12-15

**Status:** Accepted. Keeps ADR-005's tokens, fonts and theme switch; changes how they are applied.

**Context:**

The owner said the theme was good but the design looked old. The new look was built on the home page first and changed twice on the owner's feedback:
- blurred colour glows were rejected and replaced with a faint line grid;
- soft, flat cards with thin outlines were rejected in favour of bold outlines and hard shadows.

The owner approved the result and asked for it on every page.

**Options Considered:**

1. Restyle the shared components and class helpers, so every page changes together.
2. Restyle each page separately.

**Decision:**

Option 1:
- **Class helpers** in `src/components/ui/styles.ts`:
  - `cardClass` and `cardHoverClass` for cards, and `panelClass` for section panels;
  - `tintClasses` for pastel fills, `pageTitleClass`, `sectionTitleClass` and `sectionLeadClass` for type;
  - `sectionSpacingClass` for spacing, and `textLinkClass` for inline links;
  - an updated `buttonClass`, `eyebrowClass` (a pill) and `highlightClass` (a highlighter mark).
- **Cards:** every card has a bold outline and a hard offset shadow, and lifts on hover. Thin soft lines (`line-soft`) are used only for dividers.
- **Page headers:** a faint line grid (`.grid-pattern` in `globals.css`) replaces the lavender band and dot grid.
- **Tinted bands:** full-width tinted sections become rounded, outlined lavender panels.
- **Motion:** sections fade in on scroll (`.reveal`, CSS scroll-driven animation), and the hero cards float gently. Both are skipped when reduced motion is preferred.

**Reasoning:**

- Most pages are built from shared components, so restyling those keeps every page consistent and the code in one place.
- Hard shadows and bold outlines are the brand's most recognisable trait. Using them on all cards gave a clearer look than soft outlines.

**Trade-offs:**

- More elements carry hard shadows than ADR-005 intended, so the look is bolder.
- `highlightClass` draws its mark at `z-index: -10`, so the heading needs an `isolate` ancestor. `PageHeader` and the home hero have one.

**Consequences:**

- New cards use `cardClass` plus `shadow-hard` or `shadow-hard-lg`; new section groups use `panelClass`.
- Hover lifts use the `translate` property, not `transform`, so they work together with the `.reveal` animation.
- The home page now uses the shared `CallToAction`, `FaqList` and `StepList` instead of its own copies.

---

### ADR-008: Migrate AI agent workflow configuration from Claude Code to Google Antigravity

**Date:** 2026-12-16

**Status:** Accepted. Extends ADR-001; keeps `CLAUDE.md` and `.claude/` in place for optional Claude Code usage.

**Context:**

Development workflow is migrating from Claude Code to Google Antigravity. `CLAUDE.md` contained a small set of project-wide rules (explicitly reading `docs/ARCHITECTURE.md` at session start, asking before destructive changes or major architectural decisions, not assuming prior conversation context matches disk state, and a structured completion checklist) alongside Claude-specific directives (`@AGENTS.md`, plan mode). All `.claude/` directories (`agent-metrics.jsonl` and `command-history.log`) contained only Claude Code execution logs and no reusable knowledge.

**Options Considered:**

1. Keep `CLAUDE.md` as the only instruction file and rely on ad-hoc prompts in Antigravity.
2. Duplicate `AGENTS.md` into `.agents/rules/` and create legacy `.agents/workflows/*.md` files.
3. Use `AGENTS.md` as the single primary always-on instruction file (consolidating reusable rules from `CLAUDE.md` without duplication) and define on-demand workflows as Antigravity skills under `.agents/skills/`.

**Decision:**

Option 3:
- Consolidate the missing project-wide rules from `CLAUDE.md` into root `AGENTS.md`.
- Add three workspace skills under `.agents/skills/`: `session-start`, `verify-frontend`, and `task-handoff`.
- Preserve `CLAUDE.md` and the `.claude/` directories untouched so Claude Code remains usable if needed.

**Reasoning:**

- Antigravity natively discovers root `AGENTS.md` (and `frontend/AGENTS.md`) hierarchically as always-on rules, so duplicating rules into `.agents/rules/` would waste context budget and risk drift.
- In Antigravity, `.agents/skills/<name>/SKILL.md` replaces deprecated `.agents/workflows/*.md`, supports `/<name>` slash-command invocation, and loads on demand via progressive disclosure.
- Auditing `.claude/` confirmed no reusable rules, commands, or credentials exist there, so telemetry logs are not migrated.

**Trade-offs:**

- `AGENTS.md` and `CLAUDE.md` coexist while both tools remain supported; future universal rule changes should be made in `AGENTS.md` first.

**Consequences:**

- Antigravity sessions use `AGENTS.md` plus `.agents/skills/` (`session-start`, `verify-frontend`, `task-handoff`).
- `frontend/AGENTS.md` (generated by Next.js) continues to apply inside `frontend/`.

---

### ADR-009: Backend tooling, local Docker PostgreSQL, and collision-safe short codes

**Date:** 2026-12-16

**Status:** Accepted. Implements the backend stack approved in ADR-006 for Phase 2.

**Context:**

Phase 2 requires a FastAPI backend storing short links in PostgreSQL, validating URLs, and generating unique short codes. Two pending decisions needed resolution before implementation: backend database/migration/testing tooling and the short-code generation strategy.

**Options Considered:**

1. Synchronous SQLAlchemy + psycopg2 with sequential integer IDs encoded as Base62.
2. Async SQLAlchemy 2.0 + `asyncpg` + Alembic with random Base62 codes and database unique-constraint retries; PostgreSQL 16 running in Docker for local development; `pytest` + `ruff` for backend verification.

**Decision:**

Option 2:
- **Database & local setup:** PostgreSQL 16 (`postgres:16-alpine`) via root `docker-compose.yml` with a persistent volume and `pg_isready` healthcheck; FastAPI runs locally on Windows in `backend/.venv` (Python 3.11).
- **ORM, driver & migrations:** SQLAlchemy 2.0 (async engine/session), `asyncpg`, and Alembic (`0001_create_links`).
- **Short-code generation:** 7-character Base62 codes (`0-9a-zA-Z`) generated with Python's `secrets.choice` (excluding reserved route names), backed by a unique index on `links.short_code` and `IntegrityError` retry (up to 5 attempts).
- **Redirect status:** HTTP `302` (`RedirectResponse`) to avoid permanent browser caching before editable destinations and expiry arrive in Phase 4.
- **Backend quality tools:** `pytest`, `pytest-asyncio`, `httpx`, and `ruff`.

**Reasoning:**

- Random 7-character Base62 provides $62^7$ combinations without exposing sequential link volume or predictable codes, and DB unique-constraint retries stay collision-safe under concurrent writes without extra coordination services.
- Async SQLAlchemy 2.0 + `asyncpg` fits FastAPI natively, and Alembic keeps PostgreSQL schema changes explicit.

**Trade-offs:**

- Requires a retry loop on rare collisions instead of deterministic ID encoding.
- Frontend testing tools and production deployment remain undecided.

**Consequences:**

- Backend code lives in `backend/` with `links` (`id`, `short_code`, `original_url`, `created_at`).
- Future phases extend `links` and add tables via Alembic migrations.

---

### ADR-010: Browser authentication with HttpOnly cookies, CSRF protection, and anonymous rate limiting

**Date:** 2026-12-16

**Status:** Accepted. Implements Phase 3 authentication and link ownership. In-memory rate limiting superseded by ADR-023 (limits in PostgreSQL); sessions also carry a `jti` revoked at logout (ADR-023).

**Context:**

Phase 3 adds user accounts, login/logout, a protected dashboard, and link ownership while keeping the public homepage shortener (`ShortenForm`) usable without signing in. Browser auth must avoid storing tokens in `localStorage` and protect cookie-based state-changing requests against CSRF.

**Options Considered:**

1. JWT stored in `localStorage` with `Authorization: Bearer` headers.
2. Signed JWT (`HS256` via `PyJWT`) stored in an `HttpOnly` `SameSite=Lax` cookie (`shrto9_access`), paired with `Origin` + double-submit `shrto9_csrf` validation on cookie-authenticated mutations, Argon2 password hashing (`pwdlib[argon2]`), and an in-memory sliding-window rate limiter for anonymous link creation.

**Decision:**

Option 2:
- **Passwords:** Hashed with Argon2 via `pwdlib[argon2]`.
- **Sessions:** `PyJWT` (`HS256`, secret from `JWT_SECRET_KEY`) stored in `HttpOnly`, `SameSite=Lax` cookie `shrto9_access` (`Secure` controlled by `COOKIE_SECURE`). `Authorization: Bearer` extraction was kept as a secondary path in `_extract_token` for future Phase 9 API work (superseded by ADR-020: `Bearer` now means an API key only).
- **CSRF protection:** Non-HttpOnly `shrto9_csrf` cookie + `X-CSRF-Token` header verification + `Origin` check against `CORS_ORIGINS` on cookie-authenticated state-changing requests (`/api/v1/auth/logout` and authenticated `POST /api/v1/links`).
- **Link ownership:** `links.user_id` is nullable (`NULL` for anonymous homepage links, `current_user.id` when signed in). Private endpoints (`GET /api/v1/links`, `GET /api/v1/links/{id}`) enforce owner-only access (`401`/`403`).
- **Anonymous rate limiting:** In-memory per-IP sliding window (`ANON_RATE_LIMIT_PER_MINUTE`, default `10`) on anonymous `POST /api/v1/links`, returning `429` with `Retry-After`.
- **Local host alignment:** Local dev uses `http://localhost:3000` and `http://localhost:8000` so `SameSite=Lax` cookies operate same-site.

**Reasoning:**

- HttpOnly cookies keep session credentials inaccessible to JavaScript/XSS.
- Double-submit CSRF + `Origin` checks protect cookie-authenticated mutations without extra server session storage or Redis (deferred to Phase 10 per ADR-006).
- Keeping `links.user_id` nullable preserves the public homepage demo while rate-limiting unauthenticated abuse.

**Trade-offs:**

- In-memory rate limiting is single-process; multi-worker production deployments will migrate rate limiting to Redis in Phase 10.
- Local development must access frontend and API via matching `localhost` hostnames for `SameSite=Lax` cookies.

**Consequences:**

- `users` table and `links.user_id` added via Alembic (`0002_users_and_owner`).
- Frontend `AuthProvider`, `/login`, `/register`, `/dashboard`, and `ShortenForm` use credentialed requests with in-memory CSRF tokens.

---

### ADR-011: Security hardening after the Phase 1–3 audit

**Date:** 2026-12-16

**Status:** Accepted In-memory rate limits superseded by ADR-023 (limits in PostgreSQL).

**Context:** An audit of Phases 1–3 against the owner's project document found:

- When the session expired on the dashboard, the browser dropped the cookie and `POST /api/v1/links` silently created an anonymous link, which then vanished from the user's list.
- Login and sign-up had no rate limit, and login took ~60 ms for known emails but ~5 ms for unknown ones.
- Another user's link returned `403`, revealing that the ID exists.
- Unknown short links showed raw JSON to visitors.
- The API and website sent no security headers, and the API docs were always public.
- The self-link check could be bypassed with `:443` or `www.`.
- PostgreSQL listened on all network interfaces.

**Decision:**

- `POST /api/v1/links` accepts `?require_auth=true`. Without a valid session it returns `401` instead of creating an unowned link. The dashboard form sends it and, on `401`, expires the session and redirects to `/login`. The home page form is unchanged (anonymous shortening stays available).
- Login and sign-up each have an in-memory, per-IP sliding-window limit (`AUTH_RATE_LIMIT_PER_MINUTE`, default 10), reusing `SlidingWindowRateLimiter`.
- Login always runs one Argon2 verification, against `DUMMY_PASSWORD_HASH` when the email is unknown.
- `GET /api/v1/links/{id}` returns `404` for links the user does not own.
- `GET /{short_code}` returns a small self-contained HTML page (404) when the browser asks for HTML, and the JSON `404` otherwise. It links to `FRONTEND_URL`.
- The API adds `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and a strict CSP (`default-src 'none'`; skipped on `/docs` and `/redoc`). It adds HSTS when `COOKIE_SECURE=true`. `ENABLE_API_DOCS=false` removes `/docs`, `/redoc` and `/openapi.json`.
- Next.js sends a CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy` on every route, plus HSTS in production builds. `X-Powered-By` is disabled.
- The self-link check compares hostnames, ignoring the port and a leading `www.`.
- `docker-compose.yml` binds PostgreSQL to `127.0.0.1` only.

**Alternatives considered:**

- *Treat any invalid session cookie on link creation as `401`.* Rejected: when a session expires the browser simply drops the cookie, so the request looks anonymous and the bug would remain.
- *CSP nonces for Next.js scripts.* Rejected for now: nonces require rendering every page per request, losing static prerendering. Scripts use `'unsafe-inline'`, while the policy still restricts sources, framing, forms and API origins.

**Trade-offs:**

- Rate limits remain per process and keyed by the direct client IP. Production behind a proxy or with several workers needs Redis and trusted-proxy IP handling (Phase 10).
- Logging out clears cookies but does not revoke the JWT server-side; a copied token stays valid until it expires (60 minutes). Revocation is left for Phase 10.
- Sign-up still returns `409` for an existing email, so registered emails can be discovered that way. This is kept for a clear sign-up message; the rate limit slows bulk checks.

**Consequences:**

- New backend settings: `AUTH_RATE_LIMIT_PER_MINUTE`, `FRONTEND_URL`, `ENABLE_API_DOCS` (documented in `backend/.env.example`).
- Production must set `COOKIE_SECURE=true` and `ENABLE_API_DOCS=false`.

---

### ADR-012: Link management — aliases, tags, expiration and soft delete

**Date:** 2026-12-16

**Status:** Accepted

**Context:** Phase 4 of the owner's project document requires users to:

- view, search, filter, sort and organize their links;
- choose custom aliases, rename them, and check whether an alias is available;
- add tags and edit a link's destination;
- delete links;
- set a default expiration (Never, 90 days or Custom) and per-link expiration dates;
- have expired and deleted links handled appropriately.

**Decision:**

- **Soft delete.** `DELETE /api/v1/links/{id}` sets `links.deleted_at`. A deleted link disappears from every list. Its short URL answers `410` with a "This short link was deleted" page (HTML for browsers, JSON otherwise). Its alias stays taken forever, so nobody can take over an address that was printed or shared.
- **Expiration.**
  - `users.default_expiry_days` holds the account default: `NULL` = never, otherwise 1–3650 days (check constraint). It applies to a new link only when the create request leaves `expires_at` out. An explicit `null` means "never expires".
  - `links.expires_at` holds the per-link date, which must be in the future when set.
  - An expired link answers `410` ("This short link has expired") until its owner extends or clears the date.
- **Aliases.**
  - 3–50 characters from `[A-Za-z0-9_-]`, starting and ending with a letter or digit. Case-sensitive, like generated codes.
  - Reserved words (`api`, `docs`, `health`, `dashboard`, `login`, ...) are refused.
  - Uniqueness relies on the existing unique index: a lost race becomes `409`.
  - Renaming frees the old alias (the editor warns about this). `short_code` widened to `VARCHAR(64)`.
  - `GET /api/v1/links/availability` returns the backend's reason, so the frontend does not duplicate the rules.
- **Tags.** A `links.tags` `VARCHAR(32)[]` column (default `'{}'`) with a GIN index. Each link has at most 10 tags of 1–32 characters; tags are trimmed, lowercased and de-duplicated. `GET /api/v1/tags` lists the user's distinct tags.
- **Account features need a session.** Aliases, tags and expiration are refused with `401` for anonymous requests. The home page form stays anonymous-friendly.
- **Listing is server-side.**
  - `GET /api/v1/links` takes `q` (case-insensitive `ILIKE` on alias and destination, with wildcards escaped), `tag`, `status` (`all`/`active`/`expired`), `sort` (`newest`/`oldest`/`alias`/`expiring`), `page` and `page_size` (default 20, max 100).
  - It returns `{items, total, page, page_size}`. This replaced the earlier plain array.
- **Updates.** `PATCH /api/v1/links/{id}` changes only the fields sent: `url`, `alias`, `tags` and `expires_at`. `PATCH /api/v1/account/preferences` sets the default. Both, and `DELETE`, need CSRF for cookie sessions (`get_current_user_for_write`).
- **Redirect caching.** Redirects send `Cache-Control: no-store`, so edits, renames, expiry and deletion take effect at once.
- **Dashboard UI.**
  - The editor and the delete confirmation are native `<dialog>` modals on `/dashboard`, not new routes.
  - Filters, sort and page live in component state.
- **Integration tests.** Behaviour that depends on PostgreSQL (`ILIKE`, arrays, counts) is tested against a separate `shrto9_test` database (`TEST_DATABASE_URL`). Each test runs inside a transaction that is rolled back. Without the variable, those tests are skipped.

**Alternatives considered:**

- *Hard delete.* Rejected: the alias would become free for anyone, and Phase 5 click history would lose its link.
- *A `tags` table with a join table.* Rejected for now: an array column covers add, remove and filter with less code. It can be normalized later if tags gain their own properties.
- *Editor on its own route (`/dashboard/links/[id]`).* Rejected: a dialog keeps list context and avoids dynamic-route work under Cache Components.
- *Filters in the URL query string.* Deferred: `useSearchParams` needs a Suspense boundary under Cache Components; state-only filters are simpler for now. (Done 2026-12-18 without `useSearchParams`: the Links page reads `window.location` when the dashboard opens there and mirrors changes with `history.replaceState`, which Next.js supports; `lib/linkListParams.ts`.)

**Trade-offs:**

- Deleted rows stay in the table; there is no purge yet.
- Renaming deliberately frees the old alias, so an old printed link can later point somewhere else if someone claims it. The editor says so before saving.
- Expiry is checked on every redirect against the clock; no background job is needed.

**Consequences:**

- Migration `0003_link_management` adds the columns and indexes. It is additive; existing links get no tags, no expiry and are not deleted.
- New backend setting: `TEST_DATABASE_URL`, for tests only.

---

### ADR-013: Contact form stores messages in PostgreSQL

**Date:** 2026-12-16

**Status:** Accepted The in-memory contact limit is now a PostgreSQL limit (ADR-023).

**Context:** Phase 1 requires a way for visitors to contact the team. The Contact page validated its fields but sent nothing, because there was no backend endpoint. No email provider has been chosen.

**Decision:**

- `POST /api/v1/contact` stores each message in a new `contact_messages` table: name, email, topic, message and time.
- No account is needed. Messages are limited per IP with the existing in-memory `SlidingWindowRateLimiter`: `CONTACT_RATE_LIMIT_PER_HOUR`, default 5 per hour.
- The backend accepts only the six topics in the form's menu, and messages of 10–5000 characters. The database repeats the length rule as a check constraint.
- No IP address, account or other tracking data is stored with a message.
- Sending email notifications is left for later, once an email provider is chosen.

**Alternatives considered:**

- Sending email directly: needs a provider, credentials and deliverability work, and loses the message if sending fails.
- A third-party form service: sends visitor data to another company and adds a dependency.

**Consequences:**

- Migration `0004_contact_messages` adds the table. It is additive.
- Until there is an admin view or email notifications, the team reads messages directly in the database.
- The topic list exists twice, in `ContactForm.tsx` and `schemas.py`; each has a comment pointing to the other.
- The rate limit has the same proxy limitation as the other limits (Phase 10).

---

### ADR-014: Admin panel as a separate Next.js app, with roles on the users table

**Date:** 2026-12-17

**Status:** Accepted

**Context:** Before Phase 5 the owner wants to moderate what exists: accounts, short links and contact messages, which until now could only be read in the database (ADR-013). Design: `docs/superpowers/specs/2026-12-17-admin-panel-design.md`.

**Decision:**

- **Roles:** one `users.role` column, `user` (default), `admin` or `super_admin`, with a check constraint. The role is read from the database on every request (it is not in the JWT), so promotions, demotions and blocks apply on the next request.
- **Super admin:** granted and removed only on the server with `python -m app.cli grant-super-admin|revoke-super-admin <email>`. No API endpoint can block, delete, promote or demote a super admin. The CLI refuses to remove the last super admin.
- **Permissions:** admins block, unblock and delete user accounts, disable, enable and delete links, handle, reopen and delete contact messages, and read the activity log. Super admins can also manage admin accounts, create admins and promote or demote between `user` and `admin`. Nobody can act on their own account.
- **Blocking and deletion:** `users.blocked_at` and `users.deleted_at`. Deletion is soft. A deleted account fails login like an unknown email and its sessions get `401`; a blocked account gets `403` at login (only after a correct password) and on every request.
- **Links:** `links.disabled_at`. Redirect precedence is deleted, disabled, owner unavailable (owner blocked or deleted; links without an owner skip this), expired, active; each stopped state has its own `410` page. Owners see a disabled link as "Disabled by moderator" and can delete it but not edit it.
- **New admins:** the backend generates a temporary password (`secrets.token_urlsafe(15)`), returns it once and stores only its Argon2 hash. `must_change_password` blocks every admin endpoint except `/admin/me` and `/admin/password` until it is replaced.
- **Activity log:** `admin_activity_logs` is append-only (a `BEFORE UPDATE OR DELETE` trigger raises an error). `admin_id` references `users` with `ON DELETE RESTRICT`, not `SET NULL`, which the trigger would reject; accounts are never hard-deleted, so the restriction never blocks normal work. Rows keep a snapshot of the admin's email and role, and no secrets.
- **CSRF:** cookie-authenticated writes now also require an `Origin` listed in `CORS_ORIGINS`. CORS lists exact origins only.
- **Admin app:** a separate Next.js app in `admin/` (port 3001), built and deployed on its own, using the same backend and session cookie. The UI pieces it shares with `frontend/` are copied, each with a comment naming its source, rather than shared through a package. The app is `noindex` and its `robots.txt` disallows everything.

**Alternatives considered:**

- Admin pages inside `frontend/` (`/admin`): one deployment, but admin code ships in the customer app's bundle and every admin change redeploys the public site.
- A shared npm workspace package for the common UI: removes copying but adds monorepo tooling for about a dozen small files.
- An `is_admin` boolean or a roles table: a boolean can't express three levels; a table is more than three fixed roles need.

**Consequences:**

- Migration `0005_admin_roles` is additive (all new columns are nullable or have defaults); its downgrade removes them.
- The copied files (`globals.css`, `ui/*`, `forms/*`, `theme/*`, `lib/api.ts`, `lib/email.ts`) must be kept in step by hand.
- Both apps share the session cookie. On localhost cookies ignore the port, so logging out in one app logs out of the other. In production, serve the admin app on the same site as the API (for example `admin.` and `api.` subdomains of one domain) so the `SameSite=Lax` cookie is sent, and add its origin to `CORS_ORIGINS`.
- The first super admin must be granted with the CLI after the migration.
- Removing a test admin's log rows requires disabling the trigger on purpose; nothing in the application can.

---

### ADR-015: Security audit fixes: sessions tied to the password, CLI in the activity log, row locks

**Date:** 2026-12-17

**Status:** Accepted

**Context:** A security audit of the whole application, after the admin panel (ADR-014), found four confirmed problems:

- A password change didn't end earlier sessions (stateless JWTs). Someone who opened a session with an admin's leaked temporary password gained full admin access once the real admin replaced it.
- `TRUNCATE` bypassed the activity log's row-level trigger.
- Super admin grants and revokes made with the CLI weren't logged.
- Changes weren't serialized: two `revoke-super-admin` runs at once could remove both remaining super admins, and two admins could block the same account twice.

**Decision:**

- **Sessions tied to the password:** each session token carries `cred`, a digest of the stored password hash. Every request compares it with the current hash, so a password change ends every session issued before it. The admin who made the change gets a fresh cookie. No new table or column is needed.
- **TRUNCATE rejected:** migration `0006_audit_log_hardening` adds a statement-level `BEFORE TRUNCATE` trigger to `admin_activity_logs`.
- **CLI changes logged:** the CLI writes `super_admin.grant` and `super_admin.revoke` entries with `admin_id` NULL, `admin_role` `cli` and actor "Owner server command". A check constraint allows a NULL `admin_id` only for those entries.
- **Row locks:** every change locks the rows it decides on (`SELECT ... FOR UPDATE`) and re-reads them. This covers admin moderation, role changes, message handling, the owner editing or deleting a link, and CLI grants. A revoke locks all super admin rows in id order.

**Alternatives considered:**

- A server-side session table or a `password_changed_at` column: either needs a migration and an extra lookup per request. The hash digest needs neither.
- A database advisory lock for the CLI: hides the rule outside the rows it protects.

**Consequences:**

- Sessions issued before this change (tokens without `cred`) are rejected once: everyone signs in again after deploying.
- Logging out still only clears the cookie: a copied session token stays valid until it expires (60 minutes) unless the password changes.
- Downgrading 0006 fails while CLI entries exist, because they can't be removed from an append-only log.
- `tests/test_concurrency.py` commits `race-` rows to the test database and removes them afterwards by switching the append-only trigger off inside its cleanup transaction.

### ADR-016: Click tracking: anonymous rows, recorded after the redirect

**Date:** 2026-12-17

**Status:** Accepted Superseded in part by ADR-023: clicks are saved in batches by a per-worker `ClickWriter` instead of one background task per click.

**Context:** Phase 5 records clicks (time, referrer, approximate location, language, device type, operating system, browser) for the Phase 6 analytics. Redirects must stay fast and must never fail because of tracking, and the privacy and cookie pages already promise: no cookie when a short link is opened, IP addresses never shown to link owners, no visitor ever identified.

**Decision:**

- **One anonymous row per successful redirect** in `clicks` (migration `0007_clicks`): referrer host, country and city, first language tag, device type, operating system family and browser family. The IP address, full referrer URL and full user agent are never stored. Only `active` links record a click; `404` and every `410` record nothing.
- **Recorded after the response:** the redirect builds the row in memory (`app/tracking/recorder.py`, `build_click`) and inserts it in a FastAPI background task with its own session (`record_click`), after the `302` is sent. A failure is logged by exception type only and dropped; the redirect never changes. The session factory is a dependency (`get_click_session_factory`), so tests write into their own transaction, and an autouse test fixture makes the real factory unusable in tests.
- **Location from a local file, optional:** `GEOIP_DATABASE_PATH` points to a MaxMind-format city database, either DB-IP Lite City (CC BY 4.0, attributed on the privacy page) or MaxMind GeoLite2 City. No third-party API is called. Without the file, or for private and loopback addresses, the location is unknown.
- **Parsing with `ua-parser`** (Apache 2.0) for operating system and browser families. Bots and link-preview fetchers (ua-parser's `Spider` device plus a short list: facebookexternalhit, WhatsApp, Slackbot, Twitterbot, TelegramBot, Discordbot, LinkedInBot, SkypeUriPreview) are redirected but not counted.
- **Total clicks only.** Unique visitors would need a cookie or a stored IP, which the site promises not to use.
- **Counts by query:** `click_count` on the owner's and the admin's link answers comes from one grouped `COUNT(*)` over the returned page of links (index `ix_clicks_link_id_clicked_at`). No counter column until measurements need one (Phase 10).

**Consequences:**

- A click that fails to save is lost (logged).
- Behind a reverse proxy every click has the proxy's address, so the location is unknown until forwarded headers are trusted (Phase 10/11). Locally every visit comes from `127.0.0.1`, so the location is always unknown in development.
- iPads that send a desktop Safari user agent (iPadOS 13 and later, by default) count as desktop.
- Click rows of soft-deleted links are kept. Deleting click data older than 2 years (the privacy page's promise) is a Phase 10/11 job.

---

### ADR-017: Analytics dashboard: grouped queries over clicks, time zones in PostgreSQL

**Date:** 2026-12-17

**Status:** Accepted Extended by ADR-023: the all-links overview reads per-account rollups; a single link's view still groups its clicks.

**Context:** Phase 6 shows the Phase 5 clicks as charts and ranked lists, for one link and for all of a user's links, with date range filters, up to 2 years of history, and popular days and times. Days must follow the visitor's own calendar (a click at 23:30 in Kolkata belongs to that day, also across daylight-saving changes). Windows development machines have no `tzdata`, so Python can't convert time zones reliably.

**Decision:**

- **No new tables or columns.** Every figure is a grouped query over `clicks` (index `ix_clicks_link_id_clicked_at`) at request time (`app/analytics/queries.py`). No pre-aggregated tables until measurements need them (Phase 10).
- **Two endpoints, owner-only:** `GET /api/v1/analytics` (all the user's links that are not deleted, plus the top 10 links) and `GET /api/v1/links/{id}/analytics` (another user's, missing and deleted links answer `404`, like the other link endpoints). Parameters: `start`, `end` (local dates, inclusive), `tz` (IANA name) and `interval` (`day`, `week`, `month`). The default is the last 30 days in UTC by day.
- **Time zones in PostgreSQL:** `tz` is checked against `pg_timezone_names` (unknown: `422` "Unknown time zone."). Range bounds are local midnights converted with `timezone(tz, ...)`, and clicks are grouped by `timezone(tz, clicked_at)`, so day and hour buckets follow daylight-saving changes.
- **2-year limit for every account:** `start` may be at most 730 days before today in `tz`, and `end` can't be in the future. Per-plan limits wait for subscription plans.
- **Answer shape:** total; a zero-filled timeline (weeks start on Monday, months on day 1); top 10 referrers, countries, cities (with country), languages, devices, operating systems and browsers, each with an `other` count for the rest; a 7×24 weekday-by-hour grid (Monday first).
- **Charts without a library:** HTML and CSS bars, ranked lists and a heatmap in one hue (`components/analytics/`). Each chart has hover and keyboard read-outs and a table view.
- **Frontend unit tests with Node's built-in runner** (`node --test`, TypeScript type stripping) for the pure date, scale and label helpers. No test dependency was added.
- **Homepage copy:** "unique visitors" was removed, because only total clicks are recorded (ADR-016).

**Consequences:**

- Large accounts make every view run several grouped queries; fine for now, measured again in Phase 10.
- The overall view leaves out clicks of deleted links; a deleted link's own view answers `404`.
- A browser time zone that PostgreSQL doesn't know falls back to UTC in the dashboard.
- Locations stay "Unknown" until a location database is configured (ADR-016).

---

### ADR-018: Branded domains: TXT ownership, codes unique per domain, Host-based routing

**Date:** 2026-12-17

**Status:** Accepted. Approved by the owner with five adjustments: unknown hosts answer `404`; removal keeps clicks and never restores links; strict Host checks and rate limits; PostgreSQL 16 compatibility and data preservation; hosting-agnostic, with certificates in Phase 11.

**Context:** Phase 7 lets users publish short links on their own domains. The owner asked for:
- domains, DNS ownership checks, domain-based routing, a Domains page and a certificate-check endpoint;
- no hosting-provider API (Vercel, Cloudflare, Caddy, Nginx);
- certificates and real HTTPS left to Phase 11;
- existing default-domain links unchanged.

**Decision:**

- **Two DNS records.**
  - A TXT record on `_shrto9-verify.<domain>` with `shrto9-verify=<token>` proves ownership. Each domain row has its own random token, and re-adding a domain gives a new one.
  - A CNAME record on the domain, pointing at `BRANDED_DOMAIN_TARGET` (default: the `SHORT_BASE_URL` host), sends visits to the app. It is shown, not checked: where it points depends on the Phase 11 host.
  - The marketing copy now says two records.
- **dnspython** (`dnspython>=2.6`) for the TXT lookup, with the system resolver, a 5-second limit and no search domains. "No such name" and "no answer" mean "record not found"; any other DNS failure is "couldn't reach the DNS servers". The lookup is a FastAPI dependency, so tests swap in a fake and never use the network.
- **Ownership is always read from the database.** Every domain endpoint filters by the signed-in user. Another account's domain answers `404`. Creating a link on a domain needs one of your own live, verified domains, re-read under a share lock in the same transaction.
- **Duplicates and squatting.**
  - A hostname can be live once per account, and verified once overall (partial unique indexes).
  - Pending domains block nobody: verification fails with `409` if someone else verified the domain first.
  - Flat limit of 5 domains per account, pending included. Adding one locks the user row, so two requests at once can't both pass the limit.
- **Codes unique per domain.** `UNIQUE NULLS NOT DISTINCT (short_code, domain_id)` replaces the global unique on `short_code`.
  - `NULLS NOT DISTINCT` (PostgreSQL 15+, checked on 16.14) keeps default-domain codes (`domain_id` NULL) unique, as before.
  - The migration only adds a nullable column and swaps constraints, so every existing link keeps its row and its behaviour.
  - The downgrade fails if a code is in use on two domains (data would have to be removed first).
- **Host-based routing.** The redirect normalizes `Host` (lowercase, port and trailing dot dropped; anything malformed is rejected).
  - Default hosts serve default-domain links: `localhost`, `127.0.0.1`, `::1`, and the hosts of `SHORT_BASE_URL` and `FRONTEND_URL`.
  - A live verified domain serves only its own links.
  - Every other host answers `404`, so an unknown or unverified host never exposes default links.
  - `X-Forwarded-Host` is not trusted until the Phase 11 proxy is known.
- **Removal is a soft delete in one transaction.** The domain and its links get `deleted_at`, and clicks stay for history. Removed domains stop routing at once. Re-adding creates a new row with a new token; the old links stay deleted, and their codes are free again. Deleting an account (admin panel) also releases its domains.
- **Certificate check without a provider.** `GET /internal/domain-check?domain=` answers `200` (empty body) only for a live verified domain and `404` for anything else.
  - It is the "ask" endpoint that on-demand TLS in a reverse proxy can call in Phase 11.
  - Per-IP limit (`DOMAIN_CHECK_RATE_LIMIT_PER_MINUTE`, 120), hidden from OpenAPI.
- **Abuse limits.** Ownership checks are limited per account (`DOMAIN_VERIFY_RATE_LIMIT_PER_MINUTE`, 10), and a verified domain is never looked up again. At most 20 TXT values are read.

**Alternatives considered:**
- One CNAME record only (verify by where it points): it ties verification to the hosting provider, which is undecided.
- Default links on unknown hosts: rejected by the owner, because it would expose every default link on any domain pointed at the app.
- A global code namespace: simpler, but users couldn't reuse an alias on their own domain.
- Hard deletion on removal: it loses click history.

**Consequences:**
- HTTPS for branded domains needs Phase 11 (a proxy with on-demand TLS, or the host's domain API).
- A verified domain stays verified if its TXT record is removed later (no periodic re-check yet).
- A link can't move to another domain after it is created.
- The API also answers on branded hosts (harmless, but a proxy rule can limit it in Phase 11).
- The admin panel shows branded short URLs but has no domain moderation yet.
- Locally, real verification needs a public domain; the tests fake DNS.

---

### ADR-019: QR codes drawn in the browser with uqr

**Date:** 2026-12-17

**Status:** Accepted. Approved by the owner with four decisions (browser generation with `uqr`; anonymous home-page links get QR codes; expired and disabled links can still download, with a note; no customization yet) and five requirements: standard, scannable codes; long and branded URLs tested; canvases, object URLs and dialogs cleaned up; the exact `short_url` from the backend encoded; a design that customization can extend.

**Context:** Phase 8 adds a downloadable QR code for each link. The code must open the short link (so it keeps working when the destination changes), work for branded domains, and be safe to print.

**Decision:**
- **No backend change.** The browser encodes the `short_url` the backend returned, character for character; the frontend never rebuilds a URL. No new endpoint, table or stored image.
- **Library:** `uqr` 0.1.3 (MIT, no dependencies; a port of the Nayuki reference encoder). It returns the module grid only; drawing is ours.
- **Standard settings:** byte mode, error correction level M (15%) with no automatic boost, the smallest version that fits (a short default link is version 3; the longest possible branded link, 326 characters, is version 13), the encoder's mask choice, black on white, and a 4-module quiet zone.
- **Formats:** SVG as vector paths (one path of horizontal runs, `crispEdges`); PNG up to 1024 px with a whole number of pixels per module, so module edges stay sharp. File names are `<host>-<code>-qr.png|svg`.
- **Split for later customization.** `lib/qr.ts` (pure, tested) turns text into a `QrMatrix` and draws it with a `QrStyle` (colours, quiet zone, error correction). `lib/qrImage.ts` holds the browser-only parts (canvas PNG, download). Colours, logos or sizes can be added to `QrStyle` later without touching the encoder or the dialog's callers.
- **UI:** one `QrCodeDialog`, opened by `QrCodeButton` from the link card, the link table, the dashboard Shorten card and the home page result. The dialog only exists while open. Expired and disabled links show what scanning will open.
- **Cleanup:** the PNG canvas is shrunk to 0 x 0 right after encoding; each object URL is revoked 10 seconds after its download starts; a PNG that finishes after the dialog closed is dropped. The shared `Dialog` close button now closes the native dialog first (like Esc), so focus returns to the button that opened it.

**Alternatives considered:**
- Server-side images from the backend: an extra endpoint and image library for something the browser does well, and more load per download.
- Other encoders (`qrcode`): larger, with dependencies and their own renderers we would not use.
- Level H, or boosting the level when space allows: denser codes with no benefit until logos are added; the level is a `QrStyle` option for that day.

**Consequences:**
- Scanning was checked with two independent decoders (zxing-cpp and OpenCV), camera-like damage and a second encoder, but not yet with physical Android or iPhone cameras.
- A QR code for an expired or disabled link opens that link's status page until the link changes.
- Customization (colours, logo, size) is not offered yet.

---

### ADR-020: Public REST API with API keys

**Date:** 2026-12-17

**Status:** Accepted. Approved by the owner with six decisions and four groups of requirements. In-memory per-key rate limits superseded by ADR-023 (limits in PostgreSQL).
- Decisions: the existing `/api/v1` endpoints with an allow-list for keys; `read` and `full` access; the account password to create a key, and keys survive password changes; the docs describe the real responses; `Bearer` means an API key only; 10 live keys per account, 60 requests per minute per key and 30 failed key attempts per minute per IP.
- Password changes: keys survive a routine change; the user can revoke every key while changing the password; revocation takes effect at once.
- API security: CORS is never the access control; every request validates its key; secrets never appear in frontend JavaScript, logs, error responses or the docs; key management accepts only a browser session with CSRF protection.
- Rate limiting: stays in memory for now, with its limits documented and an easy swap to Redis in Phase 10.
- Key handling: keys come from a cryptographically secure generator, are shown once, stop working as soon as they are revoked, and read-only keys can't change anything.

**Context:** Phase 9 opens the API to scripts and other services. Until now every signed-in endpoint used the session cookie, and `_extract_token` also accepted a session JWT as `Authorization: Bearer` (ADR-010). The Phase 1 `/api-docs` page was a preview with invented ids (`lnk_...`), a `/stats` path and an error envelope the backend never sent.

**Decision:**
- **Same endpoints, with an allow-list.** Keys work on nine routes only (ten since 2026-12-18, when `GET /api/v1/links/availability` was added as a read route so scripts can check an alias before creating a link):
  - `POST` and `GET /api/v1/links`;
  - `GET`, `PATCH` and `DELETE /api/v1/links/{id}`;
  - `GET /api/v1/links/{id}/analytics` and `GET /api/v1/analytics`;
  - `GET /api/v1/tags` and `GET /api/v1/domains`.
  - Every other signed-in endpoint answers any `Authorization` header with `401` "API keys can't be used on this endpoint." (`refuse_api_credentials`). Tests check the exact list and walk every other signed-in route.
- **`Bearer` means an API key only.** The session-JWT-as-Bearer path is removed. When an `Authorization` header is present, it decides alone. A missing, malformed, unknown or revoked key answers `401` with `WWW-Authenticate: Bearer`, and the request never falls back to the cookie or to an anonymous one.
- **Key format and storage:**
  - A key is `shrto9_` plus `secrets.token_urlsafe(32)` (256 random bits, 50 characters).
  - Only its SHA-256 hash (unique index) and a 12-character prefix are stored. Requests are matched by hash and compared with `hmac.compare_digest`.
  - SHA-256 rather than Argon2: the key is long and random, and every API request needs the lookup.
  - The secret is returned once, with `Cache-Control: no-store`, and never listed again.
- **Access levels.** `read` keys can use the `GET` routes. `POST`, `PATCH` and `DELETE` need a `full` key (`403` otherwise). Cookie requests on the same routes still need CSRF.
- **Key management** (`/api/v1/api-keys`: list, create, revoke):
  - It needs a browser session. Create and revoke also need CSRF and an allowed `Origin`.
  - Creating a key needs the account password, so a stolen session alone can't make one.
  - Creation is rate-limited per account and stops at 10 live keys (`409`, with a row lock on the user).
  - Revocation sets `revoked_at`; the next request with that key gets `401`.
- **Password changes.** Keys survive a routine change.
  - New `POST /api/v1/account/password` (users, from the Settings page). The admin `POST /api/v1/admin/password` gains the same option.
  - Both take `revoke_api_keys`. When it is true, every live key is revoked in the same transaction and the count is returned; for admins the count goes into the activity log details.
  - Keys of blocked accounts get `403`; keys of deleted accounts get `401`.
- **Rate limits** (in memory, `app/rate_limit.py`):
  - 60 requests per minute per key (`API_KEY_RATE_LIMIT_PER_MINUTE`). Answers carry `X-RateLimit-Limit` and `X-RateLimit-Remaining`; a `429` adds `Retry-After`.
  - 30 failed key attempts per minute per IP (`API_KEY_FAILURE_RATE_LIMIT_PER_MINUTE`).
  - `hit()` returns the remaining count. In Phase 10 a Redis class can replace the limiter behind the same `hit`, `check` and `reset` calls.
- **CORS is not an access control.** The key is checked on every request, whatever the `Origin`. CORS only decides what browsers may read.
- **`last_used_at`** is written at most once a minute per key.
- **Documentation.** `/api-docs` describes the real responses: numeric ids, `{"detail": ...}` errors and the real status codes. Its endpoint table comes from `frontend/src/content/apiEndpoints.json`, and a backend test fails if that file differs from the routes that take keys.
- This supersedes ADR-010's note that Bearer extraction was kept for Phase 9.

**Alternatives considered:**
- A separate public namespace (`/api/public/v1`): duplicate routes and schemas for the same data.
- Permissions per endpoint: more than the two cases users need now.
- Argon2-hashed keys: slow on every request, with no gain for 256-bit random secrets.
- Session JWTs as Bearer tokens: they expire after 60 minutes and carry the account's full power.
- Revoking keys on every password change: it would break integrations on routine changes, so it is an option instead.

**Consequences:**
- Limits are per process and reset on restart. With several workers, each worker counts on its own, so the real limit is several times higher. A shared store (Redis) comes in Phase 10.
- The API also answers on branded hosts (ADR-018).
- The Plans page still lists "API access" as a Pro feature. Plans don't exist yet, so every account can use the API.
- A lost key can't be shown again; it must be revoked and replaced.

---

### ADR-021: Click retention by a scheduled command; admin moderation of domains and API keys

**Date:** 2026-12-18

**Status:** Accepted. Approved by the owner ("approved, go with both domains/API keys and URL filters").

**Context:** The privacy page and the analytics range promise clicks for up to 2 years, but nothing deleted older clicks. The admin panel could not see or act on an account's branded domains or API keys (ADR-018, ADR-020), and its list filters were lost on reload.

**Decision:**
- **Click retention.**
  - `python -m app.cli purge-old-clicks [--dry-run]` deletes clicks older than `CLICK_RETENTION_DAYS` (default 730, at least 1). A click exactly at the cutoff is kept.
  - It is run once a day by the server's scheduler, not inside the app, so several workers never run it at once and a slow purge never holds up requests.
  - It deletes in batches of 10,000 by id, each batch committed on its own, so locks stay short and a stopped run loses nothing already deleted.
  - A run that deleted something writes one `clicks.purge` entry (`admin_role` `cli`, target id 0, details: count, cutoff, days), committed with the last batch. A dry run only counts.
  - Migration `0011` adds an index on `clicks.clicked_at` so the purge doesn't scan the table.
- **Admin moderation of domains and keys.**
  - `GET /api/v1/admin/users/{id}/domains` and `/api-keys` list the account's live domains (with live link counts) and live keys, never a key, its hash or a verification token. Any admin can read them.
  - `DELETE /api/v1/admin/users/{id}/domains/{domain_id}` soft-deletes the domain and its links; the owner can add the domain again. `DELETE .../api-keys/{key_id}` revokes the key at once.
  - Both follow the blocking rules (`_ensure_can_moderate`: not yourself, never a super admin, admins only by a super admin) and need CSRF. Each is logged (`domain.remove` with the owner and number of links removed, `api_key.revoke` with the owner and access).
- **Admin list filters in the URL.** Users, Links, Messages and Activity read their filters and page from the address bar and keep it in step with `history.replaceState`, as the dashboard's Links page does (ADR-012 note). The rules come from each page's option lists, so only known values are accepted.

**Alternatives considered:**
- A background task in the app (startup loop or APScheduler): it runs once per worker and stops with the app.
- A PostgreSQL `pg_cron` job: needs an extension the Docker image and most hosts don't have by default.
- One `DELETE` for all old clicks: one long transaction and lock on a large table.
- Restoring removed domains from the panel: links would come back without the owner asking; the owner can re-add the domain instead.

**Consequences:**
- Retention only happens once the scheduler is set up at deployment (README, Phase 11).
- Deleted clicks are gone for good; old totals on the dashboard drop as clicks age out.
- An admin who removes a domain also deletes its links; the confirmation dialog says how many.

---

### ADR-022: Domain-specific redirects

**Date:** 2026-12-18

**Status:** Accepted. Approved by the owner ("fix the must fix and worth doing now"), closing the Phase 7 roadmap item "Configure domain-specific redirects".

**Context:** The roadmap's Phase 7 asks for domain-specific redirects. A visit to a branded domain's root or to a code that doesn't exist answered a bare `404`, so a mistyped or old link on a brand's domain left visitors at a dead end.

**Decision:**
- Each domain has two optional addresses, both off by default:
  - `root_redirect_url`: where `https://<domain>/` goes;
  - `not_found_redirect_url`: where a code that doesn't exist on that domain goes.
- They are set with `PATCH /api/v1/domains/{id}` from the Domains page. It needs a browser session with CSRF; API keys can't change them. Fields left out stay as they are; null or blank clears one.
- Each address passes the same checks as a link destination (`validate_destination_url`: `http`/`https`, no credentials, a real domain name, at most 2048 characters, not the short host). An address on the same domain is refused (`422`), so visitors can't be sent round in a loop.
- The redirect is a `302` with `Cache-Control: no-store`, so a change takes effect at once. No click is recorded: these are not links.
- Only a live verified domain redirects. Pending domains can be set up ahead; removed domains never redirect.
- Deleted, disabled, owner-unavailable and expired links still answer `410` with their page. Only codes that don't exist use the not-found redirect.
- The default short host is unchanged: its root and unknown codes still answer `404`.
- Admins see both addresses on an account's domains card (read only).

**Alternatives considered:**
- A `301`: browsers cache it, so changing or clearing the address would not reach returning visitors.
- Recording clicks for these redirects: they would mix with link analytics, and no link owns them.
- Applying the not-found redirect to deleted and expired links too: visitors would lose the page that says why the link stopped.

**Consequences:**
- A domain owner can send its root and unknown codes anywhere a link could point. The Phase 10 abuse checks must cover these addresses as they cover link destinations.
- The Phase 10 design drafted before this change numbered its decision ADR-022 and its migrations from `0012`; they become ADR-023 and `0013` onwards.

---

### ADR-023: Phase 10 performance, security and infrastructure

**Date:** 2026-12-18 to 2026-12-19

**Status:** Accepted. The owner approved the design ("start building the phase 10"), with these open points taken at the recommended defaults: error monitoring through logs only (no third-party service); Redis only if measurements show a need (owner decision 1, PostgreSQL only); one Phase 10, security first; the login limit split with a known-device cookie, 2FA limits of 5 per session and 20 per account, setup codes (CLI for super admins, panel for admins), `python -m app.serve` as the start command, and `pip-tools`.

**Context:** The roadmap's Phase 10 covers queries and indexes, pagination, redirect speed, caching where it helps, rate limiting and abuse prevention, click storage and analytics queries, database connections, logging and error monitoring, backups, and protecting sensitive data. The security design adds admin 2FA, session revocation at logout and trusted proxies.

**Decisions so far:**
- **Dependencies.** Runtime and development requirements are kept as ranges in `requirements.in` and `requirements-dev.in` and compiled by `pip-tools` (7.7.0, BSD-3-Clause) into fully pinned `requirements*.txt` with hashes, installed with `--require-hashes`. The compile kept the versions already tested. New packages, reviewed before adding:
  - `cryptography` 51.0.1 (PyCA, Apache-2.0 or BSD-3-Clause; needs `cffi`, already present): Fernet encryption of 2FA secrets.
  - `mypy` 2.5.0 (MIT), `pip-audit` 2.10.1 (Apache-2.0, maintained by Trail of Bits and PyPA members), `pip-tools` 7.7.0: development only. `pip-tools` also upgraded `pip` to 26.3.1 in the virtual environment.
  - `uqr` 0.1.3 (MIT, no dependencies) in `admin/`, the exact version the frontend already uses: QR codes for 2FA setup.
  - `pip-audit` and `npm audit` found no known vulnerabilities; both are part of every phase's checks from now on.
- **Measure before caching.** `scripts/bench_redirects.py` runs against a throwaway `_bench` database. A cache would break "edits take effect on the next visit", so it is the last resort, after query, pool and write fixes.
- **Redirect sessions close before the response.** FastAPI runs a `yield` dependency's cleanup after background tasks by default, so the redirect's session (and its connection) stayed open until the click was written, which needs a second connection. Under load every connection ended up held by a sent redirect waiting for a connection: a deadlock until the 30-second pool timeout. The redirect routes use `Depends(get_db, scope="function")`.
- **Connection pool.** Pool size, overflow, timeout (10 s, was 30 s) and recycle come from settings, and every statement has a 10-second timeout (`DB_STATEMENT_TIMEOUT_MS`). Pre-ping is off: with asyncpg it costs three round trips per checkout. After a database restart, the first failed query makes SQLAlchemy discard the pool; that request answers `503`.
- **Clicks in batches.** Each worker's `ClickWriter` queues clicks in memory and writes up to 200 per transaction, at least every 0.5 seconds; `clicked_at` is set at the visit. At most 10,000 wait per worker; beyond that new clicks are dropped and the count is logged. Shutdown writes the waiting clicks. Clicks waiting when a process is killed are lost; analytics were already best effort (a failed insert is logged and dropped).
- **No cache for now.** After these fixes, the limit on the development laptop is CPU shared by the server, the benchmark clients and Docker. The 50 ms p95 target at 50 clients is checked again on the production system (Phase 11) before a cache is considered.
- **Trusted proxies.** `TRUSTED_PROXY_IPS` is the only setting. It is parsed at startup, and an invalid entry, an entry with host bits set, `*` or a `/0` range stops the app. `app/client_ip.py` is the only code that reads `X-Forwarded-For`:
  - from an untrusted peer every forwarding header is ignored;
  - otherwise it walks the header from the right, skipping trusted addresses, and takes the first untrusted one;
  - when every entry is trusted or one is malformed, the direct peer is used, never a value the client could have sent;
  - `Forwarded`, `X-Real-IP` and `X-Forwarded-Proto` are ignored.
  - Uvicorn's own handling believes `X-Forwarded-For` from `127.0.0.1` and returns the leftmost address when every entry is trusted, so it is turned off by the start command `python -m app.serve`. Starting with plain `uvicorn main:app` brings it back: acceptable only on a developer machine.
- **Rate limits in PostgreSQL.** Every limit is a fixed window (at most one day, aligned to the epoch) counted in `rate_limit_counters` with one `INSERT … ON CONFLICT DO UPDATE … RETURNING`. Each count is committed at once, so a later error in the same request can't roll it back. Counter names are the limit's name plus HMAC-SHA-256 hashes of the key parts (key derived from `JWT_SECRET_KEY`), so the table holds no IP addresses or emails. Every 500 counts a worker deletes ended windows. If the database fails the request answers `503`: a limit is never skipped.
- **UNLOGGED counters.** The table skips the write-ahead log, so a count writes less and adds no replication traffic. The price: after a database crash or an unclean shutdown PostgreSQL empties it, and it is not copied to replicas, so after a failover it starts empty. Every limit then starts a fresh window: an attacker gains at most one extra window (for example 10 more login guesses per account and IP). The longest window is one day, and nothing else depends on the counts.
- **Failed logins, without lockouts.** Login attempts per IP stay at 10 per minute (all attempts). Failed logins only, both per 15 minutes: 10 per account and IP, and 50 per account. Unknown emails are counted the same way, so the limits don't reveal which accounts exist. A browser that signed in to the account before carries `shrto9_device` (user id, time, HMAC; HttpOnly, 90 days, kept at logout) and skips the account-wide limit. Someone guessing from many addresses therefore blocks new browsers for at most 15 minutes and never the owner's own browser. No limit outlasts its window, so no lockout is indefinite. `python -m app.cli clear-login-limits <email>` clears both for one account and is logged. Leftover risk: an owner on a new browser during an attack waits for the window or asks for the command.
- **Link creation limits.** Signed-in accounts: 100 links per hour, website and API keys together. Anonymous: the per-minute limit plus 50 per IP per day.
- **Destination rules** (`app/abuse.py`), checked in the route handlers for new links, changed destinations and branded-domain redirect addresses (`422`):
  - Private, local, reserved and multicast addresses, including every IPv4 spelling a browser accepts (hex, octal, shortened forms such as `127.1`) and IPv4 inside IPv6 (mapped, 6to4, NAT64). Broken numeric hosts are refused as invalid.
  - Local names (reserved top-level domains plus `.lan`, `.home`, `.localdomain`).
  - This service's own hosts and their subdomains, and verified branded domains: a short link to a short link would hide the final destination.
  - Known shorteners (a fixed list in the code) and their subdomains.
  - Domains in `blocked_domains` and their subdomains, added and removed by admins on the panel (logged as `blocked_domain.add` and `blocked_domain.remove`).
  - DNS is not resolved: the server never fetches destinations, and a name's address can change after the check.
- **Sessions ended at logout.** Each session token carries a random `jti` (128 bits). Logout stores it in `revoked_sessions` with the token's expiry and deletes rows whose tokens have expired anyway; a revoked id is refused (`401`). The check sits in `_read_session`, which `get_current_session` (and `get_current_user` through it) and `get_optional_current_user` use; every role check and the API-key dependencies go through those, and a test walks every route to prove it (53 that need a session, 1 where it is optional, 8 public, on 2026-12-19). An ended session counts as anonymous where a session is optional (creating a link). Tokens must carry `sub`, `cred`, `jti`, `iat` and `exp`; older tokens without `jti` are refused, so everyone signs in once more after deploying. The table is a normal (logged) table: losing it in a crash would bring ended sessions back. If the database fails at logout, the cookies are still cleared and the answer is `503`, saying the session itself could not be ended.
- **Security review (step 8, 2026-12-19).** `pip-audit` and `npm audit` (frontend, admin): nothing known. `mypy` clean for `app/` and `tests/` (both now in its default file list). Fixed after a manual OWASP Top 10 review:
  - Destination hosts may hold only letters, digits, `.`, `-`, `_`, `:` and non-ASCII letters (`app/shortener.py`). Browsers percent-decode hosts, so `http://127.0.0.1%2e/` or `https://bit.ly%2e/` passed every rule while visiting the refused host.
  - Per-IP rate limits count an IPv6 visitor by its /64 network (`client_ip.rate_limit_address`): one customer usually holds a whole /64 and could otherwise switch addresses at will. Click locations still use the full address.
  - `POST /admin/password` shares the per-account password-change limit with `POST /account/password`.
  - `POST /account/password` asks an admin account for the same 2FA as the panel (`check_admin_two_factor`; no effect while 2FA is off), so the password alone can't change an admin's password.
  - Password forms in both Next apps are cleared when their page is hidden (`useResetWhenHidden`, or a state reset for controlled forms): Next keeps a left page's state, and typed passwords stayed in it.
  - Admin writes are accepted only from the panel's origins, `ADMIN_ORIGINS` (default `http://localhost:3001,http://127.0.0.1:3001`; each must also be in `CORS_ORIGINS`). The customer site shares the session cookie and sits in `CORS_ORIGINS`, so a script running there (an XSS or a bad dependency) could otherwise act for a signed-in admin. Every admin write dependency goes through `get_admin_session_for_write`; a test walks all routes to keep it that way. Admin reads are not limited this way: the customer origin can still read admin data for a signed-in admin, which only matters if the customer site is compromised.
  - Every npm dependency, dev dependencies included, is pinned to an exact version in `package.json` (they were already locked in `package-lock.json`).
  - Moved to Phase 11, where production configuration and the proxy are set up: refusing to start with a short or placeholder `JWT_SECRET_KEY` (and checking `COOKIE_SECURE=true`, `ENABLE_API_DOCS=false` in production), and keeping `GET /internal/domain-check` reachable only from the proxy (today it is public and rate-limited, so it reveals whether a domain is a verified customer domain).
- **Existing links stay as they are.** The rules apply when a destination is set or changed, never to existing links: a newly blocked domain doesn't disable links already pointing there, and saving a link without changing its destination is allowed. Admins disable existing links by hand (owner policy).
- **Admin two-factor authentication.** When switched on, every admin and super admin needs a code from an authenticator app (TOTP, RFC 6238: HMAC-SHA1, 6 digits, 30-second steps, one step of clock drift either side). A step is never accepted twice (`users.totp_last_step`), so an observed code can't be replayed. Customer accounts are unchanged.
  - **Switched off by default (owner decision, 2026-12-19).** The owner chose to keep 2FA built but off: `ADMIN_TWO_FACTOR_ENABLED=false`. Then admins sign in with their password only (`_check_admin` skips the 2FA check and `GET /admin/me` reports `verified` with `two_factor_enabled: false`), every `/api/v1/admin/two-factor/*` endpoint and the super admin reset answer `404` ("Two-factor authentication is switched off."), creating an admin returns no setup code, `issue-2fa-code` refuses to run, the API starts without `TOTP_ENCRYPTION_KEY`, and the panel hides its 2FA links and buttons. The password-change requirement for new admins still applies. Switching it off keeps each admin's 2FA data in the database, unused; switching back on needs the key and brings it back. Security consequence: admin access rests on the password alone (with the failed-login limits and session revocation), so a leaked admin password gives panel access. Tests run with 2FA on (`conftest`) and cover off mode in `tests/test_two_factor_off.py`.
  - The rest of this section describes 2FA switched on.
  - **Which endpoints.** Every admin dependency requires 2FA unless it says otherwise (`app/authorization.py`). Reachable with a password-only session: `GET /admin/me` (so the panel knows which step to show), `POST /admin/password` while a password change is required, and the three 2FA steps below. A test walks every `/api/v1/admin*` route to prove the rest refuse it (`403`, "Two-factor setup required." or "Two-factor code required.").
  - **Secure first enrollment.** Setup needs three things: the password, a one-time setup code, and a code from the new app. The setup code (128 bits, valid 72 hours, single use, stored only as a SHA-256 hash) reaches the admin over a channel the super admin chooses, so someone who only knows the password can't enroll their own phone. `POST /admin/two-factor/setup` checks the password and setup code and returns a new secret once (text and `otpauth://` address; the panel draws the QR code in the browser with `uqr`, so the secret goes nowhere else). `POST /setup/confirm` checks the setup code again and a code from the app, turns 2FA on, uses up the setup code and returns ten recovery codes once.
  - **Who issues setup codes.** Creating an admin returns a setup code with the temporary password. A super admin can reset 2FA for an admin ("New 2FA setup code" on the Super admin page; never for themselves or another super admin). For super admins, and for the first enrollment after deploying, the owner runs `python -m app.cli issue-2fa-code <email>`. Each is logged (`admin.2fa_reset`, `admin.2fa_code_issued`).
  - **Sessions.** `POST /admin/two-factor/verify` takes a code from the app or a recovery code. A passed check revokes the password-only session (`revoked_sessions`) and sets a new cookie whose `mfa` claim is the time 2FA was turned on. A reset clears that time, so every session raised before it loses admin access on its next request. A password change keeps the claim only if it is still valid.
  - **Recovery codes.** Ten codes of 80 bits (`xxxxx-xxxxx-xxxxx-xxxxx`; 40 bits until the security review, long enough to be reversed offline from a database copy), stored as SHA-256 hashes, each usable once (deleted with `DELETE … RETURNING` under a row lock on the account; use is logged with the number left). `POST /admin/two-factor/recovery-codes` replaces them all; it needs a 2FA session and the password again (the password-change limit applies).
  - **Failure limits.** Wrong passwords, setup codes and app or recovery codes count toward two windows: 5 per session and 20 per account per 15 minutes (`TWO_FACTOR_FAILURES_PER_SESSION_PER_15_MIN`, `TWO_FACTOR_FAILURES_PER_ACCOUNT_PER_15_MIN`). Both end with their window, so no lockout is indefinite. Leftover risk: someone who knows the password can keep the account window full, and the admin then waits up to 15 minutes between attempts; changing the password ends that attacker's sessions.
  - **Encryption key.** Secrets are encrypted with Fernet under `TOTP_ENCRYPTION_KEY` (from `python -m app.cli generate-totp-key`, separate from `JWT_SECRET_KEY`). The API refuses to start without it, and a secret it can't decrypt answers `503`: 2FA fails closed, never open. Rotation: put the old key in `TOTP_ENCRYPTION_OLD_KEYS`, set a new key, restart, run `python -m app.cli rotate-totp-key` (all secrets or none), then drop the old key (logged as `totp_key.rotate`).
  - **Key storage, backup and recovery.** The key lives only in the server's environment and in the owner's password manager or secret store, never next to the database backups: a backup alone then reveals no secrets, and a lost backup can be restored with the stored key. A lost key can't be recovered: run `python -m app.cli reset-2fa --all` and issue every admin a new setup code. A leaked key together with a database copy reveals the secrets: rotate the key and reset 2FA for every admin.
- **Queries checked with large data (step 9, 2026-12-19).** `scripts/seed_synthetic.py` fills an empty `_bench` database with 20,000 users, 1,000,000 links (200,000 for one account) and 5,000,000 clicks (1,000,000 on one link); `scripts/bench_queries.py` times the customer and admin pages against it. Changes, with medians before and after:
  - Two indexes in the order the lists are shown (migration `0017`): `ix_links_owner_newest` (`user_id, created_at DESC, id DESC`, live links only) and `ix_links_newest` (`created_at DESC, id DESC`). An owner's link list went from 139 to 45 ms, the admin link list from 447 to 69 ms.
  - Analytics counts every breakdown in one pass over the clicks (`GROUPING SETS`, with a window function keeping the top 10 of each list) instead of one query per breakdown, and resolves the range's start and end to fixed instants first so the planner can use them. One link over 30 days with 1,000,000 clicks: 407 to 143 ms; the 30-day overview of the 200,000-link account: 6.0 to 0.93 s; one link over two years: 10.8 to 2.3 s.
  - Pagination: every list takes `page` 1–10,000 and `page_size` 1–100. Offset pagination stays: the deepest allowed page took 143 ms (owner) and 317 ms (admin).
  - Not changed: admin text search over 1,000,000 links takes about 0.4–0.5 s (`ILIKE` scans the table). A `pg_trgm` index would speed it up when the panel needs it.
- **Account rollups for the analytics overview (step 9, owner decision 2026-12-19).** Before: the two-year overview of the account with 3,400,000 clicks hit the 10-second statement timeout (`503`); the time went into sorting every click for the timeline and the weekday-by-hour grid, and `work_mem` at 128 MB only brought it to about 8 s. The owner chose account-level rollups (migration `0018`):
  - `account_click_times`: clicks per account and UTC quarter hour (`date_bin('15 minutes', …)`). Every time zone offset in use is a whole number of quarter hours, so the timeline and the weekday-by-hour grid come out exact in any zone.
  - `account_click_values`: clicks per account, UTC day, dimension (referrer, country, city with its country, language, device, OS, browser) and value; NULL counts as a value ("Direct", "Unknown").
  - **Kept in the same transaction as the clicks** (`app/tracking/rollups.py`): the click writer adds each batch after inserting it; the retention purge takes each batch out before deleting it and then drops rows at zero. Rows are written in key order so concurrent batches don't deadlock. Anonymous links are not counted (they have no overview).
  - **Deleted links** are counted like live ones. The overview subtracts their clicks when it reads, so a deletion and a click written just after it can never leave the counts wrong, and deleting a link writes nothing extra.
  - **Reading** (`app/analytics/account_counts.py`): times from the quarter hours in the range; values from the whole UTC days inside the range plus the live links' own clicks in the partial days at each end; top links still from `clicks`. Only the account overview uses the rollups; a single link's analytics still counts its clicks directly. A test compares both paths in five time zones (including +05:45, +13:45 and a daylight-saving change), four ranges and with deleted links.
  - **Rebuild:** `python -m app.cli rebuild-click-rollups` recounts everything from `clicks` under a table lock (for data loaded straight into `clicks`, such as the synthetic seed, or if the counts are ever in doubt). It switches the statement timeout off for its own transaction (`SET LOCAL`), since the app's 10 seconds would cancel it on a large database. Click batches wait for the lock meanwhile; one that waits past its own statement timeout is dropped and logged, so the rebuild is run when traffic is low. Migration `0018` fills the tables from the existing clicks the same way.
  - **Measured** on the synthetic database (20,000 users, 1,000,000 links, 5,000,000 clicks; reseeded with 401 referrers and 2,003 cities so the value lists are realistic in size), account with 3,400,000 clicks, medians: two-year overview from timeout (`503`) to 3.5 s; 30-day overview 0.93 to 0.57 s. In the two-year view the values statement takes about 2.4 s, the top links 0.6 s and the times 0.4 s.
  - **Storage and backfill:** `account_click_times` 1,510,000 rows (121 MB) and `account_click_values` 12,900,000 rows (1.9 GB), against 969 MB for the 5,000,000 clicks themselves. A full rebuild of 5,000,000 clicks took 933 s, so migration `0018` takes about that long on a database of that size (once).
  - **Known limits (accepted for now):**
    - The two-year overview of a very large account still takes about 3.5 s: under the 10-second timeout but not under 1 s.
    - Subtracting deleted links' clicks joins `clicks` to the account's deleted links, and PostgreSQL may answer that with a (parallel) scan of the whole `clicks` table. For an account with 10,000 deleted links and 120,000 of their clicks that costs about 0.5 s per statement, and it grows with the table.
    - Top links are still counted from `clicks` (0.6–0.8 s over two years for the large account).
    - An account with few clicks per day gets up to seven value rows per click (one per dimension), so `account_click_values` can hold more rows than `clicks`. The synthetic data also pairs cities with countries at random (about 16,000 pairs), which real data would not; real storage should be smaller, but it is not yet measured.
    - Docker's default `/dev/shm` is 64 MB. A parallel `VACUUM` of the bench database failed with "could not resize shared memory segment … No space left on device", and large parallel queries use the same memory: production containers need a larger `shm_size` (Phase 11), or `max_parallel_maintenance_workers = 0` for maintenance.
  - **Future options, when measurements on real data call for them:** subtract a link's clicks from the rollups when it is deleted (needs a lock against clicks written to it meanwhile), so the read no longer touches deleted links' clicks; per-link monthly counts for top links; a realistic seed (cities tied to their countries) to size storage properly; a cache of finished overviews for the largest accounts.
- **Redirects measured again: no cache (step 9).** With the 1,000,000 links and 5,000,000 clicks above, 4 workers and 8 client processes: p50 8.4 / 31.8 / 89.9 ms and 101 / 494 / 399 requests per second at 1 / 20 / 50 clients, no errors. That matches the small-database run after the click batching (8.2 / 33 / 93 ms), so data size does not slow redirects (one indexed lookup). The decision stands: no Redis or in-memory cache; the 50-client target is checked on the production system (Phase 11).
- **Logs.** `python -m app.serve` writes one JSON object per line to stderr (`LOG_FORMAT=json`, or `text` for reading in a terminal; `LOG_LEVEL`). Each request gets an id (a new UUID, never taken from the client) returned in `X-Request-ID` and attached to every line logged during it, and one line with method, path, status and duration. Query strings, bodies and headers are not logged, and `hide_parameters=True` keeps query values out of database error messages, so emails, passwords and tokens stay out of the logs. Uvicorn's own access log is off; the request line replaces it.
- **Unexpected errors.** A request that raises an unhandled exception is logged with its traceback and answered `500` with a fixed message and the request id, never the exception's text. Errors the code expects (validation, `HTTPException`, the database-unavailable `503`) keep their own answers.
- **Backups.** `scripts/db_backup.py` wraps `pg_dump` and `pg_restore` (custom format, without owners, privileges or the UNLOGGED counters' rows). A backup is written to a temporary name and renamed when complete, readable only by its owner. A restore needs the target database's URL and its name typed again (`--confirm`) and runs in one transaction, so a failed restore leaves the target as it was. Tested on the 1,000,000-link database: a 132 MB backup in 20 s, restored into a new database in 67 s with the same row counts, indexes, triggers and constraints, and `alembic check` clean; a damaged file failed without changing the target. Backups hold personal data; `JWT_SECRET_KEY` and `TOTP_ENCRYPTION_KEY` are kept apart from them.

**Alternatives considered:**
- Redis for caching: not justified by the measurements so far (owner decision 1).
- Pinning only the direct dependencies with `==`: indirect packages could still change between installs.
- Keeping pre-ping: three extra round trips on every request to handle a rare database restart.
- `synchronous_commit = off` for clicks: measured no gain at one client (about 3.5–5.5 ms per insert either way); batching removes the per-click transaction instead.
- Uvicorn's `--forwarded-allow-ips`: a second place to configure trust, with the leftmost-address behaviour above.
- Redis for rate limits: another service to run and secure for counts PostgreSQL handles in one statement.
- Sliding windows: smoother, but each count needs a row per request or two windows per check; fixed windows can let up to twice the limit through around a window edge, acceptable for these limits.
- A per-account lockout after N failures: lets anyone lock any account out.
- A list of active sessions (one row per login, checked on every request) instead of revoked ids: a write on every login and a table that grows with every visitor, for the same protection at logout. A "log out everywhere" button would need it; changing the password already ends every session.
- Resolving DNS to check the address behind a name: the result can change after the check, and the server never fetches destinations anyway.
- Enrollment with the password alone (show the QR code after login): whoever learns the password first owns the account's 2FA.
- Passkeys (WebAuthn): stronger against phishing, but a larger change across both apps; TOTP works with any authenticator app today and can be joined by passkeys later.
- Codes by email or SMS: no mail or SMS service exists yet, and both are weaker than an app.
- A library for TOTP (`pyotp`): about 20 lines of standard-library code, checked against the RFC 6238 test vectors, instead of another dependency.
- Monthly value totals on top of the daily ones (built and measured, then removed by owner decision): the two-year overview went from 3.5 to 2.2 s, still over the 1-second target, for 8,600,000 more rows (1.4 GB) and a 450 s backfill. Not worth it.
- Rollups per link and day (the first idea): the overview of an account with 200,000 links would still read a row per link per day; per account is what the overview needs.
- Reading deleted links' clicks link by link (`LATERAL` join): PostgreSQL flattened it into the same plan; forcing the per-link plan made it slower.

**Consequences:**
- The start command changes from `uvicorn main:app` to `python -m app.serve`.
- Requirements files must be regenerated with pip-tools, never edited by hand, and compiled on the production system before deploying.
- Up to about half a second of clicks per worker can be lost if a process is killed.
- Each signed-in request does one more primary-key lookup (`revoked_sessions`).
- Each rate-limited request does one more database write. A database crash resets every limit to a fresh window.
- Links created before this change may point to destinations the rules now refuse; they keep working until an admin disables them.
- With 2FA off (the default), admin accounts are protected by their password only.
- After switching 2FA on, every admin is kept out of the panel until they set up 2FA. The owner bootstraps with `python -m app.cli issue-2fa-code <email>` for the first super admin, who then issues codes to the others.
- With 2FA on, `TOTP_ENCRYPTION_KEY` is a secret to set in every environment and to back up apart from the database.
- Each click batch does two more statements (the rollups), in the same transaction; if they fail, the batch is dropped like any failed write.
- Clicks inserted outside the click writer (imports, the synthetic seed) are not counted until `python -m app.cli rebuild-click-rollups` runs.
- Migration `0018` reads every click once to fill the rollups: about 15 minutes for 5,000,000 clicks.

---

### Pending decisions

These must be decided and recorded before the related work starts:

- Testing tools for frontend components and browser flows (pure helpers use Node's built-in runner, ADR-017).
- Deployment target and production short domain, including how branded domains get certificates (on-demand TLS in a proxy or the host's domain API) and the CNAME target (`BRANDED_DOMAIN_TARGET`) (ADR-018).

## Rules

- Record significant architectural decisions.
- Record important technology selection decisions.
- Record decisions that affect security, database structure or system design.
- Avoid recording trivial implementation details.
- Do not silently reverse accepted decisions.
- If a decision becomes outdated, create a new decision explaining why.
- Preserve historical decisions rather than deleting them.