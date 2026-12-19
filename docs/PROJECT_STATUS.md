# Project Status

## 1. Current Project State

**Current Phase:** Phase 10 (performance, security and infrastructure) complete (2026-12-19). Next: Phase 11 (deployment and testing), when the owner directs it. Certificates and HTTPS for branded domains are part of Phase 11

**Overall Status:** Phases 1–4 are built across `frontend/` and `backend/`.
- Visitors can shorten links anonymously (rate-limited), or register and log in via HttpOnly cookies with CSRF protection.
- On `/dashboard`, signed-in users create links with custom aliases, tags and expiration dates. They can also search, filter, sort, page, edit, rename and delete their links, and set a default expiration.
- Expired and deleted short links answer `410` with their own page.
- The Contact form sends messages, which are stored for the team (ADR-013).
- A separate admin panel (`admin/`, port 3001) lets admins block and delete accounts, disable and delete links, and handle contact messages; super admins manage admin accounts. Admins also see an account's branded domains and API keys and can remove or revoke them (ADR-021). Every change is in an append-only activity log (ADR-014).
- Every redirect of an active link records an anonymous click (time, referrer host, country and city, language, device type, OS, browser; bots excluded). The dashboard and admin links list show each link's total clicks (ADR-016).
- `/dashboard/analytics` charts clicks for all links or one link, up to 2 years back, in the browser's time zone (ADR-017).
- `/dashboard/domains` connects up to 5 branded domains, verified with a DNS TXT record. New links can live on a verified domain, and each host serves only its own links (ADR-018).
- Every link has a QR code (link card, link table, Shorten card and the home page result), downloadable as PNG or SVG and drawn in the browser from the backend's `short_url` (ADR-019).
- `/dashboard/api-keys` creates and revokes API keys (`read` or `full` access). Keys work on the link, analytics, tag and domain endpoints, documented on `/api-docs`; users can change their password in Settings and revoke every key at once (ADR-020).
- Phase 10 hardened the system (ADR-023): rate limits in PostgreSQL shared by every worker, one trusted-proxy setting, destination rules and a blocked-domain list, sessions revoked at logout, optional admin 2FA (off by default), pinned and audited dependencies, JSON logs with request ids, backup and restore scripts, list indexes and account rollups for the analytics overview.

**Last Updated:** 2026-12-19

## 2. Completed Work

Record only functionality that has actually been implemented and verified.

**Phase 10: performance, security and infrastructure (2026-12-18 to 2026-12-19, ADR-023):**
- Step 1, dependencies: `requirements.in` / `requirements-dev.in` compiled by pip-tools into fully pinned, hash-checked `requirements*.txt` (same versions as before, plus `cryptography`, `mypy`, `pip-audit`, `pip-tools`); `uqr` 0.1.3 (exact) in `admin/`. `pip-audit` and `npm audit` (frontend, admin): no known vulnerabilities. `mypy` (non-strict): 21 existing errors, to be fixed in the security review.
- Step 2, redirect baseline (`scripts/bench_redirects.py`, throwaway `shrto9_bench` database):
  - Found and fixed a connection pool deadlock: the redirect's session stayed open until its background click insert finished, so every redirect needed two connections. At 5 parallel clients the pool ran out and redirects failed after 30 seconds. The redirect now closes its session before the response (`RedirectDbSession`), with a regression test.
  - Pool settings (`DB_POOL_*`) and a 10-second statement timeout; pre-ping off (it cost three round trips per checkout).
  - Clicks are saved in batches by a per-worker `ClickWriter`.
  - Found that `localhost` in the database URL costs about 2 seconds per new connection on Windows; `.env.example` now uses `127.0.0.1`.
  - Results below (Latest Verification). No cache: the remaining limit on this laptop is CPU shared by the server, the clients and Docker.
- Step 3, trusted proxies: `TRUSTED_PROXY_IPS` (checked at startup), `app/client_ip.py` (rate limits, failed-key limit, domain checks and click locations all use it), `python -m app.serve` as the start command.
- Step 4, rate limits in PostgreSQL: `rate_limit_counters` (UNLOGGED, migration `0013`) shared by every worker; failed logins limited per account and IP and per account, with the `shrto9_device` cookie and `python -m app.cli clear-login-limits <email>`; links per account per hour and anonymous links per IP per day.
- Step 5, destination rules (`app/abuse.py`) for new links, destination changes and domain redirects; `blocked_domains` (migration `0014`), `/api/v1/admin/blocked-domains` and the panel's Blocked domains page. Existing links are not re-checked.
- Step 6, sessions ended at logout: `jti` in every session token, `revoked_sessions` (migration `0015`); logout stores the id, so copies of the cookie stop working. Tokens without `jti` are refused: everyone signs in once more.
- Step 7, admin two-factor authentication (TOTP): `app/two_factor.py`, `/api/v1/admin/two-factor/*` (setup, confirm, verify, recovery codes), migration `0016` (2FA columns on `users`, `totp_recovery_codes`), 2FA required by every admin dependency except `/admin/me`, the pending password change and the 2FA steps; setup codes from a super admin (new admins, "New 2FA setup code") or `python -m app.cli issue-2fa-code`; CLI `generate-totp-key`, `rotate-totp-key`, `reset-2fa --all`; panel pages `/two-factor`, `/two-factor/setup`, `/two-factor/recovery-codes`. **Switched off by default (owner decision, 2026-12-19):** `ADMIN_TWO_FACTOR_ENABLED=false` keeps the code but lets admins sign in with their password only; the 2FA endpoints and the super admin reset answer `404`, new admins get no setup code, `issue-2fa-code` refuses, `TOTP_ENCRYPTION_KEY` is needed only when 2FA is on, and the panel hides its 2FA links and buttons (`two_factor_enabled` in `/admin/me`). Tests run with 2FA on; `test_two_factor_off.py` covers off mode.
- Step 8, security review: `pip-audit` and `npm audit` clean; the 35 `mypy` errors fixed (app and tests now clean, `tests/` added to mypy's file list); an independent OWASP Top 10 review found no high-severity issue, no broken access control, CSRF gap, injection or XSS. Fixed: percent-encoded or punctuated destination hosts that slipped past the destination rules; IPv6 per-IP rate limits now count the /64; `/admin/password` rate-limited (shared budget with the site's password change); the site's password change needs 2FA for admin accounts when 2FA is on; recovery codes 80 bits; password forms in both apps cleared when their page is hidden. Then, following the plan: admin writes accepted only from `ADMIN_ORIGINS` (the panel's origins), and every npm dependency pinned to an exact version; the JWT secret check and the domain-check restriction moved to Phase 11 (Known Issues).
- Step 9, queries, logs, backups and a second measurement, all on a throwaway `shrto9_bench` database filled by `scripts/seed_synthetic.py` (20,000 users, 1,000,000 links, 5,000,000 clicks) and timed with `scripts/bench_queries.py`; the database was dropped afterwards.
  - Migration `0017`: two indexes in list order (`ix_links_owner_newest`, `ix_links_newest`). Owner link list 139 to 45 ms, admin link list 447 to 69 ms.
  - Analytics counts everything in one pass (`GROUPING SETS`) with the range resolved to fixed instants first: 30-day overview of a 200,000-link account 6.0 to 0.93 s, one heavy link over two years 10.8 to 2.3 s. The two-year overview of a 3,400,000-click account still timed out; the account rollups below fix that.
  - Pagination: every list is bounded (page ≤ 10,000, size ≤ 100); deepest pages 143 ms (owner) and 317 ms (admin), so offset pagination stays.
  - Logs: JSON lines (`LOG_FORMAT`, `LOG_LEVEL`) from `python -m app.serve`, a request id in `X-Request-ID` and on every line, one line per request without the query string, `hide_parameters=True`; unexpected errors are logged with their traceback and answered `500` with a fixed message and the request id (`app/logging_config.py`, `main.py`).
  - Backups: `scripts/db_backup.py backup|restore` (custom format, restore needs `--confirm DBNAME` and runs in one transaction); a full backup and restore of the 1,000,000-link database was tested (README "Backups").
  - Redirects measured again with the large database: same as the small-database run, so no cache (ADR-023).
  - Account rollups for the analytics overview (owner decision): migration `0018` adds `account_click_times` (clicks per account and UTC quarter hour) and `account_click_values` (clicks per account, UTC day and value), filled from the existing clicks. The click writer and the retention purge keep them in step in the same transaction (`app/tracking/rollups.py`); the overview reads them (`app/analytics/account_counts.py`) and subtracts deleted links' clicks as it reads; `python -m app.cli rebuild-click-rollups` recounts them. Two-year overview of the 3,400,000-click account: timeout to 3.5 s; 30-day overview 0.93 to 0.57 s. Monthly totals on top were built, measured (2.2 s, 1.4 GB more) and removed again by owner decision (ADR-023).
- Step 10, docs pass: README, ARCHITECTURE, DEVELOPMENT_PLAN, DECISIONS (older ADRs marked where Phase 10 replaced them) and the technology guides (`BACKEND.md`, `DATABASE.md`, `TESTING.md`, `FRONTEND.md`, `LANGUAGE.md`) checked against the code and updated; setup steps use `npm ci`.
- Moved to Phase 11 (Known Issues): the JWT secret check, the domain-check restriction, production settings (`TRUSTED_PROXY_IPS`, `shm_size`), the purge schedule.

**Domain-specific redirects; alias check for API keys (2026-12-18, ADR-022):**
- Closes the last Phase 7 roadmap item ("Configure domain-specific redirects"), found missing in the pre-Phase 10 roadmap audit.
- Migration `0012_domain_redirects`: nullable `domains.root_redirect_url` and `domains.not_found_redirect_url`. Applied to the dev database with every row count unchanged.
- Backend: `PATCH /api/v1/domains/{id}` (session and CSRF only; addresses checked like link destinations; same-domain addresses refused); `GET /` on a verified domain with a root redirect; unknown codes on a verified domain follow its not-found redirect. Both are `302`, `no-store`, without a click. Deleted, disabled and expired links still answer `410`; the default host is unchanged. Domain answers and the admin domains list include both fields.
- `GET /api/v1/links/availability` now accepts read and full API keys (ten key routes); `/api-docs` and `content/apiEndpoints.json` list it.
- Frontend: a "Redirects (optional)" form on each domain card (`DomainRedirectsForm`, `lib/domainRedirects.ts` client check). Admin: the account's domains card shows the two addresses when set.
- Tests: 14 new backend tests (`test_domains.py`, `test_api_keys.py`) and 5 frontend tests (`tests/domainRedirects.test.ts`).

