# Project Architecture

> **Implementation status (2026-12-19):** Phases 1–10 are built across `frontend/` and `backend/`, plus an admin panel in `admin/` (ADR-014). Visitors can shorten links anonymously (rate-limited) or sign up/log in using HttpOnly cookie sessions + CSRF protection. On `/dashboard`, signed-in users create links with custom aliases, tags and expiration dates, and search, filter, sort, edit and delete them (ADR-012). The Contact form stores messages through `POST /api/v1/contact` (ADR-013). Every redirect records an anonymous click (ADR-016), shown on `/dashboard/analytics` as charts and ranked lists (ADR-017). Users connect branded domains on `/dashboard/domains`; each verified domain serves only its own links (ADR-018). Links have downloadable QR codes (ADR-019). Scripts call the link, analytics, tag and domain endpoints with API keys made on `/dashboard/api-keys` (ADR-020). Phase 10 (ADR-023) hardened it: pinned and audited dependencies, rate limits in PostgreSQL, trusted-proxy handling, destination rules, session revocation, optional admin 2FA (off by default), JSON logs, backups, list indexes and account rollups for the analytics overview.

## 1. Project Overview

**Project Name:** SHRTO9 (ADR-004). In code, the name comes from `frontend/src/config/site.ts`. The repository folder is still named "URL Shortner".

**Project Type:** URL shortening service with link management, click analytics, branded domains, QR codes and a public API.

