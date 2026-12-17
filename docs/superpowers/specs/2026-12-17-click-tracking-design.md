# Phase 5: Short URL Tracking Foundation — Design

**Status:** Approved by the owner on 2026-12-17. Implemented on 2026-12-17 (plan: `docs/superpowers/plans/2026-12-17-click-tracking.md`).

**Goal:** every short link records the information Phase 6 (analytics dashboard) needs, without slowing or breaking redirects and without identifying individual visitors.

**Source:** the project document, Phase 5: record total clicks and timestamps, referrer, approximate geography, device language, device type, operating system and browser; collect what is needed for popular days and times; handle missing information gracefully.

## Constraints already promised on the site

- Privacy page: location is "country or city, worked out from the IP address"; IP addresses are not shown to link owners; "the analytics never identify an individual visitor"; click data is "kept for up to 2 years".
- Cookies page: "Opening a short link does not set a cookie."
- How it works and Features pages list the same fields: date and time, referring website, approximate location (country and city), device language, device type, operating system and browser.

The design follows from these: no cookie on redirects, no stored IP, total clicks only (no unique visitors), city-level location.

## Scope

In scope:

- A `clicks` table and migration `0007_clicks`.
- Recording a click on every successful redirect (302), in a background task after the response.
- Referrer host, country and city, language, device type, operating system and browser, each optional.
- Ignoring known bots and link-preview fetchers.
- Total click counts: on the owner's links (dashboard list and link API) and on the admin links list.
- A privacy page attribution line for the location data.

Out of scope (later phases):

- Charts, per-link analytics screens, date filters, popular day and time views (Phase 6).
- Statistics through the public API (Phase 9).
- Deleting click data older than 2 years, Redis, queues, counter caches, trusted proxy headers (Phase 10/11).
- Unique visitors (would need a cookie or a stored IP).

## Data model

Table `clicks`:

| Column | Type | Notes |
|---|---|---|
| `id` | `BIGINT` auto-increment, PK | Same as the other tables. |
| `link_id` | `BIGINT` FK → `links.id`, `ON DELETE CASCADE`, not null | Links are soft-deleted, so the cascade only matters for manual cleanup. |
| `clicked_at` | `TIMESTAMPTZ`, not null, default `now()` | UTC. Popular days and hours are derived from it in Phase 6, in the viewer's time zone. |
| `referrer_host` | `VARCHAR(255)`, nullable | Lowercased host of the `Referer` header, without `www.`. NULL means direct or unknown. |
| `country_code` | `CHAR(2)`, nullable | ISO 3166-1 alpha-2, uppercase. |
| `city` | `VARCHAR(120)`, nullable | English name from the location database. |
| `language` | `VARCHAR(35)`, nullable | First tag of `Accept-Language`, e.g. `en-US`. |
| `device_type` | `VARCHAR(10)`, not null, check `mobile`/`tablet`/`desktop`/`other` | `other` when unknown. |
| `os` | `VARCHAR(60)`, nullable | Operating system family, e.g. `Android`, `iOS`, `Windows`. |
| `browser` | `VARCHAR(60)`, nullable | Browser family, e.g. `Chrome`, `Safari`. |

Index: `ix_clicks_link_id_clicked_at` on `(link_id, clicked_at)`, for counts per link and date ranges in Phase 6.

Never stored: the IP address, the full referrer URL, the full user agent, any cookie or identifier.

## Components (backend)

Each piece has one job and can be tested on its own.

- `app/tracking/parsing.py`: pure functions, no I/O.
  - `referrer_host(header: str | None) -> str | None`: parses the URL, returns the lowercased host without a leading `www.`; NULL for missing, malformed or non-http(s) values, and for our own short-link host.
  - `primary_language(header: str | None) -> str | None`: first language tag, validated (letters, digits, hyphens, at most 35 characters), normalized to `xx` or `xx-YY`; `*` and garbage give NULL.
  - `describe_device(user_agent: str | None) -> DeviceInfo(device_type, os, browser, is_bot)`: uses `ua-parser` for operating system and browser families. Bots: ua-parser's device family `Spider`, plus a short list of link-preview fetchers ua-parser may miss (`facebookexternalhit`, `WhatsApp`, `Slackbot`, `Twitterbot`, `TelegramBot`, `Discordbot`, `LinkedInBot`, `SkypeUriPreview`). Device type: `tablet` for iPads and Android user agents without `Mobile`; `mobile` when the user agent contains `Mobi` (the MDN-recommended check); `desktop` for a known desktop OS (Windows, macOS, Linux, Chrome OS); otherwise `other`. Values longer than the column are cut.