**Admin domains and API keys, admin list filters in the URL, click retention (2026-12-18, ADR-021):**
- Migration `0011_clicks_clicked_at`: index `ix_clicks_clicked_at`. Applied to the dev database with every row count unchanged.
- `app/tracking/retention.py` and `python -m app.cli purge-old-clicks [--dry-run]`: deletes clicks older than `CLICK_RETENTION_DAYS` (730) in batches of 10,000, one activity log entry per run that deleted something. Daily scheduling is documented in the README.
- Admin API: `GET /api/v1/admin/users/{id}/domains` and `/api-keys`; `DELETE .../domains/{domain_id}` (soft-deletes the domain and its links) and `DELETE .../api-keys/{key_id}`, with the blocking rules, CSRF and an activity log entry each. New audit actions `domain.remove`, `api_key.revoke`, `clicks.purge`.
- Admin panel: "Branded domains" and "API keys" cards on an account's page (`users/AccountAccessCards.tsx`) with confirmation dialogs; the activity log labels and describes the new entries; Users, Links, Messages and Activity keep their filters and page in the address bar (`lib/listParams.ts`, `panel/useListParams.ts`); a page past the end steps back to the last page (`useKeepPageInRange`).
- Admin `npm test` (Node's test runner, `tests/listParams.test.ts`, 10 tests).
- Tests: `tests/test_click_retention.py` (8) and `tests/test_admin_domains_keys.py` (4).

**Phase 9: Public REST API (2026-12-17, ADR-020):**
- Migration `0009_api_keys`: `api_keys` table (owner, name, 12-character prefix, SHA-256 hash with a unique index, `access` `read`/`full`, `created_at`, `last_used_at`, `revoked_at`; `ON DELETE CASCADE`). Applied to the dev database with every row count unchanged.
- Backend `app/api_keys/`:
  - `keys.py`: generation (`secrets.token_urlsafe`), shape check, hashing, revoke-all;
  - `auth.py`: key authentication, per-key and per-IP limits, and the `ApiReader`, `ApiWriter` and `OptionalLinkCreator` dependencies;
  - `schemas.py`, `routes.py` (`GET`/`POST /api/v1/api-keys`, `DELETE /api/v1/api-keys/{id}`).
- Keys work on nine routes (links, link and overall analytics, tags, domains); ten since the alias check was added on 2026-12-18. Every other signed-in endpoint refuses an `Authorization` header with `401`. The session-JWT-as-Bearer path is gone.
- `read` keys can't use `POST`, `PATCH` or `DELETE` (`403`). Revoked keys and deleted accounts get `401`, blocked accounts `403`.
- Limits: 10 live keys per account, 60 requests per minute per key (with `X-RateLimit-*` headers), 30 failed key attempts per minute per IP, and creation limited per account.
- Password changes: new `POST /api/v1/account/password` and a "Change password" card in Settings. It and the admin password change can revoke every API key at once; keys survive otherwise.
- Frontend: `/dashboard/api-keys` (create with name, access and password; the key shown once with Copy; revoke with confirmation). `/api-docs` now describes the real API, with the endpoint table in `src/content/apiEndpoints.json` (checked by a backend test). The preview banner is gone.
- Admin panel: a "revoke all my API keys" checkbox on the change-password form (not shown for a temporary password).
- Tests: `test_api_keys.py` (18 tests) and `tests/apiKeys.test.ts` (3). The session JWT Bearer test now expects `401`.

**Phase 8: QR codes (2026-12-17, ADR-019):**
- No backend change. The frontend encodes the exact `short_url` the backend returned with `uqr` 0.1.3 (MIT, no dependencies).
- `src/lib/qr.ts` (pure, tested): `createQrMatrix` (byte mode, level M, no boost, smallest version), `QrStyle` and `DEFAULT_QR_STYLE` (black on white, 4-module quiet zone), `qrSvg`, `qrPathData`, `qrPixelsPerModule` (whole pixels, at most 1024 px) and `qrFileName` (`<host>-<code>-qr.png|svg`).
- `src/lib/qrImage.ts` (browser): `qrPngBlob` draws on a canvas and shrinks it to 0 x 0 afterwards; `downloadBlob` revokes its object URL after 10 seconds.
- `components/qr/`: `QrCodeImage` (inline SVG preview), `QrCodeDialog` (preview, the short URL, a note for expired and disabled links, Download SVG and Download PNG) and `QrCodeButton` (opens the dialog, which only exists while open, and puts focus back on close).
- Entry points: "QR code" on each link card, a QR icon in the link table, a "QR code" button on the new-link card on `/dashboard` and next to Copy on the home page result (anonymous links too).
- `ui/Dialog`: the close button now closes the native dialog first, like Esc, so the page is no longer inert when `onClose` runs and focus can return to the trigger (found during Phase 8 testing; Edit, Delete and Remove domain dialogs re-checked).
- Link cards without Edit (disabled links) use two columns on narrow cards, with Delete across the bottom, so "QR code" stays on one line.
- `tests/qr.test.ts`: 12 tests (finder and timing patterns, version boundaries at the level-M capacities, the longest branded URL, international hosts, SVG grid equals the matrix, PNG scale, file names).

**Phase 7: Branded domains (2026-12-17, ADR-018):**
- Certificate issuance and real HTTPS for branded domains are deferred to Phase 11, as the owner asked. Nothing calls a hosting provider (Vercel, Cloudflare, Caddy or Nginx APIs).
- Migration `0008_branded_domains`:
  - New `domains` table: owner, hostname, verification token, `verified_at`, `last_checked_at`, `last_check_error`, `created_at`, `deleted_at`.
  - Partial unique indexes: one live row per hostname in an account, and one live verified row per hostname overall.
  - `links.domain_id`: nullable, FK with `ON DELETE CASCADE`, indexed.
  - Short codes are unique per domain: `UNIQUE NULLS NOT DISTINCT (short_code, domain_id)` (PostgreSQL 15+, checked on 16.14) replaces the global unique on `short_code`. Existing links keep `domain_id` NULL, so default-domain codes stay unique exactly as before.
  - Applied to the dev database: all 25 links, the clicks and the users were identical before and after.
- Backend `app/domains/`:
  - `hostnames.py`: domain checks and Host header parsing. It normalizes case, a trailing dot, a scheme and international names (IDNA). It refuses paths, ports, IP addresses, reserved names (`.local`, `.test`, `localhost`, ...) and the app's own hosts and their subdomains.
  - `dns_check.py`: the TXT lookup (dnspython, 5-second limit).
  - `queries.py`, `schemas.py`, `routes.py`.
  - Endpoints: `GET`/`POST /api/v1/domains`, `POST /api/v1/domains/{id}/verify`, `DELETE /api/v1/domains/{id}`, and `GET /internal/domain-check?domain=`.
- Rules:
  - Up to 5 domains per account, pending ones included.
  - Adding a domain already in the account answers `409`, and so does a domain another account has verified. Pending domains block nobody, so a squatter can't hold a domain.
  - Ownership: a TXT record on `_shrto9-verify.<domain>` with `shrto9-verify=<token>`. Each domain has its own token, and re-adding a domain gives a new one.
  - Checks are limited to 10 per minute per account. A missing record and unreachable DNS are saved as `last_check_error`. A verified domain is not checked again.
- Links on a domain:
  - `domain_id` on create needs a session and one of the user's verified domains (`422` otherwise).
  - Alias availability is per domain.
  - `short_url` uses the domain everywhere: the dashboard, the analytics top links and the admin panel.
- Redirect routing by `Host`:
  - `localhost`, `127.0.0.1`, `::1` and the hosts of `SHORT_BASE_URL` and `FRONTEND_URL` serve default-domain links.
  - A verified domain that isn't removed serves only its own links.
  - Every other host answers `404`: unknown, pending or removed domains, and a missing or malformed `Host`.
- Removal: soft-deletes the domain and its links in one transaction. Clicks are kept, the links stop at once (`404`), and re-adding the domain never restores them. Deleting an account in the admin panel also releases its domains.
- `/internal/domain-check` is for a reverse proxy's on-demand certificate check (Phase 11). It answers `200` for a live verified domain and `404` for anything else, with an empty body, a per-IP limit (120 per minute) and no OpenAPI entry.
- Frontend:
  - `/dashboard/domains` (`components/domains/`, `lib/domains.ts`, `lib/domainName.ts`): add a domain with an inline check; each domain card shows its status, the TXT and CNAME records with copy buttons, and "Check now" with the last error and time.
  - Removal asks first, showing the link count and saying that re-adding won't restore the links.
  - States: loading, error with "Try again", empty, the 5-domain limit, session expiry.
  - Domains is in the dashboard menu. The Customize panel shows a Domain menu once the user has a verified domain, and the alias check follows the chosen domain.
  - Home, FAQ, terms and `DnsRecordTable` now say two DNS records (TXT and CNAME).
- Tests:
  - `tests/test_domains.py` and `tests/test_domain_names.py`: 97 tests. DNS is faked; an autouse fixture refuses real lookups.
  - `tests/test_links.py` now uses `http://localhost:8000` as its host.
  - Frontend `tests/domains.test.ts`: 5 tests for the domain check.

**Phase 6: Analytics dashboard (2026-12-17, ADR-017):**
- No database change: every figure is a grouped query over the Phase 5 `clicks` table.
- Backend `app/analytics/`:
  - `GET /api/v1/analytics` (all the user's links that are not deleted, plus the top 10 links) and `GET /api/v1/links/{id}/analytics` (owner-only; another user's, missing and deleted links answer `404`).
  - Query `start`, `end`, `tz`, `interval` (`day`, `week`, `month`). The time zone is checked in PostgreSQL (`pg_timezone_names`); range bounds and buckets use local time, so daylight-saving days have 23 or 25 hours.
  - `422` for an unknown zone, a future end, a start after the end, and a start more than 730 days back (the 2-year limit applies to every account until plans exist).
  - Answer: total, zero-filled timeline, top 10 referrers, countries, cities, languages, devices, operating systems and browsers (each with an `other` count), a 7×24 weekday-by-hour grid, top links.
  - `_get_owned_link` in `app/routes.py` is now the public `get_owned_link`, shared with the analytics routes.
- Frontend `/dashboard/analytics` (`components/analytics/`, `lib/analytics.ts`, `lib/analyticsRange.ts`):
  - All links, or one link with `?link={id}`; an "Analytics" item in the dashboard menu; each link's click count (card and table) and a chart icon in the table open the link's analytics.
  - One filter row: presets (7 days, 30 days, 90 days, 12 months, 2 years), custom From/To dates, Day/Week/Month. Ranges use the browser's time zone (UTC if PostgreSQL doesn't know it).
  - Summary tiles; clicks over time (bars with y-axis ticks); ranked lists; weekday-by-hour heatmap; top links (all links only). Charts are plain HTML and CSS with hover tooltips, keyboard read-outs and a table view.
  - States: loading skeleton, no clicks (with "Show the last 2 years"), error with "Try again", link not found, session expiry (back to `/login`). A refetch keeps the previous figures on screen, dimmed.