**Purpose:** Turn long URLs into short links that are easy to share, customise and measure (from the owner's project document).

**Target Users:** People and teams who share links, such as marketers, creators and small businesses, and developers who use the API.

## 2. Technology Stack

| Layer | Technology | Version | Status |
|---|---|---|---|
| Frontend | Next.js (App Router, Turbopack) + React | Next.js 16.5.1, React 19.3.1 | Implemented (ADR-002) |
| Frontend language | TypeScript (`strict: true`) | 5.9.3 | Implemented |
| Frontend linting | ESLint (`eslint-config-next`: core-web-vitals + typescript) | ESLint 10.17.0 | Implemented |
| Frontend styling | Tailwind CSS via `@tailwindcss/turbopack` (ADR-003); token-based light/dark theme (ADR-005) | Tailwind 4.3.5 | Implemented |
| QR codes | `uqr` (module grid only; SVG and PNG drawn by `lib/qr.ts` and `lib/qrImage.ts`) | 0.1.3 | Implemented (Phase 8, ADR-019) |
| Package manager | npm | 11.13.0 (Node.js 24.16.0) | Implemented |
| Backend | FastAPI (Python 3.11) + Uvicorn + `pwdlib[argon2]` + `PyJWT`; `dnspython` for TXT lookups | FastAPI 0.168.1, dnspython 2.9.2 | Implemented (Phases 2–3, ADR-006/009/010; dnspython ADR-018) |
| Database | PostgreSQL (Docker `postgres:16-alpine`) + SQLAlchemy 2.1 + `asyncpg` + Alembic | PostgreSQL 16, SQLAlchemy 2.1.10, Alembic 1.20.1 | Implemented (ADR-009/010; migrations `0001`–`0018`) |
| Cache | Redis, only when needed | — | Approved, not built: not needed by the Phase 10 measurements (ADR-006, ADR-023) |
| Authentication | Argon2 + JWT in HttpOnly cookies + CSRF double-submit | pwdlib 0.4.2, PyJWT 2.15.1 | Implemented (Phase 3, ADR-010) |
| Deployment | Not yet decided | — | — |
| Testing | `pytest` + `pytest-asyncio` + `httpx` (backend); Node's built-in runner for pure helpers (frontend, admin) | pytest 9.2.0, Node.js 24 | Implemented (ADR-009, ADR-017); component and browser test tools not chosen |
| Backend tooling | `pip-tools` (hashed requirements), `ruff`, `mypy`, `pip-audit`; `cryptography` (Fernet for 2FA secrets) | pip-tools 7.7.0, ruff 0.17.7, mypy 2.5.0, pip-audit 2.10.1, cryptography 51.0.1 | Implemented (Phase 10, ADR-023) |
| Server | `python -m app.serve` (Uvicorn with its proxy-header trust off, JSON logs) | Uvicorn 0.57.0 | Implemented (Phase 10, ADR-023) |

## 3. High-Level Architecture

**Planned (ADR-006):** the Next.js website and third-party clients call a FastAPI REST API, which stores links and clicks in PostgreSQL. Short links redirect through the backend. Redis is added only if measurements show it is needed.

**Implemented:** the Next.js website in `frontend/` (port 3000), the Next.js admin panel in `admin/` (port 3001) and the FastAPI REST service + PostgreSQL in `backend/`. Both Next.js apps call the same API with the same HttpOnly session cookie; the admin panel only works for accounts with the `admin` or `super_admin` role (ADR-014).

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
│   ├── .env.example       Documents DATABASE_URL, the pool settings, JWT_SECRET_KEY, ADMIN_TWO_FACTOR_ENABLED (off by default) and TOTP_ENCRYPTION_KEY (required when it is on), COOKIE_SECURE, the rate limits, SHORT_BASE_URL, FRONTEND_URL, CORS_ORIGINS, ADMIN_ORIGINS, ENABLE_API_DOCS, LOG_LEVEL, LOG_FORMAT, TRUSTED_PROXY_IPS, optional GEOIP_DATABASE_PATH
│   ├── pyproject.toml     pytest and ruff configuration
│   ├── requirements.in    Runtime dependencies with version ranges (FastAPI, Uvicorn, SQLAlchemy, asyncpg, Alembic, pwdlib, PyJWT, ua-parser, maxminddb, dnspython, cryptography)
│   ├── requirements-dev.in  Test and tool dependencies (pytest, pytest-asyncio, httpx, ruff, mypy, pip-audit, pip-tools)
│   ├── requirements.txt, requirements-dev.txt  Generated by pip-tools from the `.in` files: every package pinned, with hashes
│   ├── scripts/bench_redirects.py  Redirect benchmark (throwaway `_bench` database only)
│   ├── scripts/seed_synthetic.py, scripts/bench_queries.py  Large synthetic data and endpoint timings for query reviews (`_bench` database only)
│   ├── scripts/db_backup.py  `backup` / `restore` with pg_dump and pg_restore (restore needs `--confirm <database>`)
│   ├── alembic.ini        Alembic configuration
│   ├── alembic/           Async migration environment and versions (`0001_create_links_table.py`, `0002_add_users_and_link_owner.py`, `0003_link_management.py`, `0004_contact_messages.py`, `0005_admin_roles.py`, `0006_audit_log_hardening.py`, `0007_clicks.py`, `0008_branded_domains.py`, `0009_api_keys.py`, `0010_drop_duplicate_users_email_unique.py`, `0011_clicks_clicked_at_index.py`, `0012_domain_redirects.py`, `0013_rate_limit_counters.py`, `0014_blocked_domains.py`, `0015_revoked_sessions.py`, `0016_admin_two_factor.py`, `0017_link_list_indexes.py`, `0018_account_click_rollups.py`)
│   ├── main.py            FastAPI entrypoint, CORS (`allow_credentials=True`), lifespan, router wiring
│   ├── app/
│   │   ├── config.py      Settings loaded from `backend/.env` (including `TRUSTED_PROXY_IPS`, checked at startup)
│   │   ├── database.py    AsyncEngine (pool size, overflow, timeout, recycle and statement timeout from settings), async_sessionmaker, Base, get_db dependency
│   │   ├── client_ip.py   The visitor's IP address: the only reader of `X-Forwarded-For`, trusted only from `TRUSTED_PROXY_IPS`
│   │   ├── serve.py       Start command `python -m app.serve`: Uvicorn with its own proxy-header handling and access log off, logging set up by `logging_config.py`
│   │   ├── logging_config.py  JSON log lines with the request id (`X-Request-ID`), or plain text with `LOG_FORMAT=text`
│   │   ├── models.py      ORM models: User (with role, blocked/deleted state), Domain, Link, Click, ContactMessage, AdminActivityLog, BlockedDomain, RateLimitCount, RevokedSession, TotpRecoveryCode
│   │   ├── authorization.py  Role and 2FA dependencies: require_admin, require_super_admin (and their write, pending-password and 2FA-pending variants)
│   │   ├── two_factor.py  Admin 2FA core: TOTP (RFC 6238), Fernet encryption of secrets, setup and recovery codes, the session `mfa` stamp
│   │   ├── cli.py         Owner commands: `python -m app.cli grant-super-admin|revoke-super-admin|clear-login-limits|issue-2fa-code <email>`, `purge-old-clicks [--dry-run]`, `generate-totp-key`, `rotate-totp-key`, `reset-2fa --all`, `rebuild-click-rollups`
│   │   ├── admin/         Admin API: routes.py (`/api/v1/admin/*`, `/api/v1/admin/super/*`), two_factor.py (`/api/v1/admin/two-factor/*`), blocked_domains.py (`/api/v1/admin/blocked-domains*`), queries.py, schemas.py, audit.py (activity log)
│   │   ├── api_keys/      Public API keys (ADR-020): keys.py (generate, hash, revoke all), auth.py (key authentication, limits,
│   │   │                  ApiReader/ApiWriter dependencies), schemas.py, routes.py (`/api/v1/api-keys*`)
│   │   ├── analytics/     Analytics (ADR-017): routes.py (`/api/v1/analytics`, `/api/v1/links/{id}/analytics`, range checks), queries.py (every count in one pass with GROUPING SETS; single links), account_counts.py (the account overview, read from the rollups), schemas.py
│   │   ├── domains/       Branded domains (ADR-018): hostnames.py (domain checks, Host header parsing), dns_check.py (TXT lookup),
│   │   │                  queries.py (verified and usable domains), schemas.py, routes.py (`/api/v1/domains*`, `/internal/domain-check`)
│   │   ├── tracking/      Click tracking (ADR-016): parsing.py (referrer, language, device), geo.py (optional location database), recorder.py (build a click; `ClickWriter` saves clicks in batches), counts.py (clicks per link), retention.py (delete clicks older than CLICK_RETENTION_DAYS), rollups.py (keep the account rollups in step with clicks)
│   │   ├── rate_limit.py  Fixed-window rate limits counted in PostgreSQL (`rate_limit_counters`, UNLOGGED), shared by every worker; `429` when full, `503` if the database fails
│   │   ├── abuse.py       Destination rules for new links and redirect addresses: private and local addresses, own hosts, other shorteners, blocked domains
│   │   ├── schemas.py     Auth, health, and link Pydantic schemas
│   │   ├── security.py    Argon2 hashing, JWT HttpOnly cookies (with `jti`), session revocation at logout, CSRF checks, auth dependencies
│   │   ├── shortener.py   URL validation, Base62 short-code generator, collision retry, alias and tag rules, link status
│   │   ├── link_queries.py  Search/filter/sort clauses for the link list, distinct-tags query
│   │   ├── pages.py       Self-contained HTML page for unknown, expired and deleted short links
│   │   └── routes.py      Auth (`/api/v1/auth/*`), link (`/api/v1/links*`, `/api/v1/tags`), account preferences, `/health`, and `/{short_code}`
│   └── tests/             Unit & API tests (`test_links.py`, `test_auth.py`) and PostgreSQL integration tests
│                          (`test_link_management.py`, `test_contact.py`, `test_admin_*.py`, `test_redirect_status.py`, `test_cli.py`, `test_click_tracking.py`, `test_analytics.py`, `test_domains.py`, `test_api_keys.py`, `test_click_retention.py`,
│                          `test_security_audit.py`, `test_concurrency.py`, `test_rate_limits.py`, `test_abuse.py`, `test_session_revocation.py`, `test_two_factor.py`, `test_two_factor_off.py`, `test_account_rollups.py`;
│                          unit tests `test_tracking_parsing.py`, `test_tracking_geo.py`, `test_domain_names.py`, `test_client_ip.py`;
│                          fixtures in `conftest.py`, database from `TEST_DATABASE_URL`)
├── admin/                 Separate Next.js admin panel (port 3001, ADR-014)
│   ├── .env.example       NEXT_PUBLIC_ADMIN_URL, NEXT_PUBLIC_API_URL
│   ├── next.config.ts     Same security headers as the frontend, plus `X-Robots-Tag: noindex, nofollow`
│   ├── src/app/           login, change-password, two-factor (code), two-factor/setup, two-factor/recovery-codes, and the
│   │                      `(panel)` group: overview, users, users/[id], links, messages, blocked-domains, activity,
│   │                      super-admin; robots.ts disallows everything
│   ├── src/components/    auth/ (AdminAuthProvider, LoginForm, ChangePasswordForm, TwoFactorSetupForm, TwoFactorCodeForm,
│   │                      RecoveryCodesForm, RecoveryCodesList, QrCode, SessionPending, useAuthStepGuard), panel/ (shell, nav, states, ConfirmDialog,
│   │                      useAdminData, usePage, useListParams), users/ (incl. AccountAccessCards: domains and API keys),
│   │                      links/, messages/, activity/, overview/, super-admin/;
│   │                      ui/, forms/ and theme/ are copies of the frontend's (header comment names the source)
│   ├── src/lib/           api.ts (copy), auth.ts, authSteps.ts (sign-in steps before the panel), admin.ts (typed admin API calls), format.ts, permissions.ts,
│   │                      listParams.ts (list filters and page in the address bar)
│   └── tests/             Node test runner unit tests for pure helpers (`npm test`)
├── frontend/               Next.js + TypeScript web application
│   ├── AGENTS.md           Next.js-generated agent notes (re-added by `next dev`; keep it)
│   ├── .env.example        Documents NEXT_PUBLIC_SITE_URL and NEXT_PUBLIC_API_URL
│   ├── src/app/            App Router: root layout, global styles and theme tokens, one folder per page,
│   │                       not-found.tsx, error.tsx, icon.svg, apple-icon.tsx, opengraph-image.tsx, sitemap.ts, robots.ts
│   ├── src/components/
│   │   ├── layout/         Navbar, AuthNavActions, MainNav, MobileMenu, Footer, SiteChrome (hides the navbar and
│   │   │                   footer on app routes such as /dashboard)
│   │   ├── shared/         Used by several pages: PageHeader, SectionHeading, InPageNav, CallToAction, FaqList,
│   │   │                   IconCardGrid, StepList, DnsRecordTable, DocLayout, DataTable
│   │   ├── forms/          useValidatedForm hook, accessible field components (TextField, SelectField, ...) and
│   │   │                   listbox.tsx (custom dropdown list used by SelectField and tag suggestions),
│   │   │                   date-field.tsx (DateField: custom calendar date picker)
│   │   ├── auth/           AuthProvider, AuthShell, LoginForm, RegisterForm
│   │   ├── dashboard/      DashboardContext (shared dashboard state, auth guard, edit/delete dialogs), DashboardNav
│   │   │                   (sidebar, phone menu), DashboardTopBar, one view per page (ShortenView, OverviewView,
│   │   │                   LinksView, SettingsView), CreateLinkForm, DashboardStats, LinkFilters, LinkList (LinkCard + LinkTable),
│   │   │                   LinkListStates, Pagination, LinkEditorDialog, DeleteLinkDialog, ExpiryDefaultsCard, ChangePasswordCard,
│   │   │                   useCopyText, and the shared fields AliasField, TagInput, ExpiryField
│   │   ├── analytics/      AnalyticsView (the /dashboard/analytics page), RangeBar, SummaryTiles, ClicksChart,
│   │   │                   BreakdownList, ActivityHeatmap, TopLinksTable, ChartCard, AnalyticsStates,
│   │   │                   useChartCursor, chartScale.ts, labels.ts
│   │   ├── domains/        DomainsView (the /dashboard/domains page), AddDomainForm, DomainCard, DomainStates,
│   │   │                   RemoveDomainDialog, useVerifiedDomains (domain menu in CreateLinkForm)
│   │   ├── qr/             QrCodeButton (opens the dialog), QrCodeDialog (preview, notes, downloads), QrCodeImage
│   │   ├── apiKeys/        ApiKeysView (the /dashboard/api-keys page), CreateApiKeyForm, NewApiKeyDialog (key shown once),
│   │   │                   ApiKeyCard, RevokeApiKeyDialog, ApiKeyStates
│   │   ├── legal/          LegalPage: shared layout for the four policies
│   │   ├── home/           Home page sections
│   │   ├── features/       Features page: FeatureGroup and its example panels
│   │   ├── plans/          Plans page: PlanCards, PlanComparison
│   │   ├── contact/        ContactForm
│   │   ├── theme/          Theme state helpers and ThemeToggle (sun/moon navbar button)
│   │   └── ui/             Small primitives: icons, Logo, StatusPill, CheckList, Code (InlineCode, CodeBlock), Dialog, styles.ts
│   ├── src/content/        Copy shared between pages: faqs.ts (grouped FAQ), plans.ts (placeholder prices),
│   │                       apiEndpoints.json (the endpoints that take API keys; checked by a backend test)
│   ├── src/config/
│   │   ├── site.ts         Site name, description, public URL (`NEXT_PUBLIC_SITE_URL`), backend API URL (`NEXT_PUBLIC_API_URL`)
│   │   └── navigation.ts   Navbar, footer, legal and auth links
│   ├── src/lib/            url.ts, email.ts, api.ts (credentials + CSRF), auth.ts, links.ts, account.ts, contact.ts, expiry.ts, metadata.ts (createPageMetadata),
│   │                       analytics.ts (API call and types), analyticsRange.ts (date presets and range checks),
│   │                       domains.ts (domain API calls and types), domainName.ts (domain input check),
│   │                       qr.ts (QR matrix, style, SVG, PNG scale, file names), qrImage.ts (canvas PNG, download),
│   │                       apiKeys.ts (API key calls and types), apiKeyName.ts (key name check),
│   │                       linkListParams.ts (the Links page's filters and page in the address bar)
│   ├── tests/              Node built-in test runner tests for pure helpers (`npm test`)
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
| `/api-docs` | API documentation: authentication, the endpoints that take keys (from `content/apiEndpoints.json`), errors, rate limits |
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
- A valid Contact form is sent with `sendContactMessage` (`lib/contact.ts`). On success the fields are cleared and a `role="status"` message confirms the reply address; on failure (for example the hourly limit) the fields are kept and the backend's message is shown.
- `LoginForm` and `RegisterForm` authenticate against `/api/v1/auth/login` and `/api/v1/auth/register`, store session state via `AuthProvider` (backed by HttpOnly cookies, no `localStorage`), and redirect to `/dashboard`.
- The home page URL form (`ShortenForm`) validates with `isShortenableUrl` (`src/lib/url.ts`), submits with credentials + CSRF token via `createShortLink` (`src/lib/links.ts`), displays `short_url`, and provides a copy-to-clipboard button.

**Dashboard (Phase 4, ADR-012):**
- Pages: `app/dashboard/layout.tsx` wraps seven routes: `/dashboard` (Shorten), `/dashboard/overview`, `/dashboard/links`, `/dashboard/analytics`, `/dashboard/domains`, `/dashboard/api-keys` and `/dashboard/settings`. New dashboard features get their own route here and an entry in `DASHBOARD_PAGES` (`DashboardNav.tsx`). Each page exports `instant = false`, because the layout shows a "checking your session" screen in its place until the sign-in is confirmed.
- Layout: `SiteChrome` in the root layout hides the site navbar and footer on `/dashboard*`. The dashboard draws a sticky sidebar from 1280px (`xl`) (page menu; the signed-in account and Log out at the bottom) and a sticky top bar (page title, link search, theme switch). Below 1280px a menu button in the top bar drops a panel with the pages and the account with Log out (`DashboardMobileMenu`, the same pattern as the site's `MobileMenu`). The sidebar breakpoint is chosen so the layout only changes one way while the window narrows: with the sidebar the content is still at least 960px wide, above the 56rem (896px) container width where `LinkList` switches from table to cards. A lower breakpoint would make the content wider just below it than just above it, flipping the table and cards back and forth.
- `DashboardProvider` (`DashboardContext.tsx`) redirects signed-out visitors, loads the tag list (`GET /api/v1/tags`) and the counts (`GET /api/v1/links/summary`), and holds what several pages share: the links filters, the top bar search (applied to `filters.q` 300 ms after typing stops; Enter opens the Links page), the id of a just-created link, and the edit and delete dialogs. `reloadKey` changes after any create, edit or delete, and every page that lists links reloads on it.
- On the Links page the filters, sort and page are mirrored in the address bar (`lib/linkListParams.ts`). The provider reads them when the dashboard opens on `/dashboard/links`; `LinksView` reads the page and updates the query with `history.replaceState` (no new history entries), so a reload or a shared link shows the same list. Invalid values fall back to the defaults.
- Shorten: the command bar in a lavender hero, then a card with the new short link and a copy button. Overview: four count cards, each opening the Links page filtered to that status, and the five newest links. Links: the full table with status, tag and sort menus and paging (`GET /api/v1/links`). Settings: `ExpiryDefaultsCard` and `ChangePasswordCard` (with "revoke all API keys").
- API keys (ADR-020): `/dashboard/api-keys` lists keys (name, access, prefix, created, last used). Creating one asks for a name, the access level and the account password; `NewApiKeyDialog` shows the key once with Copy. The key lives only in that dialog's parent state and is dropped when it closes. Revoke asks first; afterwards focus moves to the list heading, or to the create heading when no key is left. The Domains page does the same after Remove.
- Domains (ADR-018): `/dashboard/domains` adds a domain (checked as typed by `checkDomainInput`, with the backend's rules). Each domain card shows its status, the TXT and CNAME records with copy buttons, and "Check now" with the last error. Remove asks first, with the link count. The Shorten page's Customize panel shows a Domain menu once the user has a verified domain; the alias check follows the chosen domain.
- Analytics (ADR-017): `/dashboard/analytics` shows all links; `?link={id}` shows one link (opened from a link's click count or the table's chart icon). A filter row (presets 7 days to 2 years, custom From/To dates, Day/Week/Month) sits above summary tiles, the clicks chart, ranked lists (referrers, countries, cities, languages, devices, operating systems, browsers), the weekday-by-hour heatmap and, for all links, the top links table. Ranges use the browser's time zone. Charts are plain HTML and CSS with hover and keyboard read-outs and a table view. A refetch keeps the previous figures on screen, dimmed. Loading, no clicks, error with retry, link not found and session expiry each have their own state.
- `LinkList` shows the links as a `LinkTable` (a real `<table>`) when its card is at least 56rem wide and as one `LinkCard` per link below that (a container query hides the other), so it never scrolls sideways. A card has a lavender header with the short URL and Copy link, labelled icon tiles (Destination, Status, Tags, Created; two columns from 28rem) and Open / Edit / Delete. A newly created link is highlighted.
- Loading is derived: tables show skeleton rows (`LinkListStates`) until the first response, then earlier results stay on screen, dimmed, while the next request loads. An empty table links to the Shorten page or, when filtered, offers "Clear filters".
- `CreateLinkForm` is a command bar: the URL field and "Shorten" button, with alias, tags and expiration behind a "Customize" toggle and a one-line summary of the current choices. It opens the options by itself when the alias is taken or the custom date is invalid. It sends `?require_auth=true` plus the optional alias, tags and expiration. The "Account default" choice leaves `expires_at` out so the backend applies `default_expiry_days`.
- `AliasField` asks `GET /api/v1/links/availability` 400 ms after typing stops and shows the backend's reason.
- `TagInput` adds tags on Enter or comma, and suggests the user's existing tags in a custom list (`forms/listbox.tsx`).
- `ExpiryField` offers keep / never / 90 days / custom date. A custom date means the end of that day in the user's time zone (`src/lib/expiry.ts`).
- `LinkEditorDialog` and `DeleteLinkDialog` are built on `ui/Dialog` (native `<dialog>` with `showModal()`). The editor sends only the fields that changed and warns before a rename frees the old alias.
- QR codes (ADR-019): `QrCodeButton` sits on each `LinkCard` and `LinkTable` row, the Shorten card and the home `ShortenForm` result. It mounts `QrCodeDialog` only while open. The dialog encodes the link's `short_url` exactly as the backend returned it (`createQrMatrix`, level M), previews it with `QrCodeImage`, and downloads an SVG (`qrSvg`) or a PNG (`qrPngBlob`, whole pixels per module, at most 1024 px). Encoding (`QrMatrix`) and drawing (`QrStyle`) are separate so customization can be added later. Canvases are shrunk to 0 x 0 after use and object URLs revoked after 10 seconds.
- `ExpiryDefaultsCard` saves the account default with `PATCH /api/v1/account/preferences` and updates `AuthProvider`.
- Every `401` from these calls goes through one handler, which expires the session and redirects to `/login`.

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

Implemented for Phases 2–4 in `backend/` (FastAPI 0.168.1, Python 3.11):
- **Auth endpoints:** `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`.
- **Link endpoints:**
  - `POST /api/v1/links`: optional owner. Anonymous requests are rate-limited per IP; authenticated cookie requests are CSRF-checked. With `?require_auth=true`, a request without a valid session gets `401` instead of creating an unowned link. Optional `alias`, `tags` and `expires_at` need a session (`401` otherwise); a taken alias answers `409`.
  - `GET /api/v1/links`: one page of the owner's non-deleted links, with `q`, `tag`, `status` (`all`, `active`, `expiring` = active and ending within 7 days, `expired`), `sort`, `page` and `page_size`. Returns `{items, total, page, page_size}`.
  - `GET /api/v1/links/summary`: `{total, active, expired, expiring_soon}` for the owner's non-deleted links, counted in one query.
  - `GET /api/v1/links/availability?alias=`: `{alias, available, reason}` (signed in).
  - `GET /api/v1/tags`: the owner's distinct tags.
  - `GET /api/v1/links/{id}`, `PATCH /api/v1/links/{id}` and `DELETE /api/v1/links/{id}`: owner-only. Another user's link and deleted links answer `404`. `PATCH` and `DELETE` need CSRF for cookie sessions; `DELETE` is a soft delete (`204`).
  - `PATCH /api/v1/account/preferences`: `{default_expiry_days}` (null or 1–3650).
  - `GET /{short_code}`: `302` redirect with `Cache-Control: no-store`. An unknown code answers `404`; an expired or deleted link answers `410`. Each gets an HTML page for browsers and JSON otherwise (`app/pages.py`). A redirect of an active link records a click after the response (ADR-016).
  - Link answers (`GET` list and detail, `PATCH`, and the admin link answers) include `click_count`: total clicks, bots excluded; `0` when a link is created.
  - `GET /api/v1/analytics` and `GET /api/v1/links/{id}/analytics` (ADR-017): owner-only (another user's, missing or deleted link: `404`). Query `start`, `end` (local dates, inclusive), `tz` (IANA name) and `interval` (`day`, `week`, `month`); default the last 30 days in UTC by day. `422` for an unknown time zone, a future end, a start after the end or a start more than 2 years back. Answer: total, zero-filled timeline, top 10 lists with an `other` count, a 7×24 weekday-by-hour grid, and the top 10 links (overall only).
  - Branded domains (ADR-018):
    - `POST /api/v1/links` accepts `domain_id`: signed in, one of the user's verified domains, else `422`.
    - `GET /api/v1/links/availability` takes `domain_id`. Every link answer has `domain_id`, and `short_url` uses the domain.
  - `GET /api/v1/domains`: the user's live domains and the limit (5).
  - `POST /api/v1/domains`: `{hostname}` adds a pending domain (`201`). `422` for an invalid or reserved name or one of the app's own hosts; `409` if it is already in the account, verified by someone else, or over the limit.
  - `POST /api/v1/domains/{id}/verify`: looks for the TXT record (10 per minute per account). Answers the domain, with `last_check_error` when the record is missing or DNS is unreachable; `409` if another account verified it first.
  - `PATCH /api/v1/domains/{id}`: `{root_redirect_url, not_found_redirect_url}` (either may be left out; null or blank clears it). Browser session with CSRF only. Each address is checked like a link destination; one pointing back at the same domain answers `422`. Pending domains can be set; the redirects apply once verified (ADR-022).
  - `DELETE /api/v1/domains/{id}`: soft-deletes the domain and its links (`204`).
  - Another user's domain answers `404`.
  - `GET /` on a live verified domain with a root redirect: `302` to it (`Cache-Control: no-store`, no click). Every other host or domain answers `404` as before (ADR-022).
  - `GET /internal/domain-check?domain=`: `200` for a live verified domain, `404` otherwise. Empty body, per-IP limit, not in OpenAPI; for a proxy's on-demand certificates in Phase 11.
  - `GET /health`: `SELECT 1`.
- **Public API (ADR-020):**
  - `GET`/`POST /api/v1/api-keys` and `DELETE /api/v1/api-keys/{id}`: browser session only (CSRF on writes); creating needs the password, at most 10 live keys (`409`). The key is returned once.
  - `POST /api/v1/account/password`: `{current_password, new_password, revoke_api_keys}`; answers `{revoked_api_keys}` and a new session cookie. The admin `POST /api/v1/admin/password` takes `revoke_api_keys` too.
  - Keys (`Authorization: Bearer shrto9_...`) work on `POST`/`GET /api/v1/links`, `GET /api/v1/links/availability`, `GET`/`PATCH`/`DELETE /api/v1/links/{id}`, `GET /api/v1/links/{id}/analytics`, `GET /api/v1/analytics`, `GET /api/v1/tags` and `GET /api/v1/domains`. `read` keys get `403` on writes. Every other signed-in endpoint answers `401` to an `Authorization` header.
- **Contact endpoint:** `POST /api/v1/contact` stores `{name, email, topic, message}` in `contact_messages` and answers `201 {status: "received"}`. No account needed; topics must match the form's menu; message 10–5000 characters (ADR-013).
- **Rate limits** (`app/rate_limit.py`, ADR-023): fixed windows counted in the `UNLOGGED` table `rate_limit_counters`, one atomic upsert per count, committed at once and shared by every worker. Counter names hold a limit name and keyed hashes, never an IP address or email. Ended windows are deleted every 500 counts per worker. A database error answers `503`, never skips the limit.
  - Per IP: anonymous links (per minute and per day), login attempts, sign-ups, contact messages (per hour), certificate checks, failed API key attempts.
  - Per account: links (website and API keys, per hour), API key creation, password changes, domain ownership checks; per API key: requests.
  - Failed logins only: per account and IP, and per account unless the browser carries a valid `shrto9_device` cookie for that account.
- **Destination rules** (`app/abuse.py`): new links, changed destinations and branded-domain redirect addresses are refused (`422`) for private, local or reserved addresses (all browser spellings, mapped and embedded IPv6), local names, this service's hosts and their subdomains, verified branded domains, other shorteners and admin-blocked domains with their subdomains. An unchanged destination is not checked again; existing links are never re-checked.
- **Admin endpoints (ADR-014):** under `/api/v1/admin`, for `admin` and `super_admin`: `GET /me`, `POST /password`, `GET /stats`, `GET /users` (`q`, `role`, `state`, `sort`, paging), `GET /users/{id}`, `GET /users/{id}/links`, `POST /users/{id}/block|unblock`, `DELETE /users/{id}` (body `{confirm_email}`), `GET /links` (`q`, `status` incl. `owner_unavailable`, `owner_id`, `sort`), `POST /links/{id}/disable|enable`, `DELETE /links/{id}`, `GET /messages` (`q`, `state`), `POST /messages/{id}/handled|reopen`, `DELETE /messages/{id}`, `GET /activity` (`q`, `action`). Under `/api/v1/admin/super`, for `super_admin` only: `GET /admins`, `POST /users/{id}/role` (`user` or `admin`), `POST /admins` (returns a one-time temporary password). Every change writes an activity log row in the same transaction.
- **Redirect precedence:** deleted, disabled, owner unavailable (blocked or deleted owner), expired, active; `410` with a page for each stopped state.
- **Host routing (ADR-018):** the redirect normalizes `Host`.
  - Default hosts (`localhost`, `127.0.0.1`, `::1` and the hosts of `SHORT_BASE_URL` and `FRONTEND_URL`) look the code up among default-domain links.
  - A live verified domain looks it up among its own links. An unknown code on that domain goes to the domain's not-found redirect when one is set (deleted, disabled and expired links still answer `410`).
  - Any other host, or a missing or malformed `Host`, answers `404`.
- **CORS:** Configured from `CORS_ORIGINS` (locally `http://localhost:3000`, `http://127.0.0.1:3000`, `http://localhost:3001`, `http://127.0.0.1:3001`) with `allow_credentials=True`. The same list is the allowed `Origin` for cookie-authenticated writes. Admin writes also need their `Origin` in `ADMIN_ORIGINS` (the panel only; locally `http://localhost:3001`, `http://127.0.0.1:3001`; `get_admin_session_for_write` in `app/authorization.py`), so the customer site can't send them for a signed-in admin.
- **Security headers:** middleware in `main.py` (ADR-011). Interactive API docs can be turned off with `ENABLE_API_DOCS=false`.
- **Request ids, logs and unexpected errors** (`main.py` `request_context`, `app/logging_config.py`, ADR-023): every request gets a random id, returned in `X-Request-ID` and added to each log entry; one log line per request (method, path without the query string, status, duration). An unexpected exception is logged with its traceback and answered `500 {"detail", "request_id"}`; the security headers and CORS still apply. The engine hides SQL parameter values in errors and logs (`hide_parameters`).

## 7. Database Architecture

PostgreSQL 16 runs via Docker (`docker-compose.yml`, named volume `postgres_data`) and is accessed asynchronously via SQLAlchemy 2.0 + `asyncpg`. Schema changes are managed with Alembic (`backend/alembic/`).
- **`users` table (`0002_users_and_owner`, `0003_link_management`):**
  - `id` (`BIGINT` PK), `name` (`VARCHAR(120)`), `email` (`VARCHAR(255)`, unique index `ix_users_email`; `0010` dropped a duplicate unique constraint), `password_hash` (`VARCHAR(255)`), `created_at` (`TIMESTAMPTZ`);
  - `default_expiry_days` (`INTEGER` nullable, check 1–3650);
  - `role` (`VARCHAR(16)`, default `user`, check `user`/`admin`/`super_admin`), `blocked_at`, `deleted_at` (`TIMESTAMPTZ`, nullable), `must_change_password` (`BOOLEAN`, default false) (`0005_admin_roles`);
  - admin 2FA (`0016_admin_two_factor`, ADR-023): `totp_secret` (`TEXT`, Fernet-encrypted), `totp_enabled_at` (`TIMESTAMPTZ`), `totp_last_step` (`BIGINT`, replay guard), `totp_setup_code_hash` (`CHAR(64)`, SHA-256) and `totp_setup_code_expires_at` (`TIMESTAMPTZ`); checks: the setup code's hash and expiry are set together, and 2FA on means a secret is stored.
- **`totp_recovery_codes` table (`0016_admin_two_factor`):** `id`, `user_id` (FK → `users.id`, `ON DELETE CASCADE`), `code_hash` (`CHAR(64)`, SHA-256), `created_at`; unique `(user_id, code_hash)`. A used code's row is deleted.
- **`links` table (`0001_create_links`, `0002_users_and_owner`, `0003_link_management`):**
  - `id` (`BIGINT` PK), `short_code` (`VARCHAR(64)`), `original_url` (`TEXT`), `user_id` (`BIGINT` nullable FK → `users.id`, indexed), `created_at` (`TIMESTAMPTZ`);
  - `domain_id` (`BIGINT` nullable FK → `domains.id`, `ON DELETE CASCADE`, indexed; NULL = default domain). Codes are unique per domain: `uq_links_short_code_domain_id` `UNIQUE NULLS NOT DISTINCT (short_code, domain_id)` (`0008`, ADR-018);
  - `tags` (`VARCHAR(32)[]`, default `'{}'`, GIN index `ix_links_tags`);
  - `expires_at`, `deleted_at` and `updated_at` (`TIMESTAMPTZ`, nullable); `updated_at` is the owner's last edit only;
  - `disabled_at` (`TIMESTAMPTZ`, nullable): set by a moderator (`0005_admin_roles`).
  - List-order indexes (`0017`): `ix_links_owner_newest` on `(user_id, created_at DESC, id DESC)` where `deleted_at IS NULL` (the owner's Links page, newest or oldest first) and `ix_links_newest` on `(created_at DESC, id DESC)` (admin lists and recent links).
- **`contact_messages` table (`0004_contact_messages`):**
  - `id` (`BIGINT` PK), `name` (`VARCHAR(120)`), `email` (`VARCHAR(255)`), `topic` (`VARCHAR(40)`), `message` (`TEXT`, check 10–5000 characters), `created_at` (`TIMESTAMPTZ`).
  - No IP address or account is stored with a message.
  - `handled_at` (`TIMESTAMPTZ`, nullable) and `handled_by` (FK → `users.id`, `ON DELETE SET NULL`) (`0005_admin_roles`).
- **`admin_activity_logs` table (`0005_admin_roles`):**
  - `id`, `admin_id` (FK → `users.id`, `ON DELETE RESTRICT`, indexed), `admin_email` and `admin_role` (snapshots), `action` (indexed), `target_type`, `target_id`, `target_label`, `details` (`JSONB`), `created_at` (indexed).
  - Append-only: trigger `admin_activity_logs_append_only` rejects every `UPDATE` and `DELETE`, and `admin_activity_logs_no_truncate` rejects `TRUNCATE` (`0006`).
  - `admin_id` is NULL only for entries written by the owner's CLI (`admin_role` = `cli`, check `actor_present`, `0006`).
- **`domains` table (`0008_branded_domains`, ADR-018):**
  - `id` (`BIGINT` PK), `user_id` (FK → `users.id`, `ON DELETE CASCADE`, indexed), `hostname` (`VARCHAR(253)`, check lowercase), `verification_token` (`VARCHAR(64)`), `verified_at`, `last_checked_at`, `created_at`, `deleted_at` (`TIMESTAMPTZ`), `last_check_error` (`VARCHAR(255)`).
  - `root_redirect_url` and `not_found_redirect_url` (`TEXT`, nullable; `0012_domain_redirects`, ADR-022).
  - Partial unique indexes: `(user_id, hostname)` where not deleted; `hostname` where verified and not deleted.
- **`clicks` table (`0007_clicks`, ADR-016):**
  - `id` (`BIGINT` PK), `link_id` (FK → `links.id`, `ON DELETE CASCADE`), `clicked_at` (`TIMESTAMPTZ`, default `now()`), `referrer_host` (`VARCHAR(255)`), `country_code` (`CHAR(2)`), `city` (`VARCHAR(120)`), `language` (`VARCHAR(35)`), `device_type` (`VARCHAR(10)`, check `mobile`/`tablet`/`desktop`/`other`), `os` and `browser` (`VARCHAR(60)`). Every column but `device_type` and `clicked_at` may be NULL.
  - Index `ix_clicks_link_id_clicked_at` on `(link_id, clicked_at)`, and `ix_clicks_clicked_at` on `clicked_at` for the retention purge (`0011`).
  - Rows older than `CLICK_RETENTION_DAYS` (730) are deleted by `python -m app.cli purge-old-clicks`, run daily by the server's scheduler, in batches of 10,000 (one transaction each); one `clicks.purge` activity log entry per run that deleted something.
  - No IP address, full referrer URL, full user agent or visitor identifier is stored.
- **Account rollups (`0018_account_click_rollups`, ADR-023):** pre-counted clicks for the analytics overview. Both count every link of the account, deleted ones included (the overview subtracts deleted links' clicks when it reads); anonymous links are not counted. Kept in step by `app/tracking/rollups.py` in the same transaction as the click writer and the retention purge; `python -m app.cli rebuild-click-rollups` recounts them from `clicks`.
  - `account_click_times`: `user_id` (FK → `users.id`, `ON DELETE CASCADE`), `bucket_start` (`TIMESTAMPTZ`, a UTC quarter hour), `clicks` (`INTEGER`); primary key `(user_id, bucket_start)`.
  - `account_click_values`: `id`, `user_id` (FK → `users.id`, `ON DELETE CASCADE`), `day` (`DATE`, UTC), `dimension` (`VARCHAR(20)`, check: `referrer_host`, `country_code`, `city`, `language`, `device_type`, `os`, `browser`), `value` (`VARCHAR(255)`, NULL for "Direct"/"Unknown"), `country_code` (`CHAR(2)`, cities only), `clicks` (`INTEGER`); unique `uq_account_click_values_key` on `(user_id, day, dimension, value, country_code)` `NULLS NOT DISTINCT`.
- **Test database:** integration tests use a separate `shrto9_test` database in the same container (`TEST_DATABASE_URL`), migrated with Alembic. Each test's changes are rolled back.

## 8. Authentication and Security

Implemented in Phase 3 (ADR-010):
- Passwords hashed with Argon2 (`pwdlib[argon2]`).
- Expiring JWTs (`PyJWT`, `HS256`) stored in `HttpOnly`, `SameSite=Lax` cookie `shrto9_access` (no `localStorage` tokens).
- Double-submit `shrto9_csrf` cookie + `X-CSRF-Token` header + `Origin` validation on cookie-authenticated mutations: a missing `Origin` or one not in `CORS_ORIGINS` gets `403`.
- Roles (ADR-014): every request reloads the user row. Blocked accounts get `403`, deleted accounts `401`. Admin endpoints need `admin` or `super_admin`; super admin endpoints need `super_admin`; an admin with a temporary password can only read `/admin/me` and change the password.
- Session tokens carry `cred`, a digest of the password hash they were issued against. A password change ends every earlier session (ADR-015).
- Session tokens also carry `jti`, a random id. Logout stores it in `revoked_sessions` until the token's own expiry, so copies of the cookie stop working too. `_read_session` in `security.py` is the only place a session token is accepted: it requires `sub`, `cred`, `jti`, `iat` and `exp` and refuses revoked ids (ADR-023).
- Admin two-factor authentication (ADR-023) is switched off by default (`ADMIN_TWO_FACTOR_ENABLED=false`, owner decision): admins then sign in with their password only, the 2FA endpoints and the super admin reset answer `404`, and `GET /admin/me` reports `two_factor_enabled: false` so the panel hides its 2FA links. When switched on: every admin endpoint needs a session raised with a TOTP or recovery code, except `GET /admin/me`, the password change while one is required, and the 2FA setup and verify steps. The raised session's `mfa` claim is the time 2FA was turned on, so a reset ends admin access at once. First enrollment needs the password, a one-time setup code (from a super admin or the owner's CLI) and a code from the new app. Secrets are Fernet-encrypted with `TOTP_ENCRYPTION_KEY` (the API refuses to start without it; an unreadable secret answers `503`). Setup and recovery codes are stored as SHA-256 hashes. Wrong codes are limited to 5 per session and 20 per account per 15 minutes.
- Changes lock the rows they decide on (`SELECT ... FOR UPDATE`), so concurrent admin actions and CLI runs apply one after the other (ADR-015).
- Protected endpoints return `401` on missing/expired sessions, `403` on CSRF failure, and `404` for links the user does not own. No secrets are committed to Git.
- Login and sign-up are rate-limited per IP; login runs Argon2 even for unknown emails so response time does not reveal registered accounts (ADR-011). Failed logins are also limited per account (ADR-023); unknown emails are limited the same way, so the limits reveal nothing either.
- Security headers: the API sends a strict CSP, `nosniff`, `X-Frame-Options: DENY` and `Referrer-Policy` (HSTS when `COOKIE_SECURE=true`). The Next.js site sets the same family of headers in `next.config.ts`, including `Permissions-Policy` and HSTS in production.
- PostgreSQL is published on `127.0.0.1` only (`docker-compose.yml`).
- API keys (ADR-020): `shrto9_` plus 256 random bits from `secrets`; only a SHA-256 hash and a 12-character prefix are stored. `Authorization: Bearer` means an API key only: a bad key gets `401` and never falls back to the cookie. Keys are checked on every request (CORS is not an access control), work only on the allow-listed routes, and can't be managed with a key. Revoking takes effect on the next request; password changes keep keys unless the user asks to revoke them.
- Branded domains (ADR-018): ownership is always read from the database for the signed-in user. Domain names and `Host` headers are normalized and strictly checked; unknown hosts get `404`. Ownership checks are rate-limited per account and the certificate check per IP; a verified domain is never looked up again.

## 9. Data Flow

- `AuthProvider` loads session state via `GET /api/v1/auth/me` with `credentials: "include"`.
- `ShortenForm` (home page) sends `POST /api/v1/links`: with CSRF when signed in, which sets `user_id`, or anonymously under per-IP rate limiting.
- On `/dashboard`:
  - `CreateLinkForm` sends `POST /api/v1/links?require_auth=true` with the optional alias, tags and expiration.
  - The list is a page from `GET /api/v1/links?q&tag&status&sort&page&page_size`.
  - Edits go through `PATCH /api/v1/links/{id}`, deletes through `DELETE /api/v1/links/{id}`, and the default expiration through `PATCH /api/v1/account/preferences`.
  - After each change the dashboard reloads the current page and the tag list.
  - Any `401` expires the session and redirects to `/login`.
- `ContactForm` sends `POST /api/v1/contact`; the message is stored for the team, who reply by email.
- Visiting `GET /{short_code}` either redirects (`302`) to `original_url`, or shows the "not found" (`404`) page or a `410` page (deleted, disabled, owner unavailable, expired; in that order).
- For an active link the redirect builds the click from the `Referer`, `Accept-Language` and `User-Agent` headers and the client IP (`app/client_ip.py`; used for the location lookup, then dropped), closes its own database session, sends the `302`, and then hands the click to the worker's `ClickWriter`. The writer saves clicks in batches (up to 200 per transaction, at least every 0.5 seconds; at most 10,000 waiting, beyond that they are dropped and counted in the log) and writes the rest when the server stops. Bots are not recorded; a failure is logged and never affects the redirect.
- Domains page: add (`POST /api/v1/domains`), then the user creates the records at their DNS provider and selects "Check now" (`POST /api/v1/domains/{id}/verify`). The backend looks up the TXT record with dnspython and stores the result. Once verified, the Shorten page offers the domain and sends `domain_id` with the new link.
- A visit to `https://<branded domain>/<code>` reaches the same redirect route. The backend finds the live verified domain for the `Host` and looks the code up among that domain's links only. The domain's root (`/`) and unknown codes follow the owner's redirects when set, without recording a click; they are set on the Domains page (`DomainRedirectsForm`, `PATCH /api/v1/domains/{id}`).
- API clients send `Authorization: Bearer <key>`. The backend hashes the key, loads the live key and its owner, applies the per-key limit, then runs the same route code as the dashboard; the `X-RateLimit-*` headers are added by the middleware in `main.py`.
- QR codes are made in the browser from the `short_url` already in the page: no request is sent, and the code opens the short link, so it follows later destination changes.
- The analytics page sends the browser's time zone and the chosen range; the backend checks the zone in PostgreSQL, converts the local midnights to UTC bounds and groups by local time in SQL. A single link's view counts its clicks. The account overview (`app/analytics/account_counts.py`) reads the rollups instead: quarter hours for the timeline and weekday-by-hour grid, whole UTC days for the ranked lists plus the live links' own clicks in the partial days at each end, minus the deleted links' clicks; top links still come from `clicks`. Nothing is cached.
- The admin panel's `AdminAuthProvider` loads `GET /api/v1/auth/me` (CSRF token) and `GET /api/v1/admin/me` (role). Pages load through `useAdminData`; changes go through a confirmation dialog, then reload the list. The Users, Links, Messages and Activity lists, and an account's link list (`?links=`), read their filters and page from the address bar once (`useInitialListParams`) and keep it in step with `history.replaceState` (`useListParamsInAddress`); invalid values fall back to the defaults and a page past the end steps back to the last page. An account's page also loads `GET /api/v1/admin/users/{id}/domains` and `/api-keys`; Remove and Revoke send `DELETE` to `/domains/{domain_id}` and `/api-keys/{key_id}` under the same rules as blocking the account, each logged in the activity log. A `401` or a lost role signs the admin out of the panel. Before the panel opens, `nextAuthStep` (`lib/authSteps.ts`) sends the admin through the steps the account still needs, in order: `/change-password` for a temporary password, and, only with admin 2FA switched on, `/two-factor/setup` (password and setup code, then the QR code drawn in the browser and a code from the app, then the recovery codes shown once) and `/two-factor` (an app code or a recovery code) on every new sign-in. A `403` naming a 2FA step mid-session (after a reset, say) sends the admin to that step. One-time values (the key, recovery codes) are cleared when a step page is left, since Next keeps a left page's state.

## 10. External Integrations

Google Fonts (fetched at build time by `next/font`).

DNS: the backend looks up TXT records through the system's DNS resolver (dnspython) when a user checks a branded domain (ADR-018). No hosting-provider or certificate API is called; that is Phase 11.

Optional local file: a MaxMind-format city database (DB-IP Lite City or MaxMind GeoLite2 City) at `GEOIP_DATABASE_PATH`, read by the backend for click locations. It is downloaded by hand and never committed (`backend/data/` is git-ignored).

## 11. Architectural Constraints

- All work follows AGENTS.md.
- Technology must be recorded in DECISIONS.md before implementation.
- Work proceeds one roadmap phase at a time, as the owner directs.

## 12. Last Updated

2026-12-19: Phase 10 complete (ADR-023): implementation status and technology table (backend tooling, server start command, versions) brought up to date in the docs pass.

2026-12-19: Phase 10 step 9 (ADR-023): account rollups for the analytics overview: `account_click_times` and `account_click_values` (migration `0018`), `app/tracking/rollups.py` (click writer and purge keep them in step), `app/analytics/account_counts.py` (the overview reads them), `python -m app.cli rebuild-click-rollups`.

2026-12-19: Phase 10 step 9 (ADR-023): analytics counted in one pass (`GROUPING SETS`, range instants worked out first), list-order indexes on `links` (migration `0017`), JSON logs with request ids and a plain `500` for unexpected errors (`app/logging_config.py`, `main.py`), SQL values hidden in errors, `scripts/db_backup.py`, `scripts/seed_synthetic.py` and `scripts/bench_queries.py`.

2026-12-19: Phase 10 step 8 (ADR-023): security review fixes: destination host characters (`shortener.py`), per-IP rate limits count IPv6 by /64 (`client_ip.get_rate_limit_ip`), `/admin/password` rate-limited, `check_admin_two_factor` on the site's password change, 80-bit recovery codes, `useResetWhenHidden` on password forms in both Next apps.

2026-12-19: Phase 10 step 7 (ADR-023): admin TOTP 2FA (`app/two_factor.py`, `/api/v1/admin/two-factor/*`, migration `0016`), 2FA in the admin dependencies, setup codes and recovery codes, 2FA CLI commands, the admin panel's 2FA steps. Switched off by default with `ADMIN_TWO_FACTOR_ENABLED` (owner decision).

2026-12-18: Phase 10 step 6 (ADR-023): `jti` in session tokens, `revoked_sessions` (migration `0015`), logout ends the session on the server.

2026-12-18: Phase 10 steps 4–5 (ADR-023): rate limits in PostgreSQL (`rate_limit_counters`, migration `0013`), failed-login limits per account with the `shrto9_device` cookie and `clear-login-limits`, destination rules (`app/abuse.py`), `blocked_domains` (migration `0014`) with its admin API and panel page.

2026-12-18: Phase 10 steps 1–3 (ADR-023): pinned, hashed requirements (`requirements*.in` and pip-tools), `scripts/bench_redirects.py`, redirect session closed before the click is written (pool deadlock fix), configurable pool and statement timeout, `ClickWriter` batches, `app/client_ip.py` and `TRUSTED_PROXY_IPS`, `python -m app.serve`.

2026-12-18: Domain-specific redirects (ADR-022): migration `0012`, `PATCH /api/v1/domains/{id}`, root `GET /` route, not-found redirect on branded hosts, `DomainRedirectsForm` on each domain card, redirect lines in the admin domains card. API keys can call `GET /api/v1/links/availability` (ten key routes).

2026-12-18: Admin panel shows an account's branded domains and API keys with Remove and Revoke; admin list filters in the URL (`lib/listParams.ts`); click retention (`app/tracking/retention.py`, `purge-old-clicks`, migration `0011` index on `clicks.clicked_at`).

2026-12-18: Small fixes: migration `0010` (duplicate `users.email` constraint dropped), Links page filters in the URL (`lib/linkListParams.ts`), focus after revoking a key or removing a domain.

2026-12-17: Phase 9 public REST API (ADR-020): `api_keys` table, `app/api_keys/`, key-only Bearer authentication on nine routes, per-key and per-IP limits, user password change with optional key revocation, `/dashboard/api-keys`, `/api-docs` from `content/apiEndpoints.json`.

2026-12-17: Phase 8 QR codes (ADR-019): `uqr`, `lib/qr.ts`, `lib/qrImage.ts`, `components/qr/`, QR buttons on link cards, the link table, the Shorten card and the home result; no backend change.

2026-12-17: Phase 7 branded domains (ADR-018): `domains` table, `links.domain_id`, codes unique per domain, TXT verification, Host-based routing, `/dashboard/domains`, certificate-check endpoint.

2026-12-17: Phase 6 analytics dashboard (ADR-017): analytics endpoints, `/dashboard/analytics`, links to it from the link list, frontend `npm test`.

2026-12-17: Phase 5 click tracking (ADR-016): `clicks` table, recording after each redirect, optional location database, click counts in the link APIs, dashboard and admin panel.

2026-12-17: Security audit fixes (ADR-015): sessions tied to the password, `TRUNCATE` blocked on the activity log, CLI changes logged, row locks on changes.

2026-12-17: Admin and super admin panel (ADR-014): roles, blocking, soft account deletion, link disabling, activity log, owner CLI, `Origin` check on writes, separate `admin/` Next.js app.

2026-12-16: Contact form sends messages: `POST /api/v1/contact`, `contact_messages` table, hourly per-IP limit (ADR-013).

2026-12-16: Implemented Phase 4 link management (custom aliases with availability checks, tags, per-link and default expiration, search/filter/sort/paging, edit and soft delete, `410` pages for expired and deleted links, PostgreSQL integration tests; ADR-012).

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