- `app/tracking/geo.py`: `GeoLookup` wrapping `maxminddb`. Opened once (lazily) from `GEOIP_DATABASE_PATH`. `locate(ip) -> (country_code, city)`; returns `(None, None)` when no file is configured, the file is missing or unreadable (logged once), the address is private or loopback, or the address isn't in the database. Works with DB-IP Lite City and MaxMind GeoLite2 City (same format).
- `app/tracking/recorder.py`: `build_click(link_id, request) -> Click | None` turns a request into a row (or None for a bot), using the two modules above; `record_click(session_factory, click)` inserts it in its own session and transaction, logging and swallowing any database error.
- `app/routes.py` (redirect): after deciding the link is active, it builds the click from the request (cheap, no I/O apart from the in-memory lookup) and schedules `record_click` as a FastAPI background task, then returns the 302 as today. The session factory comes from a dependency (`get_click_session_factory`), so tests can route recording into the test transaction.

Why a background task and not the request's own session: FastAPI closes `yield` dependencies before background tasks run, and writing inside the request would add a database round trip before the visitor is redirected.

## Data flow

1. Visitor opens `/{short_code}`.
2. The redirect handler loads the link and its owner (unchanged), decides the status (unchanged precedence).
3. Not active: 404/410 page as today, nothing recorded.
4. Active: build the click from `Referer`, `Accept-Language`, `User-Agent` and the client IP; the IP is used for the lookup only and dropped. Bots produce no click.
5. Respond 302 with `Cache-Control: no-store` (unchanged, so every visit reaches the server and is counted).
6. Background task inserts the row; failure is logged, never surfaced.

## Click counts shown now

- `LinkResponse` gains `click_count: int`: the current count on `GET /api/v1/links`, `GET /api/v1/links/{id}` and `PATCH /api/v1/links/{id}`; always 0 on `POST /api/v1/links` (a new link has no clicks).
- The dashboard link card and table show the count ("12 clicks").
- `AdminLinkItem` gains `click_count`; the admin links list (and user detail links) show it.
- Counts come from one grouped `COUNT(*)` query over the ids of the page of links being returned (at most 100), using the index. A counter column is not added now; Phase 10 can add one if measurements show the need.

## Configuration and setup

- New setting `GEOIP_DATABASE_PATH` (optional) in `backend/.env.example`, documented as: download the free DB-IP Lite City database (`.mmdb`, monthly, CC BY 4.0) from db-ip.com and point this at it; MaxMind GeoLite2 City also works. Unset or missing: location is recorded as unknown.
- `backend/data/` (suggested location for the file) is git-ignored; the database file is never committed.
- New dependencies in `backend/requirements.txt`: `maxminddb` (MaxMind's reader, Apache 2.0) and `ua-parser` (Apache 2.0).
- Behind a reverse proxy the client IP is the proxy's until forwarded headers are trusted (Phase 10/11, e.g. uvicorn `--proxy-headers` with `--forwarded-allow-ips`). Documented as a known limitation.
- Locally every visit comes from `127.0.0.1`, so location is unknown in development.

## Privacy page

Add one line to the "Information collected when a link is opened" section: approximate location uses "IP Geolocation by DB-IP" (linked to db-ip.com), as the CC BY 4.0 license requires. Nothing else changes: the page already lists exactly these fields.

## Error handling

- Every header may be missing or malformed: each parser returns NULL (or `other`) instead of raising.
- Location file missing or corrupt: location NULL, one warning in the log, redirects unaffected.
- Database error while recording: logged with the exception type only, no visitor data in the log; the visitor was already redirected.
- Parsing or lookup raising unexpectedly: caught in `build_click`, logged, no click recorded, redirect still sent.

## Testing

- Unit (`tests/test_tracking_parsing.py`): referrer host (direct, `www.`, port, uppercase, malformed, `javascript:`, own short host), languages (`en-US,en;q=0.9`, `*`, empty, invalid), user agents (iPhone Safari, Android Chrome phone, Android tablet, iPad, Windows Chrome, macOS Safari, Linux Firefox, empty, Googlebot, WhatsApp, facebookexternalhit, Slackbot).
- Unit (`tests/test_tracking_geo.py`): no path configured, missing file, private and loopback addresses give `(None, None)`; with a stand-in reader (`GeoLookup` accepts any object with maxminddb's `get(ip)`), a public address gives country and city, and a record without a city gives the country only. No `.mmdb` file is needed for the tests.
- Integration (`tests/test_click_tracking.py`, PostgreSQL): an active redirect writes one row with the parsed fields and no IP; 404, deleted, disabled, owner-unavailable and expired links write nothing; a bot user agent is redirected but not counted; a failing recorder still returns 302; `click_count` appears on the owner's list and detail and on the admin list; one user's list never counts another user's clicks; the redirect response sets no cookie.
- Existing suites and the frontend and admin type check, lint and build keep passing; a short browser check confirms the dashboard and admin counts.

## Decisions recorded

ADR-016 in `docs/DECISIONS.md` (location source, background recording, bot exclusion, no unique visitors, counts via query). `ARCHITECTURE.md`, `PROJECT_STATUS.md`, `DEVELOPMENT_PLAN.md` and `README.md` are updated with the implementation.