- Home and Features pages no longer claim unique visitors: "Clicks for every link", and the example tiles show "Countries" and "Top device".
- Tests: `tests/test_analytics.py` (26: time zones, local-midnight edges, spring-forward and fall-back days in New York, week and month zero-fill, ranking ties and `other`, owner scope, `404` for foreign and deleted links, range validation, a real redirect). Frontend `npm test` (Node's built-in runner, 13 tests for dates, presets, range checks, ticks and labels).

**Phase 5: Click tracking (2026-12-17, ADR-016):**
- Migration `0007_clicks`: one row per successful redirect with `clicked_at`, `referrer_host`, `country_code`, `city`, `language`, `device_type`, `os`, `browser`. No IP address, full referrer URL or user agent is stored.
- `app/tracking/`: header parsers (`parsing.py`, using `ua-parser`), optional location lookup (`geo.py`, `maxminddb`, `GEOIP_DATABASE_PATH`), `recorder.py` (the redirect builds the click and saves it in a background task after the `302`), `counts.py`.
- Bots and link-preview fetchers are redirected but not counted. 404 and 410 answers record nothing. Recording failures are logged and never change the redirect.
- `click_count` on `GET /api/v1/links`, `GET` and `PATCH /api/v1/links/{id}` (0 on create), and on the admin links list, a user's links, the overview's recent links and moderation answers.
- Dashboard card and table show "N clicks" under the status; the admin links list shows it under the dates. The privacy page credits "IP Geolocation by DB-IP".
- Tests: an autouse fixture makes the real click session factory unusable in tests; `api_client` records into the rolled-back test transaction.

**Dashboard redesign (2026-12-16):**
- **Why:** the owner asked for an app-style dashboard like their reference image, in the site's theme, with only what is built so far, and then for each menu item to be its own page so the dashboard has room to grow.
- **What changed:**
  - The dashboard is an app with its own layout (`app/dashboard/layout.tsx`): a sticky sidebar (Shorten, Overview, Links, Settings; the signed-in account and Log out at the bottom) and a sticky top bar (page title, link search, theme switch). The site navbar and footer are hidden there (`SiteChrome`). Below 1280px a menu button in the top bar opens the pages and the account with Log out.
  - Pages: `/dashboard` Shorten (lavender hero with the command bar, then the new link with a copy button); `/dashboard/overview` (four count cards that open the Links page filtered, plus the five newest links); `/dashboard/links` (table with status, tag and sort menus and paging); `/dashboard/settings` (default expiration).
  - Shared state (counts, tags, filters, search, edit/delete dialogs) lives in `DashboardProvider`.
  - No analytics panels (CTR, referrers, charts): click counts only since Phase 5; charts are Phase 6.
- **Backend:** new `GET /api/v1/links/summary` and an `expiring` value for the list's `status` filter (active, ending within 7 days). Both use the same condition in `app/link_queries.py`.
- **Verified:**
  - Checks: `ruff check`, `ruff format --check`, `pytest` (60 passed, including the summary and `expiring` filter test); `npx tsc --noEmit`, `npm run lint` and `npm run build` (25 routes) pass.
  - Playwright with a test user: sign-up lands on Shorten; creating plain and customized links and the new-link card; menu navigation to each page (title and current item update); an Overview card opening Links filtered to Expiring soon; Clear filters; top bar search with Enter from Settings opening Links; edit dialog; delete with the notice; Log out from the sidebar.
  - 1440px light screenshots of all pages; 390px: all four pages without sideways scrolling. Instant-navigation dev errors fixed; the only console errors left are the expected `401` from `/auth/me` while signed out. The test user and its links were deleted.

**Custom date picker (2026-12-16):**
- **What changed:** the link expiration's "Custom date" no longer uses the browser's native `<input type="date">` calendar. It was the only native date input on the site.
- **New:** `components/forms/date-field.tsx` (`DateField`).
  - A button shows the chosen day; it opens a themed calendar in the top layer, reusing `useAnchoredPopover` from `listbox.tsx`.
  - It follows the WAI-ARIA date picker dialog pattern: arrows, Home/End, Page Up/Down (Shift for a year), Enter/Space, Escape.
  - Days outside `min`/`max` are struck through and can't be picked; today has a dashed outline and the chosen day is lime.
  - The value is still a `yyyy-mm-dd` string, so `expiryPayload` and `customDateError` are unchanged.
- **Changed:**
  - `ExpiryField` uses `DateField` and limits the range to today through 10 years (`MAX_EXPIRY_DAYS`).
  - `useAnchoredPopover` is exported and has a `fit: "content"` mode.
  - `useFieldIds` and `FieldMessages` are exported from `fields.tsx`.
  - New icons: `CalendarIcon`, `ChevronLeftIcon` and `ChevronRightIcon`.
- **Verified:**
  - Checks: `npx tsc --noEmit`, `npm run lint` and `npm run build` pass.
  - Playwright with a test user, create form:
    - keyboard navigation and focus;
    - past days can't be picked and the previous-month button is disabled;
    - month buttons, Tab into the grid, outside click closes;
    - picking a next-month day from the grid;
    - the saved `expires_at` is the end of the chosen local day.
  - Edit dialog at 390px: no overflow, and Escape closes only the calendar and returns focus to its button.
  - Dark theme screenshot; no console errors. The test user was deleted.
- Fixed while testing:
  - a 4px horizontal scrollbar;
  - clicking a next-month day picked the wrong date, because the month switched on focus before the click landed.

**Custom dropdowns (2026-12-16):**
- **What changed:** every native dropdown on the site was replaced with a styled one that matches the design:
  - `SelectField`, used for the contact topic, the dashboard filters, link expiration and the default expiration;
  - the tag suggestions, which used to be a `<datalist>`.
- **New:** `components/forms/listbox.tsx`, with a top-layer popover list that flips above the field when space is short.
- **Changed:** `SelectField` is now a WAI-ARIA select-only combobox, and its `onChange` receives the value. `TagInput` is now a combobox with list autocomplete.
- **Verified:**
  - Checks: `npx tsc --noEmit`, `npm run lint` and `npm run build` pass.
  - Playwright, contact page: mouse; keyboard (arrows, Enter, End, Escape); type-to-find; label click focuses without opening; outside click closes; the hidden input carries the value.
  - Playwright, dashboard: status and tag filters; the expiry select inside the edit dialog renders above it at the same width, and Escape closes only the list.
  - Playwright, tag suggestions: filter while typing, click and arrow+Enter to add, Escape closes only the list.
  - Light and dark themes checked. The test user was deleted afterwards.

**Phase 4: Link management (2026-12-16, ADR-012):**
- **Database:** Alembic `0003_link_management`.
  - `links.short_code` widened to 64 characters.
  - New columns `links.tags` (`VARCHAR(32)[]` with a GIN index), `links.expires_at`, `links.deleted_at` and `links.updated_at`.
  - New column `users.default_expiry_days` (null or 1–3650, check constraint).
  - Applied to the dev database; existing links kept their data and got the defaults.
- **Backend:**
  - Alias rules: 3–50 characters `[A-Za-z0-9_-]`, starting and ending with a letter or digit, plus reserved words.
  - Tag normalization; link status (active, expired or deleted).
  - New and changed endpoints:
    - `GET /api/v1/links` with search, filters, sort and paging, returning `{items, total, page, page_size}`;
    - `GET /api/v1/links/availability` and `GET /api/v1/tags`;
    - `PATCH` and `DELETE /api/v1/links/{id}` (owner-only, CSRF; delete is soft);
    - `PATCH /api/v1/account/preferences`.
  - `POST /api/v1/links` accepts `alias`, `tags` and `expires_at` (signed in only) and applies the account default.
  - Redirects send `Cache-Control: no-store`. Expired and deleted links get a `410` HTML or JSON response (`app/pages.py`).
  - CORS allows `PATCH` and `DELETE`.
- **Frontend (`components/dashboard/`):**
  - `CreateLinkForm`, `LinkFilters`, `LinkCard`, `Pagination`, `LinkEditorDialog`, `DeleteLinkDialog` and `ExpiryDefaultsCard`.
  - Shared fields: `AliasField` (live availability check), `TagInput` and `ExpiryField`.
  - `ui/Dialog` (native `<dialog>`) and a `danger` button variant.
  - `lib/links.ts` was extended; `lib/account.ts` and `lib/expiry.ts` were added.
  - `DashboardClient` was rewritten to orchestrate filters, paging, editing and deleting. Every `401` sends the user to log in.
  - `ShortenForm` lost its dashboard-only props; it is now used only on the home page.
- **Tests:**
  - `tests/conftest.py`: rate-limiter reset, plus PostgreSQL fixtures that run each test in a transaction and roll it back.
  - `tests/test_link_management.py`: 8 integration tests covering aliases, availability, default expiry, listing, update, delete and expired links.
  - Unit tests for alias and tag rules.
  - The tests run against a separate `shrto9_test` database (`TEST_DATABASE_URL`); they are skipped when it is unset.
- **Also:** dropped the `browsing-topics` directive from the website's `Permissions-Policy`. Chrome no longer recognizes it and logged a warning on every page.
- **Verified:**
  - Migration: upgrade, downgrade and upgrade again on `shrto9_test`.
  - Backend: `ruff check .` and `ruff format --check .` pass; `pytest` 59 passed (integration tests included, none skipped). `shrto9_test` is empty afterwards.
  - Frontend: `npm run lint`, `npx tsc --noEmit` and `npm run build` pass.
  - Playwright against the dev servers, with a synthetic user:
    - create with alias, tags and custom expiry;
    - taken, reserved and badly formatted aliases rejected inline (including a `409` on submit);
    - 25 extra links: paging (20 + 6), search, tag filter, alias sort, expiring sort and the expired filter;
    - edit destination, rename (old URL `404`, new URL `302` with `no-store`) and tags; Esc closes the editor;
    - account default of 90 days applied to a new link; invalid custom days rejected; setting kept after reload;
    - delete gives `410` "deleted" and the alias stays taken;
    - expiry set in the past in the DB gives `410` "expired"; setting it to "never" in the editor restores the `302`;
    - 390px in light and dark: no horizontal scrolling.
  - Console: only the expected `409` and `410` responses.
  - The synthetic user and its 27 links were deleted afterwards.

**Phase 1–3 audit fixes (2026-12-16, ADR-011):**
- **Expired session on the dashboard:** `POST /api/v1/links?require_auth=true` returns `401` without a valid session. The dashboard form sends it and, on `401`, expires the session and redirects to `/login` ("Your session expired"). Before, the link was silently created without an owner.
- **Login and sign-up:**
  - Each has a per-IP rate limit (`AUTH_RATE_LIMIT_PER_MINUTE`, default 10; `429` with `Retry-After`).
  - Login verifies against a dummy Argon2 hash for unknown emails, so timing no longer reveals registered accounts.
- **Ownership:** another user's link now returns `404` (was `403`).
- **Unknown short links:** browsers get an HTML "This short link doesn't exist" page (light/dark, links to `FRONTEND_URL`); API clients still get the JSON `404`.
- **Security headers:**
  - The API sets a CSP, `X-Content-Type-Options`, `X-Frame-Options` and `Referrer-Policy`, plus HSTS when `COOKIE_SECURE=true`.
  - Next.js sets a CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy` (plus HSTS in production builds) and drops `X-Powered-By`.
  - `ENABLE_API_DOCS=false` hides `/docs`, `/redoc` and `/openapi.json`.
- **URL validation:** the self-link check now catches `:443` and `www.` variants of the short domain.
- **Database:** `docker-compose.yml` publishes PostgreSQL on `127.0.0.1` only. The container was recreated; data was kept in the named volume.
- **Verified:**
  - Backend: `ruff check .` and `ruff format --check .` pass; `pytest` 34 passed (12 new).
  - Frontend: `npm run lint`, `npx tsc --noEmit` and `npm run build` (22 routes) pass.
  - Live: the headers appear on both servers.
  - Playwright: register, then create an owned link. Drop the session cookie and create again: redirected to `/login` with the expiry notice. Log back in: exactly 1 link.
  - Console: no CSP violations.
  - The HTML 404 page was checked in a browser.
  - Test data was removed afterwards.

**Phase 3: Authentication and authorization (2026-12-16, ADR-010):**
- **Database & models (`backend/`):** Added `User` model (`users` table) and nullable `user_id` FK on `Link` (`links` table) via Alembic `0002_add_users_and_link_owner.py`.
- **Security & rate limiting:** Added `backend/app/security.py` (Argon2 hashing via `pwdlib[argon2]`, `PyJWT` `HS256` tokens in `HttpOnly` `SameSite=Lax` cookie `shrto9_access`, double-submit `shrto9_csrf` cookie + `X-CSRF-Token` + `Origin` CSRF checks, `get_current_user` / `get_optional_current_user`) and `backend/app/rate_limit.py` (in-memory sliding-window rate limiter for anonymous shortening).
- **Auth & owned-link endpoints:** Added `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`, `GET /api/v1/links`, and `GET /api/v1/links/{link_id}` (owner-only `401`/`404`; was `403` for foreign links until ADR-011). Updated `POST /api/v1/links` to associate `user_id` when signed in (CSRF-checked) or enforce anonymous rate limiting, and enabled `allow_credentials=True` on CORS.
- **Frontend auth & dashboard (`frontend/`):** Added `src/lib/api.ts` (credentialed requests + in-memory CSRF token, no `localStorage` tokens), `src/lib/auth.ts`, `AuthProvider.tsx`, `AuthNavActions.tsx` + auth-aware `MobileMenu.tsx`, connected `LoginForm.tsx` and `RegisterForm.tsx`, and added protected `/dashboard` (`app/dashboard/page.tsx` + `DashboardClient.tsx`). Aligned local API default to `http://localhost:8000` for same-site cookie support.
- **Verified (2026-12-16):** `alembic upgrade head` (`0002_users_and_owner`), `ruff check .` (0 errors), `pytest -v` (22 passed), `npm run lint`, `npx tsc --noEmit`, `npm run build` (22 static routes), and live E2E cookie/CSRF/ownership/logout/login round-trip against PostgreSQL.

**Phase 2: Frontend integration (2026-12-16, Step 3):**
- **Configuration:** Added `siteConfig.apiUrl` (`NEXT_PUBLIC_API_URL`, default `http://127.0.0.1:8000`) in `frontend/src/config/site.ts` and documented it in `frontend/.env.example`.
- **API client:** Added `createShortLink` in `frontend/src/lib/links.ts` calling `POST ${siteConfig.apiUrl}/api/v1/links` and extracting FastAPI `detail` validation/error messages cleanly.
- **Home form (`ShortenForm.tsx`):** Connected submit to `createShortLink`, added loading state (`Shortening...`), accessible error state, clickable generated `short_url` card (`BreakableUrl` + `wrap-anywhere`), and copy-to-clipboard button (`CopyIcon` / `CheckIcon` feedback).
- **Verified (2026-12-16):** `npm run lint`, `npx tsc --noEmit`, and `npm run build` (21 static routes) pass; live HTTP check verified `GET http://localhost:3000/` (`200`), CORS preflight (`OPTIONS /api/v1/links` -> `200`), `POST /api/v1/links` (`201`), and `GET /{short_code}` (`302`).

**Phase 2: Backend core & Docker PostgreSQL (2026-12-16, ADR-009):**
- **Docker PostgreSQL:** `docker-compose.yml` with `postgres:16-alpine`, persistent `postgres_data` volume, `pg_isready` healthcheck, and root `.env.example`.
- **FastAPI service (`backend/`):** Python 3.11 virtual environment (`backend/.venv`), `app/config.py`, `app/database.py` (SQLAlchemy 2.0 async engine + `asyncpg`), `app/models.py` (`Link`), `app/schemas.py`, `app/shortener.py`, `app/routes.py`, `main.py` with CORS, and `backend/.env.example`.
- **Alembic migration:** Async `alembic/env.py` and `0001_create_links_table.py` creating `links` (`id`, unique indexed `short_code`, `original_url`, `created_at`).
- **Core endpoints:** `GET /health` (`SELECT 1`), `POST /api/v1/links` (validates `http`/`https` URLs, generates 7-char Base62 short codes with `IntegrityError` retry, returns `201`), and `GET /{short_code}` (`302` redirect or `404` JSON error).
- **Verified (2026-12-16):** `ruff check .` passed, 17 `pytest` unit/API tests passed, `alembic upgrade head` applied `0001_create_links`, and live endpoints (`GET /health`, `POST /api/v1/links`, `GET /{short_code}`, `GET /missing99`, invalid URL `422`) verified against Docker PostgreSQL (`shrto9-postgres` on port `5434`).

**Foundation (2026-12-14):**
- Engineering constitution and documentation system (AGENTS.md, CLAUDE.md, docs/).
- Next.js 16.5.1 + TypeScript frontend in `frontend/` (ADR-002) with Tailwind CSS 4 (ADR-003).
- Application named SHRTO9, defined once in `frontend/src/config/site.ts` (ADR-004).

**Design system (2026-12-15):** "Mature Pastel Neo-Brutalism" look, with a light default and a dark theme. The navbar has a sun/moon button that switches between them (ADR-005). It replaced the earlier Settings (gear) menu at the owner's request.

**Design refresh (2026-12-15, ADR-007):** same colours and fonts, applied with a more modern look on every page.
- **Cards:** bold outlines, hard shadows and a hover lift.
- **Backdrops:** a faint line grid replaces the lavender header bands; rounded lavender panels replace full-width tinted sections.
- **Headings:** larger titles, pill-shaped eyebrows and a highlighter mark on key words. On page titles longer than three words, the highlighted words start on a line of their own (a `<br />` before them), like the home hero; titles of up to three words (Contact, FAQ and the legal pages) stay on one line. The lime mark covers the full height of the words, the same shape in both themes; in dark mode the text turns dark so it stays readable (the 404 digits work the same way).
- **Motion:** sections fade in on scroll.
- **Home features grid:** six equal cards in three columns. Each card has a tinted preview across its top and the text below. This replaced the earlier mixed-size tiles with a box inside each card, which the owner found cluttered.
- **Responsive consistency:**
  - Every section uses the same padding: 48, 56 or 64px at the top and bottom, by screen size. Before, spacing ranged from 16 to 112px, with extra wrappers on some pages.
  - Lavender panels share one padding size. Column gaps, card-grid gaps and heading-to-content gaps are the same everywhere.
  - Titles scale smoothly with screen width.
  - On a phone held sideways, the top padding and titles shrink and the navbar stops being sticky.
  - Checked on 15 routes at 375×812, 844×390, 768×1024, 1024×768 and 1440×900: no sideways scrolling, and one h1 per page.
- **Narrow-phone fixes:**
  - Short links in the example cards wrap after a "/" (`BreakableUrl`) instead of being cut off.
  - The DNS record and the Features "Track" stats become label/value rows below 640px.
  - The hero stat tiles fit at 320px.
  - The mobile menu is a single vertical list at every width (it used to be a 2×2 grid from 640px up).
  - Checked for overflowing text on 10–12 routes at widths from 320 to 1440px.
  - The hero stat tiles now size themselves to the card's own width (container queries): three tiles when there is room, rows when the card is very narrow.
  - Inline code no longer splits across lines ("Retry-" / "After").
  - A stricter check measures each piece of text against its box: no text crosses its box on 15 routes at 21 widths from 320 to 1440px.
- **Alignment:**
  - On tall screens, the log-in and sign-up forms are centered between the navbar and footer, instead of leaving a large gap below. Their titles use a smaller size of their own (28–44px), so "Create your account" stays on one line from 320px up.
  - The home Features header and the About "Why we exist" section now align their two columns at the top.
- **404 page:** centered between the navbar and footer. It shows a large "404" (96–192px) with the highlighter mark, then a smaller title, a short description and two buttons. It no longer uses PageHeader. The error page ("Something went wrong") is unchanged.
- **Width:** page content (and the navbar and footer) can be up to 80rem (1280px) wide, up from 72rem (1152px). It grows on big screens so the sides don't sit empty: 84rem (1344px) from 1536px and 92rem (1472px) from 1800px (`containerClass` in `components/ui/styles.ts`).
- **Smooth scrolling** (`components/layout/SmoothScroll.tsx`, rendered once in the root layout): mouse-wheel scrolling now eases to each new position on every page, with no extra library.
  - Touch, keyboard and scrollbar scrolling stay native.
  - Anchor links keep the existing CSS smooth scrolling.
  - Scroll areas inside the page (code blocks, the mobile menu) scroll on their own.
  - It turns off for visitors who ask for reduced motion.
  - The page's own scrollbar is hidden (`globals.css`); scroll areas inside the page keep theirs.
  - `data-scroll-behavior="smooth"` on `<html>` lets Next.js turn CSS smooth scrolling off during page changes. Before, a new page slowly scrolled up from the old position and stopped 70px short of the top.
- **Navigation:** in the desktop navbar, the current page and a hovered link get a lime underline, which replaced the outlined box. In the mobile menu, the current page gets a lavender fill, with no underline. Hovered links only darken their text, so the fill always marks the current page.

It was built on Home first and approved by the owner after two rounds of feedback (no blurred glows; no soft, flat cards), then rolled out through the shared components. Home now reuses the shared call to action, FAQ list and step list.
- Verified:
  - lint, `tsc --noEmit` and the build pass (21 static routes);
  - Playwright screenshots of every page type in light mode at 1280px, plus spot checks in dark mode and on mobile;
  - none of the 15 routes scrolls sideways at 390px, in either theme, and each has one h1.

**Phase 1: public website (2026-12-15).** Pages:
- **Home:** hero with the URL form, features, analytics showcase, custom domain, FAQ, and a call to action.
- **Features:** Create, Track, Manage and API groups.
  - The analytics copy covers clicks over time, popular times, referrers, location, language, device type, OS and browser.
  - Expiry options are listed: never, 90 days or a custom date.
- **How it works:** four steps, what happens when someone clicks, and what is recorded.
- **Plans:** placeholder prices. "Team members" was replaced with "API access".
- **API docs:** marked as a preview. Covers authentication, endpoints, create-link and statistics examples, the link object, errors and rate limits.
- **About us** and **Contact us:** the contact page has a form, tips, a short FAQ and a link to the full FAQ.
- **FAQ:** 15 questions in 5 groups.
- **Legal:** Privacy policy, Terms and conditions, Cookie policy and Acceptable use policy, each marked as a draft.
- **Log in** and **Sign up:** UI only, `noindex`.
- **Error pages:** a designed 404 page and an error page with "Try again".

Site-wide:
- **Navbar:** Features, Plans, About us and Contact us, plus Log in and Sign up. The full nav shows from 1024px; below that, the mobile menu holds the links.
  - How it works and API docs were taken out of the navbar at the owner's request. They are now in the footer and linked from related sections: home Features, and the API section of Features.
  - Verified: lint, build and `tsc` pass. At 1024px and 1280px the navbar shows 4 links with no overlap; at 390px the menu button shows. There is no horizontal overflow.
- **Footer:** Product, Company and Legal groups.
  - "Back to top" now scrolls to the top. It used to point at the sticky navbar's id, which the browser treated as already in view, so nothing happened.
  - Verified: on Features, the link scrolls from 3314px to 0, also on a second click.
- **Icons:** the browser tab icon (`app/icon.svg`) and the iPhone/iPad home-screen icon (`app/apple-icon.tsx`, a 180×180 PNG) both show the SHRTO9 logo mark. The template's Vercel `favicon.ico` was removed.
  - Verified: both are served and linked in `<head>`, and they render correctly in the browser, including at 16px.
- **`frontend/README.md`:** rewritten for this project (setup, scripts, configuration, folder guide).
- **SEO:** canonical URLs, Open Graph and Twitter tags on every page, a generated 1200×630 sharing image, `sitemap.xml` and `robots.txt`. The site URL comes from `NEXT_PUBLIC_SITE_URL`.
- **Forms:** a shared validation hook and accessible field components, used by Contact, Log in and Sign up.

**Verified (2026-12-15):**
- **Checks:** `npm run lint`, `npx tsc --noEmit` and `npm run build` pass. The build has 21 static routes, including the icons.
- **HTTP status:** with `next start`, every page returns 200 and an unknown path returns 404. `/sitemap.xml` (12 URLs), `/robots.txt` and `/opengraph-image` (PNG) are served.
- **Metadata:** every page has a canonical URL, `og:image` and `twitter:image`. `/login` has `noindex`.
- **Screenshots** (Playwright): Features and API docs (light, 1280px); Privacy (light); FAQ (dark); How it works (dark, mobile); 404 and the mobile menu (dark, 1024px).
- **390px:** none of the 14 pages or the 404 page scrolls sideways. Wide tables and code scroll inside their own boxes.
- **Sign up:** an empty submit shows 4 errors and focuses Name. A bad email focuses Email. A valid form shows "Creating accounts isn't available yet. Nothing was saved."
- **Log in:** an empty submit shows 2 errors and focuses Email. A valid form shows "Signing in isn't available yet. Nothing was sent."
- **Contact:** an empty submit shows 3 errors and focuses Name. (Since ADR-013 a valid form sends the message; see Recent Changes.)
- **Console:** no errors except the expected 404 for the test URL.

## 3. Work In Progress

- None. Phase 10 is complete; Phase 11 (deployment) starts when the owner directs it.

## 4. Pending Work

1. Commit the Phase 10 docs pass (step 10) when the owner says so; steps 1–9 are committed (`0af2d92`).
1. Owner: change `localhost` to `127.0.0.1` in `DATABASE_URL` and `TEST_DATABASE_URL` in `backend/.env` (each new connection currently waits about 2 seconds; the test suite takes about 10 minutes partly because of it), and start the backend with `python -m app.serve --reload` instead of `uvicorn main:app --reload` (trusted-proxy handling, JSON logs with request ids, no Uvicorn access log).
1. Dev database: at migration `0018` (rollups filled from its existing clicks; they matched, 41 clicks). Between the rollup code reaching the running dev server and that migration, a click on the dev server would have failed to save (logged, dev data only).
1. Owner: admin 2FA is off (`ADMIN_TWO_FACTOR_ENABLED` unset in `backend/.env`, so `false`). A `TOTP_ENCRYPTION_KEY` was added to `backend/.env` on 2026-12-19; unused while 2FA is off. To turn 2FA on later: back the key up apart from database backups, set `ADMIN_TWO_FACTOR_ENABLED=true`, restart, run `python -m app.cli issue-2fa-code <your email>` and set up 2FA in the panel.
1. QR codes: scan a downloaded code with a real Android and iPhone camera (only software decoders were used so far); customization (colours, logo, size) when the owner wants it (ADR-019).
1. Phase 11, branded domains (ADR-018):
   - HTTPS certificates through the chosen host (on-demand TLS can ask `/internal/domain-check`);
   - set `BRANDED_DOMAIN_TARGET` to the real CNAME target;
   - test real DNS verification with a domain the team owns.
1. Location database: set up on this machine (DB-IP Lite City, `backend/data/`); every other environment downloads its own (see README).
1. Phase 11: schedule `python -m app.cli purge-old-clicks` daily on the server (README); set `TRUSTED_PROXY_IPS` to the production proxy's address.
1. Grant the first real super admin on each environment with `python -m app.cli grant-super-admin <email>`.
2. Choose an email provider for contact message notifications (ADR-013).
3. Owner review of Phase 1 items: draft legal text and placeholder plans (prices, and features such as "API access" and branded domains listed as paid while every account has them).
4. Frontend component and browser test tools not yet chosen (pure helpers use `npm test`).

## 5. Known Issues and Bugs

- Click locations are unknown locally (every visit comes from `127.0.0.1`) and behind a reverse proxy until `TRUSTED_PROXY_IPS` names the production proxy (Phase 11); they are also unknown until a location database is configured (`GEOIP_DATABASE_PATH`).
- Old clicks are deleted only once `purge-old-clicks` is scheduled on the server (deployment, Phase 11); until then they are kept.
- Analytics: the overall view leaves out clicks of deleted links; locations show "Unknown" until a location database is configured; the 2-year limit is the same for every account (no plans yet); no caching. The account overview reads the account rollups; a single link's view counts its clicks live.
- Analytics at very high volume (synthetic data, 5,000,000 clicks, ADR-023 "Known limits"):
  - the two-year overview of an account with 3,400,000 clicks takes about 3.5 s (target was under 1 s); the 30-day overview 0.57 s;
  - subtracting deleted links' clicks can scan the whole `clicks` table (about 0.5 s per statement for 120,000 deleted-link clicks), and top links are still counted from `clicks` (0.6–0.8 s);
  - one link with 1,000,000 clicks takes 2–4 s over two years (single links don't use the rollups);
  - storage: the rollups took 2.0 GB next to 969 MB of clicks (synthetic data with random city/country pairs; real data not measured), up to seven value rows per click for accounts with few clicks a day;
  - migration `0018` and `rebuild-click-rollups` read every click: about 15 minutes for 5,000,000;
  - clicks inserted outside the click writer are not counted until `rebuild-click-rollups` runs;
  - Docker's default 64 MB `/dev/shm` is too small for parallel maintenance on large tables (set `shm_size` in production, Phase 11).
- Admin text search (users' emails, link codes and destinations) scans the table: about 0.4–0.5 s with 1,000,000 links. A `pg_trgm` index can be added when the panel needs it.
- Logs are JSON lines only when the backend is started with `python -m app.serve`; plain `uvicorn main:app` keeps Uvicorn's default logging and its access log (which includes query strings).
- A click whose background insert fails is lost (logged). iPads that send a desktop Safari user agent count as desktop.
- Branded domains (ADR-018):
  - no certificates or HTTPS until Phase 11;
  - the CNAME record is shown but not checked;
  - a verified domain is not re-checked later, so removing the TXT record doesn't unverify it;
  - `X-Forwarded-Host` is not read (Phase 11 proxy work);
  - the API also answers on branded hosts;
  - a link can't move to another domain after it is created;
  - a domain removed by an admin can't be restored from the panel (the owner can add it again; its deleted links stay deleted);
  - the 5-domain limit is the same for every account.
- Public API (ADR-020):
  - a key is shown only once; a lost key must be revoked and replaced.
- Real DNS verification can't be shown end to end locally without a domain the team controls; tests fake the lookup.
- Contact messages are only stored; nobody is notified by email yet. Admins read and handle them in the admin panel (ADR-014).
- The admin app copies about a dozen UI files from `frontend/` (ADR-014); changes to one copy must be made to the other by hand.
- Locally the admin panel and the customer site share the session cookie, so logging out of one logs out of the other.
- A deleted account's email can't be registered again (`409`); there is no purge job.
- The admin panel lists only live domains and keys; removed domains and revoked keys show only in the activity log.
- There is no "log out everywhere": a session on another device ends when it expires (60 minutes), at its own logout, or when the password changes.
- Rate limits reset after a PostgreSQL crash (the counters table is UNLOGGED, ADR-023). Fixed windows can let up to twice a limit through around a window edge. An owner signing in from a new browser while someone guesses their password can wait up to 15 minutes (or run `clear-login-limits`).
- Admin 2FA is switched off by default (owner decision): admin and super admin access then rests on the password alone, so a leaked admin password gives panel access. Failed-login limits, session revocation and the password-change requirement for new admins still apply.
- With 2FA on, someone who knows an admin's password can keep the account's 2FA failure window full; the admin then waits up to 15 minutes per window (changing the password ends that attacker's sessions). Accepted (ADR-023).
- Next keeps a left page's state for the way back (Cache Components). The 2FA pages clear their one-time values when left (checked in the browser); since step 8 every password form in both apps is cleared when hidden too (type-checked and linted, not yet checked in a browser).
- Security review findings left for Phase 11 (DEVELOPMENT_PLAN):
  - Unsafe defaults: `COOKIE_SECURE=false` and `ENABLE_API_DOCS=true`, and no check that `JWT_SECRET_KEY` is long or not the `.env.example` placeholder. Phase 11 production configuration: refuse to start with a short or placeholder secret.
  - `GET /internal/domain-check` is public (rate-limited), so it reveals whether a domain is a verified customer domain. Phase 11: reachable only from the proxy.
- Admin reads are not limited to `ADMIN_ORIGINS` (only writes are): a script running on a compromised customer site could still read admin data for a signed-in admin.
- The web apps have no automated UI tests; browser flows were checked with Playwright by hand.
- Sign-up returns `409` for an existing email (kept for a clear message; rate-limited).
- Links created before 2026-12-18 may point to destinations the new rules refuse (private addresses, other shorteners); they are not re-checked and keep working until an admin disables them.
- Deleted links are kept as rows (soft delete) with no purge job yet.
- Renaming an alias frees the old one; someone else can then claim it (the editor warns before saving).
- Integration tests need the `shrto9_test` database and `TEST_DATABASE_URL`; without them those 8 tests are skipped (see README).
- Production must set `COOKIE_SECURE=true` and `ENABLE_API_DOCS=false` in `backend/.env`.
- Local performance (one Uvicorn worker, before Phase 10): redirect p50 ~4 ms one at a time; ~350–400 redirects/s with 20–50 concurrent clients; link creation p50 ~12 ms; login ~60 ms (Argon2). Phase 10 figures (4 workers, 1,000,000 links): see Latest Verification and ADR-023.
- Locally on this machine, port `5432` was occupied by an unrelated container (`pms-db-1`), so local `.env` and `backend/.env` use `POSTGRES_PORT=5434` (`.env.example` keeps `5432`).
- Legal pages are drafts and need legal review before launch.
- Analytics figures and tables on the Home and Features pages are examples, labelled "Example data for illustration."
- `npm install` printed `ERESOLVE overriding peer dependency` warnings. Install and build succeeded, and `npm audit` reported 0 vulnerabilities.

## 6. Important Technical Context

- Backend: Python 3.11 (`backend/.venv`), FastAPI 0.168.1, Uvicorn 0.57.0, SQLAlchemy 2.1.10 (async), `asyncpg` 0.32.0, Alembic 1.20.1, `pydantic-settings`, `pwdlib[argon2]`, `PyJWT`, `pytest`, `ruff`; PostgreSQL 16 runs in Docker (`docker-compose.yml`).
- Frontend: Next.js 16.5.1, React 19.3.1, TypeScript 5 (strict), ESLint 10, Tailwind CSS 4.3.5, App Router, `src/` directory, npm.
- Tailwind runs through the `@tailwindcss/turbopack` loader in `next.config.ts`, not PostCSS. Plain CSS in `globals.css` must be inside `@layer base` or `@layer components`.
- This Next.js version may differ from older Next.js knowledge. Read `frontend/node_modules/next/dist/docs/` before writing Next.js code. Examples: `error.tsx` receives `retry`, not `reset`, and metadata objects merge shallowly. That is why every page uses `createPageMetadata`.
- `next.config.ts` enables `cacheComponents`, so `new Date()` cannot run during prerender. See `Footer.tsx`.
- `frontend/AGENTS.md` is generated by Next.js and re-added by `next dev`. Keep it.
- Root `.gitignore` ignores `.env`, `.env.*` (keeping `.env.example` files tracked), `backend/.venv/`, Python cache files, `node_modules`, and `.claude/*.local.json`. Other `.claude/` files remain tracked by git. `frontend/.gitignore` ignores `.env*` except `.env.example`.
- QR codes have not been scanned with a physical phone yet; decoders, camera-like damage tests and an independent encoder were used instead (ADR-019). OpenCV's classic QR detector misses a few valid symbols that zxing and OpenCV's ArUco detector read; phone cameras use other readers.
- A QR code for an expired or disabled link opens that link's status page until the link changes (the dialog says so).
- Frontend public config: `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_API_URL` in `frontend/src/config/site.ts` (see `frontend/.env.example`).

## 7. Recent Changes

| Date | Change | Verification |
|---|---|---|
| 2026-12-19 | Phase 10 step 10, docs pass; Phase 10 complete (ADR-023): technology guides brought up to date (`BACKEND.md` start command, routers, access dependencies, PostgreSQL rate limits, logging; `DATABASE.md` engine settings, migrations, rollups, backups, `/dev/shm`; `TESTING.md` conftest guards and deliberate breaks; `FRONTEND.md` exact npm versions; `LANGUAGE.md` format and `mypy`); README, `frontend/README.md` and `admin/README.md` status and `npm ci`; ARCHITECTURE status and technology table; older ADRs marked where ADR-023 replaced them; PROJECT_STATUS and DEVELOPMENT_PLAN show Phase 10 complete | Every relative link in the edited docs resolves; every file path named in the technology guides exists; the stated settings, versions, dependencies and commands checked against `config.py`, `.env.example`, the requirements files, `package.json`, `security.py`, `rate_limit.py` and `cli.py`. Docs only: no code changed, so the last code checks stand (`pytest` 527 passed) |
| 2026-12-19 | Phase 10 step 9, account rollups for the analytics overview (owner decision, ADR-023): migration `0018_account_click_rollups` (`account_click_times`, `account_click_values`), `app/tracking/rollups.py` (click writer and purge), `app/analytics/account_counts.py` (overview reads them), CLI `rebuild-click-rollups` (statement timeout off for its own transaction), seed script rebuilds them. Monthly totals built, measured and removed again (owner decision) | `pytest` 527 passed; `ruff`, `ruff format --check`, `mypy` clean; 8 deliberate breaks caught; `0018` up/down/up on `shrto9_test`, dev and test at `0018` with `alembic check` clean; benchmarks on `shrto9_bench` (dropped afterwards) |
| 2026-12-19 | Phase 10 step 9 (ADR-023): `scripts/seed_synthetic.py`, `scripts/bench_queries.py`, `scripts/db_backup.py`; migration `0017_link_list_indexes`; analytics in one pass (`GROUPING SETS`); JSON logs with request ids and a plain `500` for unexpected errors (`app/logging_config.py`, `main.py`, `app/serve.py`); `hide_parameters=True`; `LOG_LEVEL`, `LOG_FORMAT`; `backend/backups/` ignored by git; redirects measured again, no cache | `pytest` 499 passed; `ruff`, `ruff format --check`, `mypy` clean; 2 deliberate breaks caught; 0017 up/down/up on `shrto9_test`, `upgrade head` on dev, `alembic check` clean; backup and restore of the 1,000,000-link bench database; query and redirect benchmarks (below) |
| 2026-12-19 | Phase 10 step 8, review findings settled per the plan (ADR-023): admin writes only from `ADMIN_ORIGINS` (`get_admin_session_for_write`); every npm dependency pinned exactly in `frontend/` and `admin/`; JWT secret check and domain-check restriction moved to Phase 11 | `pytest` 493 passed (4 new); `ruff`, `mypy` clean; 2 deliberate breaks caught; `npm ci --dry-run`, `npm audit` (0) in both apps; both web apps `tsc`, `eslint`, `npm test` |
| 2026-12-19 | Phase 10 step 8, security review (ADR-023): `mypy` clean (35 errors fixed; `tests/` in its file list); destination hosts limited to plain host characters; IPv6 rate limits per /64; `/admin/password` rate-limited; the site's password change asks admins for 2FA (when on); 80-bit recovery codes; password forms cleared when their page is hidden (`useResetWhenHidden`) | `pytest` 489 passed; `ruff`, `mypy` clean; `pip-audit`, `npm audit` clean; 5 deliberate breaks caught; both web apps `tsc`, `eslint`, `npm test`, `next build` |
| 2026-12-19 | Phase 10 step 7, admin 2FA (ADR-023): migration `0016`, `app/two_factor.py`, `/api/v1/admin/two-factor/*`, 2FA in the admin dependencies, setup and recovery codes, CLI `generate-totp-key` / `issue-2fa-code` / `reset-2fa --all` / `rotate-totp-key`, panel pages `/two-factor`, `/two-factor/setup`, `/two-factor/recovery-codes`. Then switched off by default (owner decision): `ADMIN_TWO_FACTOR_ENABLED=false`, `two_factor_enabled` in `/admin/me`, 2FA endpoints and reset answer `404`, no setup code for new admins, panel hides 2FA links | `pytest` 478 passed; `ruff` clean; `mypy` 35 (all pre-existing); 28 deliberate breaks; admin `tsc`, `eslint`, `npm test`, `next build`; browser check with 2FA on (see Latest Verification) |
| 2026-12-18 | Domain-specific redirects (ADR-022): migration `0012_domain_redirects`; `PATCH /api/v1/domains/{id}`; root and not-found redirects on verified domains (`302`, `no-store`, no click); redirect form on each domain card; addresses in the admin domains card. API keys can call the alias availability check | 0012 up/down/up on `shrto9_test`, `upgrade head` on dev with rows compared, `alembic check` clean; `ruff check`, `ruff format --check`, `pytest` (331 passed, 14 new); three deliberate code breaks each caught; frontend `tsc`, `lint`, `npm test` (45, 5 new), `build`; admin `tsc`, `lint`, `npm test` (10), `build`; Playwright and `curl` check with a throwaway account (below) |
| 2026-12-18 | Admin domains and API keys, admin list filters, click retention (ADR-021): migration `0011_clicks_clicked_at`; `app/tracking/retention.py` and `purge-old-clicks`; four admin endpoints for an account's domains and keys with activity log entries; account page cards with Remove and Revoke; Users, Links, Messages and Activity filters and page in the URL; admin `npm test` | 0011 up/down/up on `shrto9_test`, `upgrade head` on dev with rows compared, `alembic check` clean; `ruff check`, `ruff format --check`, `pytest` (317 passed, 12 new); admin `tsc`, `lint`, `npm test` (10), `build`; purge dry run on dev (0 to delete); Playwright check on a throwaway database (below) |
| 2026-12-18 | Small fixes before Phase 10: migration `0010_users_email_unique` drops the duplicate unique constraint on `users.email` (the unique index stays; `alembic check` is clean); after revoking an API key or removing a domain, focus moves to the list heading (or the form heading when the list is empty) instead of the page body; the Links page keeps its filters, sort and page in the address bar (`lib/linkListParams.ts`), so a reload or a shared link shows the same list; duplicate known issues merged | 0010 up/down/up on `shrto9_test`, `upgrade head` on dev with rows compared, `alembic check` clean on both; `ruff check`, `ruff format --check`, `pytest` (305 passed); frontend `tsc`, `lint`, `npm test` (40, 7 new); Playwright check (below) |
| 2026-12-17 | Phase 9 public REST API (ADR-020): migration `0009_api_keys`; `app/api_keys/` (key generation and hashing, key authentication, per-key and per-IP limits, `/api/v1/api-keys`); keys on nine allow-listed routes, every other signed-in endpoint refuses `Authorization`; session JWT no longer accepted as Bearer; `POST /api/v1/account/password` with optional key revocation, and the same option on the admin password change; `/dashboard/api-keys`, Settings "Change password" card, `/api-docs` rewritten from the real API (`content/apiEndpoints.json`) | migrations up/down/up on `shrto9_test`, `upgrade head` on dev with rows compared; `ruff check`, `ruff format --check`, `pytest` (305 passed, 18 new); six deliberate code breaks each caught; frontend `tsc`, `lint`, `npm test` (33), `build`; admin `tsc`, `lint`, `build`; real `curl` and Playwright checks with throwaway accounts (below) |
| 2026-12-17 | Phase 8 QR codes (ADR-019): `uqr` dependency; `lib/qr.ts`, `lib/qrImage.ts`; `components/qr/` (QrCodeImage, QrCodeDialog, QrCodeButton); QR buttons on the link card, link table, Shorten card and home result; `DownloadIcon`; `ui/Dialog` close button closes the native dialog first (focus fix); disabled link cards keep "QR code" on one line | frontend `tsc`, `lint`, `npm test` (30, 12 new), `build` (27 routes); three mutations each failed tests; backend `pytest` (287 passed), `ruff check`, `ruff format --check`; admin `tsc`, `lint`, `build`; independent encoder and decoder checks and a Playwright walkthrough (below) |
| 2026-12-17 | Phase 7 branded domains (ADR-018): migration `0008_branded_domains` (`domains`, `links.domain_id`, codes unique per domain); `app/domains/` (domain checks, TXT verification with dnspython, list/add/verify/remove, `/internal/domain-check`); Host-based redirect routing (unknown hosts `404`); `domain_id` on link create and availability; branded `short_url` in every answer; `/dashboard/domains`; Domain menu in Customize; copy says two DNS records | 0008 up/down/up and a data-preservation check on `shrto9_test`, `upgrade head` on dev with rows compared; `ruff check`, `ruff format --check`, `pytest` (287 passed, 97 new); two mutations each failed their tests; frontend `tsc`, `lint`, `npm test` (18), `build` (27 routes); admin `tsc`, `lint`, `build`; Playwright check (below) |
| 2026-12-17 | Phase 6 analytics dashboard (ADR-017): `app/analytics/` with two owner-only endpoints; `/dashboard/analytics` with range filters, clicks chart, ranked lists, heatmap and top links; links to it from the dashboard menu, link cards and table; homepage no longer claims unique visitors; frontend `npm test` | `ruff`, `pytest` (190 passed, 26 new); changing the grouping to UTC on purpose made 3 time zone tests fail; frontend `tsc`, `lint`, `npm test` (13), `build` (26 routes); Playwright check (below) |
| 2026-12-17 | Phase 5 click tracking (ADR-016): migration `0007_clicks`; `app/tracking/` (parsers, optional location database, background recorder, counts); `click_count` in owner and admin link answers; counts on the dashboard card and table and the admin links list; DB-IP credit on the privacy page; `ua-parser` and `maxminddb` added | 0007 up/down/up on `shrto9_test`, `upgrade head` on dev; `ruff`, `pytest` (164 passed, 64 new); breaking the recorder on purpose made the matching tests fail; dev database had no clicks from the test run; frontend and admin `tsc`, `lint`, `build`; Playwright check (below) |
| 2026-12-17 | Security audit (ADR-015): sessions end when the password changes; migration `0006_audit_log_hardening` (TRUNCATE blocked, CLI entries allowed); CLI grants and revokes logged; row locks on every change; admin reply link encodes the sender's email; activity page shows CLI entries | 0006 up/down/up on `shrto9_test`, `upgrade head` on dev; `ruff`, `pytest` (100 passed, 8 new); each new regression test failed with its fix switched off; frontend and admin `tsc`, `lint`, `build`; Playwright walkthrough |
| 2026-12-17 | Admin and super admin panel (ADR-014): migration `0005_admin_roles` (roles, blocked/deleted accounts, disabled links, handled messages, append-only `admin_activity_logs`); `Origin` required on cookie writes; admin API under `/api/v1/admin`; owner CLI for super admin; redirect precedence with "disabled" and "owner unavailable" pages; customer dashboard shows "Disabled by moderator" and hides Edit; new `admin/` Next.js app (port 3001) | migration up/down/up on `shrto9_test`, `upgrade head` on dev; `ruff check`, `ruff format --check`, `pytest` (92 passed, 29 new); frontend `tsc`, `lint`, `build`; admin `tsc`, `lint`, `build`; Playwright walkthrough (below) |
| 2026-12-16 | Contact form sends messages (ADR-013): `POST /api/v1/contact` stores name, email, topic and message in the new `contact_messages` table (migration `0004_contact_messages`); no account needed; 5 messages per IP per hour; the form shows Sending..., clears on success, keeps the fields and shows the reason on failure | migration up/down/up on `shrto9_test`, then `upgrade head` on dev; `ruff check`, `ruff format --check`, `pytest` (63 passed, 3 new); `tsc`, `lint`, `build`; Playwright on `/contact`: empty submit (3 errors, focus Name), real send (201, row stored, fields cleared), mocked 429 (message shown, fields kept), no overflow at 320px; test row deleted |
| 2026-12-16 | Site-wide overflow fixes:<br>- `StatusPill` wraps long labels ("Expires within 24 hours").<br>- Link card header lets Copy link drop below a long alias; button icons never shrink.<br>- `DataTable` (cookies, API docs) and the plan comparison become stacked blocks on phones instead of sideways-scrolling tables.<br>- The home page analytics sample fits its card (flexible link column; Change and Status columns hide on narrow cards, with a status dot instead). | `tsc`, `lint`, `build`; Playwright sweep 1600→320px in 16px steps on all 17 pages (public pages signed in and out, dashboard with worst-case data: 50-character alias, 10 long tags, very long URL, every status, long name and email), plus the menu and edit dialog: no element outside its box at any width (code blocks scroll by design) |
| 2026-12-16 | Dashboard responsiveness: sidebar from 1280px (was 1024px) so the layout only changes one way while narrowing (table and cards no longer flip back and forth); links table slimmed to fit its 896px switch width (flexible truncated destination column, tighter padding, long tags cut with "…"), fixing cut-off dates; single-column grids in the Customize panel and link cards use `grid-cols-1` so inputs can't push out of their box | `tsc`, `lint`, `build`; Playwright sweep 1600→320px in 16px steps on Links, Overview, Settings, Shorten with Customize open and the edit dialog: no overflow at any width, layout changes in one direction only |
| 2026-12-16 | Dashboard on phones and tablets: a menu button with a drop-down panel (pages, account, Log out) replaces the chip row; narrow link lists show one `LinkCard` per link (lavender short-URL header with Copy link, labelled icon tiles for Destination, Status, Tags, Created, then Open/Edit/Delete), the wide table is its own `LinkTable`, both behind `LinkList`; in the table the short-link column keeps a 12rem minimum and long aliases wrap in the table instead of pushing the actions out of the card | `tsc`, `lint`, `build`; Playwright 390px (Overview, Links, menu open/navigate/Escape, no overflow, both themes), 1024px and 1440px table |
| 2026-12-16 | Custom date picker (`DateField`) replaces the native date input for a link's custom expiry date | `tsc`, `lint`, `build`; Playwright create form and edit dialog, keyboard, 1280px and 390px, both themes |
| 2026-12-16 | Dashboard redesign as an app: sidebar and top bar, one page each for Shorten, Overview, Links and Settings, account and Log out in the sidebar; site navbar/footer hidden on `/dashboard*`; `GET /api/v1/links/summary` and `status=expiring` | `ruff`, `pytest` (60 passed); `tsc`, `lint`, `build` (25 routes); Playwright at 1440px and 390px |
| 2026-12-16 | Phase 4 link management (ADR-012): aliases with availability check, rename, tags, server-side search/filter/sort/paging, edit, soft delete, account default and per-link expiry, `410` pages, PostgreSQL integration tests | migration up/down/up on `shrto9_test`; `ruff check`, `ruff format --check`, `pytest` (59 passed); `npm run lint`, `npx tsc --noEmit`, `npm run build`; Playwright E2E of every Phase 4 flow, 390px both themes |
| 2026-12-16 | Phase 1–3 audit fixes (ADR-011): dashboard `require_auth`, login/sign-up rate limits, constant-time login, `404` for foreign links, HTML 404 page for unknown short links, API and Next.js security headers, API docs toggle, self-link variants, localhost-only PostgreSQL | `ruff check`, `ruff format --check`, `pytest` (34 passed), `npm run lint`, `npx tsc --noEmit`, `npm run build`; live headers; Playwright expired-session flow; 404 page in browser |
| 2026-12-16 | Phase 3: HttpOnly JWT cookie auth + CSRF protection, Argon2 passwords, `users` table + `links.user_id` migration, anonymous rate limiting, `/login` & `/register` API wiring, navbar auth actions, and protected `/dashboard` (ADR-010) | `alembic upgrade head`, `ruff check .`, `pytest -v` (22 passed), `npm run lint`, `npx tsc --noEmit`, `npm run build` (22 routes), live cookie/CSRF/ownership round-trip against PostgreSQL |
| 2026-12-16 | Phase 2 Step 3: connected `ShortenForm` to `POST /api/v1/links` via `src/lib/links.ts`, added `NEXT_PUBLIC_API_URL` config and copy-to-clipboard result card | `npm run lint`, `npx tsc --noEmit`, `npm run build` (21 static routes), live `GET :3000`, CORS preflight, `POST /api/v1/links`, and `302` redirect |
| 2026-12-16 | Phase 2 Step 1 & Step 2: Docker PostgreSQL 16 + FastAPI backend (`backend/`), async SQLAlchemy 2.0 + `asyncpg`, Alembic `links` migration, URL validation, Base62 short codes, `POST /api/v1/links`, `GET /{short_code}` redirect, and tests (ADR-009) | `alembic upgrade head`, `ruff check .`, `pytest -v` (17 passed), and live `GET /health`, `POST /api/v1/links`, `GET /{short_code}` (302), `404`, `422` against PostgreSQL |
| 2026-12-16 | Migrated AI workflow configuration to Google Antigravity: consolidated reusable rules into `AGENTS.md`, added `.agents/skills/` (`session-start`, `verify-frontend`, `task-handoff`), added ADR-008, retained `CLAUDE.md`/`.claude/` | Secret scan of `.claude/` logs; YAML frontmatter & relative link checks; `git diff` review (no app code touched) |
| 2026-12-15 | Design refresh on every page (ADR-007): shared style helpers, restyled shared components, grid backdrops, inset panels, scroll reveal | lint, `tsc --noEmit`, build pass; Playwright screenshots and 390px overflow check on all routes, both themes |
| 2026-12-15 | Phase 1 completed: How it works, FAQ, API docs, 4 legal pages, Log in, Sign up, 404 and error pages; API added to Features, Home and Plans; Paused status and team members removed; SEO metadata, sharing image, sitemap and robots; shared form components; roadmap and ADR-006 | lint, `tsc --noEmit`, build pass; HTTP checks of all routes; Playwright layout, overflow and form checks |
| 2026-12-15 | Domain and Resources pages replaced by About us and Contact us | lint, build, `tsc --noEmit` pass; Playwright checks |
| 2026-12-15 | Features and Plans pages; shared page components and content files | lint, `tsc --noEmit`, build pass; Playwright checks |
| 2026-12-15 | Home page, navbar, footer, light/dark theme (ADR-005) | lint, `tsc --noEmit`, build pass; Playwright checks |
| 2026-12-14 | App named SHRTO9; Tailwind CSS; Next.js + TypeScript scaffold | lint, `tsc --noEmit`, build pass; `next start` → HTTP 200 |
| 2026-12-14 | Documentation system created and audited | Files read in full |

## 8. Latest Verification

2026-12-19 (Phase 10 step 10, docs pass):
- Docs only; no code, migration or configuration changed, so the step 9 code checks below still describe the code (`pytest` 527 passed; `ruff`, `mypy` clean).
- Checked: every relative Markdown link in README, `admin/README.md`, `frontend/README.md`, ARCHITECTURE, PROJECT_STATUS, DEVELOPMENT_PLAN, DECISIONS and the technology guides resolves; every file path named in the technology guides exists; `.env.example` lists every setting in `app/config.py`; versions match the requirements files and both `package.json` files; `get_current_user` refuses API keys and a password change ends older sessions (`cred` claim), as the guides now say; `npm ci --dry-run` passed in both web apps in step 8, so setup now says `npm ci`.
- Not checked: the docs were not read end to end by a second reviewer; older ADRs and Recent Changes rows are kept as written history (marked where ADR-023 replaced them).

2026-12-19 (Phase 10 step 9, account rollups; monthly totals removed):
- Backend `pytest`: 527 passed (9:46), including `tests/test_account_rollups.py`: the rollup overview equals the live count for 4 ranges × 5 time zones (UTC, +05:30, +05:45, New York across its daylight-saving change, +13:45) with a deleted link clicked before and after its deletion; the overview reads the rollups; anonymous links not counted; a rebuild matches the counts kept as clicks arrive; the rebuild switches the statement timeout off; the click writer and the purge keep the counts. `ruff check`, `ruff format --check` (103 files), `mypy` (80 files): clean.
- Deliberate breaks, each restored byte for byte, all caught: times not subtracting deleted links (21 failed); values not subtracting deleted links (17); ties ranked differently (16); the partial day at the end left out (11); one day too many read from the rollup (21); the purge not reducing the rollups (1); the click writer not counting (2); the rebuild keeping the statement timeout (1).
- Migrations: `0018` up, down, up on `shrto9_test`; the monthly `0019` was downgraded on dev and test and its file deleted; dev and test at `0018`, `alembic check` clean on both. Dev rollups equal its owned clicks (41).
- Benchmarks on `shrto9_bench` (20,000 users, 1,000,000 links, 5,000,000 clicks; 401 referrers, 2,003 cities), account with 3,400,000 clicks, medians: overview 2 years timeout to 3.5 s, 30 days 0.93 to 0.57 s. Rebuild 933 s; rollups 121 MB + 1.9 GB next to 969 MB of clicks. With monthly totals: 2.2 s, 1.4 GB more, 450 s backfill (removed). `shrto9_bench` dropped afterwards.
- Not measured: storage and speed on real (non-synthetic) data; the rebuild's effect on live click writes under traffic.

2026-12-19 (Phase 10 step 9):
- Backend `pytest`: 499 passed (new `tests/test_logging.py`: request id on every response, request line without the query string, unexpected error answered with a plain `500` and logged with its traceback, JSON and text formats, SQL parameters hidden). `ruff check`, `ruff format --check` (99 files), `mypy` (77 files): clean.
- Deliberate breaks, each restored byte for byte, both caught: the `X-Request-ID` header removed (2 tests failed); `hide_parameters` off (1 test failed).
- Migration `0017`: upgrade, downgrade, upgrade on `shrto9_test`; `upgrade head` on dev (`0016` to `0017`); `alembic check` clean on dev, test and the bench database.
- Synthetic data on `shrto9_bench` (20,000 users, 1,000,000 links, 5,000,000 clicks), medians before and after this step: owner link list 139 to 45 ms; owner deepest page 246 to 143 ms; owner search 224 to 140 ms; one link 30 days 407 to 143 ms; overview 30 days 6.0 to 0.93 s; one link 2 years 10.8 to 2.3 s; admin stats 692 to 346 ms; admin link list 447 to 69 ms; admin deepest page 623 to 317 ms; admin searches about 0.4–0.5 s. Still failing: the 2-year overview of the 3,400,000-click account (`503` at the 10-second statement timeout).
- Backup: 132 MB in 20 s; a wrong `--confirm` was refused; restore into a new database in 67 s with matching row counts (the UNLOGGED counters empty by design), the same 33 indexes, 2 triggers and 34 constraints, `alembic check` clean; a damaged file failed with the target unchanged; a second restore over the copy worked. The copy and the dump files were deleted.
- Redirects with the large database (4 workers, 8 client processes, 2,000 requests per level): p50 8.4 / 31.8 / 89.9 ms, p95 10.2 / 64.9 / 388 ms, 101 / 494 / 399 requests per second at 1 / 20 / 50 clients, no errors; the earlier small-database run was 8.2 / 33 / 93 ms. A first run with `auto_explain` still switched on for the bench database was slower (12 / 51 / 80 ms p50) and is not used.
- `shrto9_bench` dropped afterwards; the bench servers were stopped.
- Not checked: the JSON logs of the developer's running backend, which is started with plain `uvicorn main:app --reload` (see Pending Work).

2026-12-19 (Phase 10 step 8, review findings settled):
- Backend `pytest`: 493 passed. New `tests/test_admin_origins.py`: an admin write from the customer origin gets `403` and changes nothing while the panel origin works; a missing Origin gets `403`; customer writes and admin reads still work from the customer site; every non-GET `/api/v1/admin` route goes through `get_admin_session_for_write`.
- Deliberate breaks, each restored byte for byte, both caught: the origin check removed; one admin write dependency switched back to the plain session check.
- `ruff check`, `ruff format --check`, `mypy` (75 files): clean.
- `frontend/` and `admin/`: `package.json` and the lockfile root list exact versions (`uqr` and all dev dependencies, matching what was already installed); `npm ci --dry-run` passes, `npm audit` 0 vulnerabilities, `tsc --noEmit` and `eslint` clean, `npm test` 45 and 14 pass. `next build` not re-run (no web app code changed).
- Not checked in a browser: the running admin panel's writes with the new origin check.

2026-12-19 (Phase 10 step 8, security review):
- `pip-audit -r requirements-dev.txt --require-hashes`: no known vulnerabilities. `npm audit` in `admin/` and `frontend/`: 0 vulnerabilities.
- `mypy` (app, tests, `main.py`): no issues in 74 files, down from 35 errors. Fixes are annotations, casts and one test-only rename: SQLAlchemy 2.1 `Select[...]` forms, `CursorResult` for `rowcount`, `ApiKey.access` typed as its literal, and the settings' environment-only values. `ruff check`, `ruff format` clean.
- Backend `pytest`: 489 passed (new: rewritten-host refusals, IPv6 /64 counting, the admin password-change limit, admin 2FA on the site's password change, password-only admins still using it with 2FA off, the 80-bit recovery code format).
- Deliberate breaks, each restored byte for byte, all caught: host characters unchecked, IPv6 counted per address, admin password change unlimited, the site's password change skipping admin 2FA, 40-bit recovery codes.
- Admin and frontend: `tsc --noEmit`, `eslint`, `npm test` (14 and 45 pass), `next build` pass.
- Manual OWASP Top 10 review by a separate read-only reviewer (code, not docs): 0 high, 3 medium, 4 low. Fixed: rewritten hosts (medium), IPv6 rate limits (medium). Open, for the owner: a separate admin origin list (medium, defence in depth), unsafe defaults and the JWT secret check, the public domain check, `uqr` pinning (low; Known Issues). Registration revealing existing emails (low) was already a known, accepted trade-off. Checked and found sound: ownership checks on every id route, CSRF and Origin on every write, the API key path, sessions and JWT handling, SQL and LIKE escaping, XSS and redirect headers, mass assignment, login timing, error and log contents, security headers.
- Not checked in a browser: the password forms being cleared when hidden.

2026-12-19 (Phase 10 step 7, admin 2FA, switched off by default):
- Backend: `pytest` 478 passed (new: `test_two_factor.py`, `test_two_factor_off.py`; the suite runs with 2FA on, the off-mode module turns it off). A later type-only change (`create_admin`'s action list annotated) was rechecked with `test_two_factor*.py` and `test_admin_access.py`: 32 passed. `ruff check`, `ruff format --check` clean; `mypy` 35 errors, all pre-existing (21 in `app/`, 14 in older tests).
- Test fixes found on the way: the API-key route walk now includes `get_current_session`; concurrency-test admins get 2FA, and its committed-database cleanup deletes `revoked_sessions` rows (they had leaked into `shrto9_test` and broken `test_session_revocation.py`); an autouse fixture freezes the rate-limit clock per test, so a fixed window ending mid-test can no longer fail the domain certificate test by chance.
- Deliberate breaks, each restored byte for byte:
  - 18 against 2FA on: 16 caught at first. "Reset keeps the recovery codes" was missed because the test had no codes to lose; the test now makes some first, and the break is caught. The other miss was an equivalent change in dead code (`carried_mfa`), which was removed.
  - 9 against the off switch: 2FA still required when off, never required, 2FA routes open when off, reset route without the switch, setup code issued when off, CLI issuing codes when off, `/admin/me` state or flag ignoring the switch, encryption key required when off. All caught.
- Admin panel: `tsc --noEmit`, `eslint`, `npm test` (14/14, including `authSteps`), `next build` pass.
- Browser check with 2FA on, against a throwaway `shrto9_e2e` database, backend on `:8001` and a production build on `:3002` (all removed afterwards; the admin app was rebuilt with the default settings): super admin setup with a wrong and then the right setup code; the QR code decoded with OpenCV to the expected `otpauth://` address; wrong and right app codes; recovery codes shown once; creating an admin shows the temporary password and setup code; "New 2FA setup code"; log out and back in leads to `/two-factor`, other pages bounce back, a recovery code opens the panel; activity log labels; replacing recovery codes; a new admin's password change then setup, with a reset setup code refused; a reset mid-session leaves no old key, codes or typed passwords in the page. Console errors only from the deliberate wrong inputs.
- Not checked in a browser: the panel with 2FA switched off (covered by the backend tests and type checks only).

2026-12-18 (Phase 10 steps 4–5):
- Backend: `pytest` 441 passed (new: 13 rate limit tests in `test_rate_limits.py`, 60 abuse and blocked-domain tests in `test_abuse.py`); `ruff check`, `ruff format --check` clean; `mypy` 35 errors, none in new code (21 in `app/` as before, 14 in older test files; all fixed in the security review).
- Migrations `0013` and `0014` on `shrto9_test`: upgrade, downgrade, upgrade, `alembic check` clean; `rate_limit_counters` confirmed UNLOGGED. Dev database upgraded to `0014`; row counts and highest ids identical before and after.
- 22 deliberate breaks, each restored byte for byte and each caught: off-by-one in counting and in the full check, no commit per count, account-wide limit skipped for everyone or never recorded, account+IP counter ignoring the IP, device cookie unexpiring or unsigned, raw keys in counter names, no cleanup, link limit not enforced, `clear-login-limits` leaving IP counters, IPv4 spellings / NAT64 / mapped IPv4 ignored, blocked subdomains allowed, branded domains allowed, exact-match shorteners, local names allowed, unchanged destinations re-checked, destination edits and domain redirects unchecked. The mapped-IPv4 break first went unnoticed (Python already sees private ranges inside mapped addresses); `::ffff:224.0.0.1` and `::ffff:100.64.0.1` were added, which only that check refuses.
- Admin panel: `tsc --noEmit`, `eslint`, `npm test` (10/10), `next build` pass. Browser check against a throwaway database and backend (dropped afterwards): empty-form errors with focus, a URL with a path refused, `Spam-Site.com.` saved as `spam-site.com`, duplicate (`That domain is already blocked.`), search kept in the address bar, unblock with cancel and confirm, three activity log entries; desktop and 390 px layouts. Through the API on the same backend: a subdomain of the blocked domain, `127.1` and `bit.ly` refused (`422`), a look-alike domain allowed.

2026-12-18 (Phase 10 steps 1–3):
- `pip-audit -r requirements-dev.txt --require-hashes`: no known vulnerabilities. `npm audit` in `frontend/` and `admin/`: 0 vulnerabilities. Both requirements files install with `pip install --dry-run --ignore-installed --require-hashes`.
- Backend: `ruff check`, `ruff format --check`, `pytest` (all passed; new: pool regression test, 6 click writer tests, 30 client IP tests), `mypy` (21 errors, all pre-existing).
- Deliberate breaks, each restored byte for byte: the default session scope on redirects (1 test failed); batching off, the delay and the pending limit (each caught); reading `X-Forwarded-For` left to right, trusting any peer, skipping malformed entries, Uvicorn proxy headers on, allowing `/0` ranges (each caught).
- Redirect benchmark on `shrto9_bench` (Windows laptop, 6 logical CPUs, PostgreSQL in Docker Desktop; 1,000 links; the server, 8 client processes and Docker on the same machine):

| Server | Clients | p50 ms | p95 ms | p99 ms | req/s | Errors |
|---|---|---|---|---|---|---|
| Before, 1 worker | 5 (warm-up) | | | | | pool exhausted, 30 s timeouts |
| Deadlock fixed, 1 worker | 1 / 20 / 50 | 10.7 / 98.8 / 437 | 13.1 / 557 / 1,697 | 16.9 / 1,017 / 2,830 | 90 / 106 / 76 | 0 |
| No pre-ping, 4 workers, `127.0.0.1` | 1 / 20 / 50 | 8.5 / 50.5 / 123 | 10.4 / 233 / 324 | 13.2 / 286 / 489 | 113 / 230 / 320 | 0 |
| Plus click batches, 4 workers | 1 / 20 / 50 | 8.2 / 33 / 93 | 10 / 64 / 428 | 12 / 182 / 540 | 118 / 469 / 357 | 0 (two runs) |

  - One earlier batched run had 6 client errors at 20 clients that did not repeat in the next two runs; their kind was not recorded then (the script now reports error kinds).
  - A database round trip to Docker Desktop takes about 0.75 ms. With no database work at all, one client process reaches only 95–225 requests per second, which is why the script uses several.
  - At 50 clients with batching the database had at most 26–29 busy connections (57 before). The p95 target (50 ms at 50 clients) is not met on this machine; it is re-measured on the production system before any cache is added.
- The `shrto9_bench` database is kept for the second measurement at the end of Phase 10, then dropped. The development database was not touched.

2026-12-18 (domain-specific redirects, alias check for keys), with the backend, frontend (:3000) and admin (:3001) dev servers running:
- Migration `0012`: upgrade, downgrade and upgrade again on `shrto9_test`; `upgrade head` on dev with every table's count and highest id identical before and after; `alembic check` clean on both.
- Backend: `ruff check`, `ruff format --check`, `pytest` (331 passed, 14 new).
- Deliberate breaks, each restored byte for byte afterwards: removing the same-domain check failed 3 tests; letting pending domains redirect failed 1; ignoring the not-found redirect failed 1.
- Frontend: `tsc --noEmit`, `npm run lint`, `npm test` (45 passed), `npm run build`. The running `/api-docs` lists `/api/v1/links/availability`.
- Admin: `tsc --noEmit`, `npm run lint`, `npm test` (10 passed), `npm run build`. The redirect lines on the admin domains card were not checked in a browser (covered by the API test and the type check).
- Playwright with a throwaway account and domain `go.redirect-e2e-check.com`:
  - while pending, the form showed "They start working once the domain is verified.";
  - an address without `http://` or `https://` and an address on the same domain each showed their message, with `aria-invalid` on the field;
  - a valid save sent one `PATCH`, trimmed the values and kept them after a reload;
  - after marking only that domain verified in SQL, `curl` with its `Host` header: `/` and an unknown code each answered `302` to the chosen address with `no-store`; the default host still answered `404`;
  - an unchanged form sent no request; clearing the root address saved, kept focus on "Save redirects", and `/` answered `404` again;
  - no overflow at 390px; console showed only the expected `401` on `/auth/me`.
- No click was recorded (8 before and after). The throwaway account and its domain were deleted; every dev table's count and highest id matched the starting point.

2026-12-18 (Step 0 before Phase 10):
- Git: the eight agent hook logs (`**/.claude/agent-metrics.jsonl`, `.claude/command-history.log`) are ignored and removed from the index (local files kept). Every committed version of them was scanned for credentials, database URLs, API keys, tokens and private keys: no matches, so history needs no rewrite.
- Admin account page: the link status filter and page are in the address (`/users/{id}?links=deleted&page=2`). Admin `tsc`, `lint`, `npm test` (10), `build`.
- Playwright on a throwaway database (`shrto9_e2e`, dropped afterwards; dev untouched): page 2 wrote `?page=2` and survived a reload (`21–26 of 26`); `?links=deleted` showed only the 2 deleted links and survived a reload; `?links=bogus&page=9` became `?page=2`; choosing "Deleted" in the menu wrote `?links=deleted` and went back to page 1; a real purge logged "Deleted old clicks from before 2024-12-18 · 1 click deleted".

2026-12-18 (admin domains and keys, admin list filters, click retention):
- Migration `0011`: upgrade, downgrade and upgrade again on `shrto9_test`; `upgrade head` on dev with every table's count and highest id identical before and after; `alembic check` clean.
- Backend: `ruff check`, `ruff format --check`, `pytest` (317 passed, 12 new).
- Admin: `tsc --noEmit`, `npm run lint`, `npm test` (10 passed), `npm run build`.
- `purge-old-clicks --dry-run` on dev: 0 clicks to delete, nothing changed (the dev clicks are recent).
- Because the activity log can't be deleted from, the browser check ran on a throwaway database (`shrto9_e2e`, a second backend on :8001 and an admin build on :3002), dropped afterwards; the dev database was not touched:
  - an account's page listed 2 domains (verified with 2 links, pending) and 2 keys (prefix only); revoking a key and removing the verified domain showed the dialogs ("its 2 short links are deleted"), updated the cards and link tiles, and logged "Revoked API key Zapier sync (shrto9_…)" and "Removed domain … 2 links deleted";
  - `/activity?action=domain.remove` opened filtered; `/users?role=admin&sort=email` survived a reload; `/users?state=bogus&role=nope&page=5` opened the full list with the address cleaned to `/users`; typing a search wrote `?q=`; `/links?status=deleted` and `/messages?state=handled` opened filtered, and the default `state=open` was left out of the address;
  - `purge-old-clicks` deleted only the 800-day-old of two clicks and logged one entry ("Deleted old clicks Clicks before … · 1 click deleted"); the label was then shortened to "from before <date>" (rechecked in the browser in Step 0 below);
  - cards checked at 390px and 1440px.

2026-12-18 (small fixes before Phase 10), with the backend, frontend (:3000) and admin (:3001) dev servers running:
- Migration `0010`: upgrade, downgrade to `0009` and upgrade again on `shrto9_test`; `upgrade head` on dev with every table's count and highest id identical before and after. `alembic check` reports no differences on either database, and `users.email` keeps its unique index `ix_users_email`.
- Backend: `ruff check`, `ruff format --check`, `pytest` (305 passed).
- Frontend: `tsc --noEmit`, `npm run lint`, `npm test` (40 passed, 7 new for `lib/linkListParams.ts`).
- Playwright with a throwaway account (23 links, 2 API keys, 1 pending domain; deleted afterwards):
  - `/dashboard/links?tag=focus&sort=oldest` opened filtered and sorted, and kept it after a reload;
  - Next page gave `?page=2`, which a reload kept (`21–23 of 23`);
  - invalid values (`status=bogus`, `sort=x`, `page=-4`, a 70-character tag) opened the unfiltered list and the address was cleaned to `/dashboard/links`;
  - the top bar search wrote `?q=page-1`, and after a reload the search box still held it;
  - the Overview "Active" card opened `/dashboard/links?status=active`; other dashboard pages got no query;
  - revoking one of two keys moved focus to "Your API keys (1 of 10)", revoking the last to "Create an API key"; removing the only domain moved focus to "Add a domain", and Tab then reached the domain field.

2026-12-17 (Phase 9), with the backend, frontend (:3000) and admin (:3001) dev servers running:
- Migrations: `0009` upgrade, downgrade to `0008` and upgrade again on `shrto9_test`; `upgrade head` on dev with every table's count and highest id compared before and after.
- Backend: `ruff check`, `ruff format --check`, `pytest` (305 passed, 18 new).
- Frontend: `tsc --noEmit`, `npm run lint`, `npm test` (33 passed), `npm run build`. Admin: `tsc --noEmit`, `npm run lint`, `npm run build`.
- Six deliberate code breaks were each caught by the tests, and the files were restored byte for byte: read keys allowed to write, revoked keys accepted, session-only endpoints accepting `Authorization`, blocked accounts' keys accepted, `revoke_api_keys` ignored, and the per-key limit never refusing.
- Real `curl` against :8000 with a throwaway account (deleted afterwards, with its links):
  - key creation (`201`, `Cache-Control: no-store`), wrong password `400`, the list never shows a secret;
  - management without CSRF or with a foreign `Origin` `403`, with a key `401`;
  - every documented endpoint with a full key (`200`/`201`/`204`), with `X-RateLimit-*` headers;
  - `409`, `422`, `404`, unknown and malformed keys `401` with `WWW-Authenticate: Bearer`, a session JWT as Bearer `401`, keys on `/auth/me`, `/links/summary`, domain create and password change `401`;
  - a read key: `GET` `200`, `POST`/`PATCH`/`DELETE` `403`, link unchanged;
  - a revoked key `401` at once; a password change kept the key, the change with revoke returned `{"revoked_api_keys":1}` and the key then got `401`;
  - the 61st request in a minute `429` with `Retry-After`, the 31st failed attempt from one IP `429`;
  - no key appeared in any response body or header except the one-time creation answer.
- Playwright with a throwaway account (deleted afterwards): API keys page empty state, wrong password, the key shown once and copied exactly, gone from the page, storage and cookies after closing and after reload; revoke dialog; Settings password change with and without revoke; `/api-docs` with nine endpoints; no overflow at 390px; dark mode.
- The dev database's counts were checked after each run and matched the starting figures.

2026-12-17 (Phase 8), with the backend, frontend (:3000) and admin (:3001) dev servers running:
- Standard check (scratch tools only, not in the repo): 34 codes from 14 to 2,331 characters (versions 1–13, 19, 29 and 40) were compared module by module with `segno` at the same version, level and mask, and all were identical.
  - segno 1.6.6 adds a whole extra `0x00` byte when the data already ends on a byte boundary, while ISO/IEC 18004 7.4.10 adds pad bits only when it does not. `uqr` follows the standard. The comparison used segno with the standard rule; the raw codewords were read out of both grids to confirm this was the only difference.
  - Version choice matched segno's at every capacity boundary (e.g. 26 → v2, 27 → v3, 331 → v13, 332 → v14); 2,332 characters is refused with "This link is too long for a QR code.".
  - Every SVG held the same grid with a 4-module quiet zone. Every PNG, drawn like the app, decoded to the exact text with zxing-cpp (level M, right version) and with OpenCV (one symbol only with OpenCV's ArUco detector; its classic detector misses it at every scale).
  - Camera-like damage on codes up to version 13 (160 px, blur, 23° rotation, low contrast, perspective, JPEG quality 35 at 400 px): 185 of 186 decoded; the miss was a 331-character code at 160 px (about 2 px per module).
- Playwright with a throwaway account (two verified domains inserted for it only, one with a 253-character host; one link marked expired and one disabled in the database):
  - Downloads from the home page result (anonymous), the link table (default, branded `go.example.com`, the longest branded link at 312 characters, expired, disabled), the link card at 360 px and the Shorten card: 8 PNG and 6 SVG downloads. Each PNG was square, 999–1001 px. Every file decoded to the exact `short_url` with zxing at level M, and with OpenCV. Four of the SVGs (home, branded, expired, longest), rendered by the browser at 250 and 600 px, decoded too (the 600 px render of the longest only with OpenCV's ArUco detector), and so did the dialog previews in screenshots.
  - The URL shown in the dialog equalled the API's `short_url`. Expired and disabled links showed their notes; active links none.
  - Cleanup: every PNG canvas was 0 x 0 after download; both object URLs were revoked after 10 seconds; no `<dialog>` stayed in the page after closing. The close button first left focus on `<body>`; after the `ui/Dialog` fix, both Esc and the close button return focus to the QR button. Edit, Delete and Remove domain dialogs still close both ways and return focus.
  - Layout in light and dark at 320, 360, 390, 895, 896 and 1024 px, and the table at its narrowest (948 px): no sideways scrolling, no clipped buttons. At 320 px the disabled link's card wrapped "QR code" onto two lines; fixed, then all buttons were single-line at 320, 390 and 600 px.
  - Console: only the expected `401` before login and `403` from a test request sent without a CSRF token.
- Mutation checks: halving the quiet zone failed 3 tests; shortening path runs failed 1; rounding the PNG scale up failed 1. `lib/qr.ts` was restored and compared byte for byte.
- The owner's dev data changed during the session (2 anonymous links, 2 clicks and an unverified domain, made from the app between 11:40 and 11:42 UTC) and was left alone. Afterwards the throwaway account, its 6 links, its 2 domains and the 2 anonymous test links were deleted; counts and highest ids matched the session's starting point (27 links, 7 clicks, 3 users, 1 domain). No test redirected any link, so no clicks were recorded.

2026-12-17 (Phase 7), with the backend, frontend (:3000) and admin (:3001) dev servers running:
- Migration data check on `shrto9_test`: downgrade to `0007` and insert 3 links (tags, an expiry, a deleted one) and 2 clicks. After `upgrade head` the rows were identical, with `domain_id` NULL, and a second default-domain link with the same code was rejected. Rows deleted afterwards.
- Dev database migrated; links, clicks and users compared before and after: identical.
- A throwaway account on `/dashboard/domains`:
  - The empty state showed first.
  - Inline errors for a path, `localhost` and a `.local` name; adding the same domain twice gave `409`.
  - Added `https://GO.Example.com/`, stored as `go.example.com`, with both records shown.
  - The first "Check now" said DNS was unreachable (a slow first answer from the local router). The next two said the TXT record wasn't found, in about 0.1 s.
- The domain was then marked verified in the database, for that account only.
- Shorten page:
  - The Domain menu appeared.
  - The alias `p7-launch` was free on the domain. After the link was created as `https://go.example.com/p7-launch`, the same alias showed as free on the default domain and taken on the branded one.
  - The menu reset to the default domain after creating.
- curl:
  - `Host: go.example.com` gave `302` to the destination, as did `GO.EXAMPLE.COM:443`.
  - The same code on `localhost` gave `404`, and `evil.example.org` gave `404`.
  - `/internal/domain-check` answered `200`.
- Removal through the dialog ("Its 1 short link stops working right away and is deleted."):
  - `204`, then `404` on the branded host and from the certificate check.
  - The link was soft-deleted and its 2 clicks kept.
- Narrow (530px) light and 1366px dark screenshots looked right. Console: only the expected `401` before login and the `409`.
- Mutation checks:
  - Letting unknown hosts fall back to default links failed `test_unknown_and_unverified_hosts_answer_404`.
  - Treating removed domains as live failed 5 removal and certificate tests.
  - Both changes were reverted and the files compared byte for byte.
- Two early curl redirects to a dev link recorded 2 `curl` clicks on the owner's link; those 2 rows were deleted. Afterwards the throwaway account, its domain, link and clicks were deleted too. The dev database is back to 25 links, 5 clicks, 3 users and 0 domains.

2026-12-17 (Phase 6), with the backend and frontend (:3000) dev servers running and a throwaway account with 3 links and 420 inserted clicks plus 2 real redirects:
- All links, last 30 days in the browser's zone (Asia/Calcutta): 59 clicks, the same as an independent count at +05:30; a custom 1–17 Dec range: 24 (independent count 24); 2 years by month: 422 clicks over 25 bars.
- Hover tooltips and keyboard read-outs on the chart and heatmap; table views; the invalid range message; a link's view (282 = 280 + 2 redirects) without top links; "not found" for an unknown and a malformed id; the no-clicks state for a link without clicks.
- The table icon, table click count and card click count open the right link's analytics.
- 390px without sideways scrolling; dark theme; clearing the cookies and changing the range returned to `/login` with "Your session expired."
- Home and Features pages contain no "unique". Console: only the expected `401` before login and the intentional `404`s.
- The throwaway account, links and clicks were deleted afterwards.

2026-12-17 (Phase 5), with the backend, frontend (:3000) and admin (:3001) dev servers running:
- A throwaway account created a link; opening its short URL twice in the browser redirected both times and stored two rows (`desktop`, `Windows`, `Chrome`, `en-US`, no referrer, no location since the visit came from localhost).
- `/dashboard/links` showed "2 clicks" in the table at 1280px and in the card at 390px; the admin links list showed "2 clicks" for the link (temporary admin account).
- `/privacy` shows "Approximate location uses IP Geolocation by DB-IP." linking to db-ip.com.
- Backend: `pytest` 164 passed; `ruff check` and `ruff format --check` clean; `alembic current` is `0007_clicks (head)` on dev and test databases.
- The throwaway accounts, link and clicks were deleted afterwards; the dev database has no clicks.

2026-12-17 (security audit), with the backend, frontend (:3000) and admin (:3001) dev servers running:
- An admin created in the panel signed in with the temporary password from two browsers and changed it in one. The other session then got `401` and went back to `/login`; the one that changed it kept working.
- Blocking a customer from the admin panel answered `403` on their next request and sent their dashboard to `/login`.
- A contact message from `wt-visitor@example.com?bcc=...` gave a reply link with the whole address encoded (no extra recipient).
- The CLI grant showed in the activity log as "Granted super admin ... by the owner's server command".
- Walkthrough accounts, links, message and log rows were deleted afterwards.

2026-12-17 (admin panel), with the backend, frontend (:3000) and admin (`next start`, :3001) running:
- Non-admin login on the panel: "This account has no admin access." and the session is ended.
- Super admin: overview counts; users search; block (link redirect becomes `410` "This short link is unavailable", links show "Owner unavailable"); unblock; disable a link (`410` "This short link has been disabled"; other links still `302`); promote a user; create an admin (temporary password dialog with Copy); mark a message handled; activity log lists every action.
- New admin: temporary password forces `/change-password`, other pages redirect back and the API answers `403 Password change required.`; after the change the panel opens without the Super admin page, and admin rows have no actions.
- Customer dashboard: the disabled link shows "Disabled by moderator" without an Edit button.
- 390px in dark theme: no sideways scroll on Links; phone menu works.
- Found and fixed during the walkthrough, each with a regression assertion: newest accounts on the overview showed 0 links; an admin disable made the owner's dashboard say "Edited".
- Walkthrough accounts, links, message and their log rows were deleted afterwards; the dev database's remaining accounts all have the `user` role.

2026-12-16 (Phase 4): see the "Verified" list under Phase 4 in §2.

2026-12-16 (Phase 3):
- **Backend:** `alembic upgrade head` (`0002_users_and_owner`), `ruff check .` (0 errors), `pytest -v` (22 passed across `test_auth.py` and `test_links.py`).
- **Frontend:** `npm run lint` passed, `npx tsc --noEmit` passed, `npm run build` passed (22 static routes including `/dashboard`).
- **Live E2E HTTP check:** Verified `/`, `/login`, `/register`, `/dashboard` (`200`), CORS preflight with `Access-Control-Allow-Credentials: true`, `POST /api/v1/auth/register` (`201`), CSRF-checked `POST /api/v1/links` (`201`, `user_id` set), `GET /api/v1/links` (`200`), `GET /api/v1/links/{id}` (`200`), `POST /api/v1/auth/logout` (`200`), `GET /api/v1/auth/me` after logout (`401`), and `POST /api/v1/auth/login` (`200`). Test user and link removed from PostgreSQL afterwards.
- Chrome DevTools visual check did not run (`DevToolsActivePort` unavailable); manual browser test of `/login`, `/register`, and `/dashboard` recommended.

2026-12-16, in `backend/` (Phase 2 Step 2):
- `docker-compose ps`: `shrto9-postgres` (`postgres:16-alpine`) `Up (healthy)` on port `5434`.
- `alembic upgrade head`: applied `0001_create_links`.
- `ruff check .`: passed (0 errors).
- `pytest -v`: 17 passed (isolated unit + ASGI API tests).
- Live HTTP checks against `uvicorn main:app` + PostgreSQL: `GET /health` (`200`), `POST /api/v1/links` (`201`), `GET /{short_code}` (`302`), `GET /missing99` (`404`), invalid URL (`422`). Test row removed afterwards.

2026-12-15, in `frontend/`, after the final frontend changes:
- `npm run lint`: passed.
- `npx tsc --noEmit`: passed.
- `npm run build`: passed, with 21 static routes.
- `next start` on port 3123: all routes checked as in §2. The server was stopped afterwards.
- No automated tests exist yet (no testing tool chosen).

## 9. Next Recommended Task

Commit the Phase 10 docs pass when the owner says so. Then Phase 11 (deployment and testing), when the owner directs it: choose the host, production settings and secrets, HTTPS for branded domains, the purge schedule, and measuring on the production system. Scan a downloaded QR code with a real phone when convenient. HTTPS for branded domains waits for Phase 11.

## 10. Instructions for Continuing

Before continuing:
1. Read AGENTS.md (and run `.agents/skills/session-start/SKILL.md`, or read `CLAUDE.md` if using Claude Code).
2. Read ARCHITECTURE.md.
3. Read DEVELOPMENT_PLAN.md.
4. Inspect the actual codebase.
5. Verify the current implementation state.
6. Continue from the existing project rather than rebuilding it.

IMPORTANT:
- Update this file after every significant milestone.
- Keep it concise but informative.
- Never claim something is completed without checking.
- Remove outdated progress information.
- Record important blockers and unfinished work.
