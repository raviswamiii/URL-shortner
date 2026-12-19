# Development Plan

> **Source:** The project owner's documentation (received 2026-12-15) sets out an 11-phase roadmap. This plan follows that roadmap. The owner directs when each phase starts.

## 1. Project Goals

- Shorten long URLs into short links that redirect reliably.
- Let users customise links (aliases, branded domains, tags, expiry) and manage them after sharing.
- Track clicks and show analytics for up to 2 years.
- Provide QR codes and a public REST API.
- Keep the system simple, secure and maintainable, following AGENTS.md.

**Technology (from the owner's document, ADR-006):** Next.js + TypeScript frontend, FastAPI (Python) backend, PostgreSQL database, Redis only when it is needed.

### Open questions

1. Plan names, prices and limits (the values in `frontend/src/content/plans.ts` are placeholders).
2. Final legal text for the four policies (current text is a draft).
3. Production short domain and the public site URL (`NEXT_PUBLIC_SITE_URL`).
4. Deployment target.
5. Testing tools for the frontend and backend.

## 2. Development Phases

### Phase 1: Public website and marketing pages (completed)
- [x] Home / landing page.
- [x] Features page: link management, branded links, QR codes, tracking, analytics, API.
- [x] How it works page.
- [x] About us page.
- [x] Contact us page (messages are stored by `POST /api/v1/contact`; ADR-013).
- [x] FAQ page.
- [x] API documentation page (a preview at first; rewritten from the real API in Phase 9).
- [x] Privacy policy, Terms and conditions, Cookie policy and Acceptable use policy (draft text).
- [x] 404 Not Found page (and an error page).
- [x] Responsive layouts.
- [x] Consistent navbar and footer.
- [x] SEO and social-sharing metadata (canonical URLs, Open Graph, Twitter cards, sharing image, sitemap, robots.txt).
- [x] Clear navigation, Log in / Sign up links and calls to action (the auth pages are UI only until Phase 3).
- [x] Accessible forms and navigation with loading and error states.
- [ ] Owner review of draft legal text and placeholder plan prices.

### Phase 2: Core URL shortener (completed)
- [x] FastAPI backend and PostgreSQL setup.
- [x] Validate submitted URLs.
- [x] Generate unique, collision-safe short codes.
- [x] Store links in PostgreSQL.
- [x] Redirect from a short code to the original URL; clear message for unknown codes.
- [x] Connect the home page form; copy-to-clipboard button.

### Phase 3: Authentication (completed)
- [x] Register, log in, log out (connect the existing `/login` and `/register` pages).
- [x] Secure password storage and sessions.
- [x] Protected dashboard; links owned by users; owner-only access (another user's link answers 404).
- [x] Expired sessions handled: the dashboard sends the user to log in instead of saving an unowned link.
- [x] Login and sign-up rate limits per IP; security headers on the API and website (ADR-011).

### Phase 4: Link management (completed)
- [x] View all links, with server-side search, tag and status filters, sorting and paging (ADR-012).
- [x] Custom aliases: availability check while typing, uniqueness, reserved words; rename existing aliases.
- [x] Tags (up to 10 per link), with a tag filter and suggestions.
- [x] Edit destinations; delete links (soft delete, alias stays reserved).
- [x] Expiry: account default (Never, 90 days or Custom days) and per-link expiry (Never, 90 days or a custom date).
- [x] Expired and deleted short links show their own page (`410`).

### Admin panel (completed, before Phase 5)
- [x] Roles `user`, `admin`, `super_admin`; super admin granted only with the server CLI (ADR-014).
- [x] Separate admin app in `admin/` (port 3001): overview, users, links, contact messages, activity log, super admin page.
- [x] Block, unblock and soft-delete accounts; disable, enable and delete links; handle contact messages.
- [x] Append-only activity log of every admin change.

### Phase 5: Click tracking (completed)
- [x] Record clicks with timestamp, referrer, approximate location, device language, device type, OS and browser (ADR-016).
- [x] Data for popular days and times: every click keeps its UTC time; Phase 6 shows the views.
- [x] Total click counts on the dashboard and in the admin panel.

### Phase 6: Analytics dashboard (completed)
- [x] Charts and tables for each link and for all links, up to 2 years of history (ADR-017).
- [x] Date range filters (presets, custom dates, day/week/month).
- [x] Popular days and times (weekday-by-hour heatmap).

### Phase 7: Branded domains (completed; HTTPS moved to Phase 11)
- [x] Add a domain; DNS ownership verification with a TXT record (ADR-018).
- [x] Links on a verified domain; each host serves only its own links; removal stops them.
- [x] Domains dashboard page and certificate-check endpoint (`/internal/domain-check`).
- [x] Domain-specific redirects: a root redirect and a not-found redirect per domain (2026-12-18, ADR-022).
- [ ] HTTPS for branded domains: moved to Phase 11, with the hosting provider.

### Phase 8: QR codes
- [x] Generate and download a QR code for each link (2026-12-17, ADR-019).

### Phase 9: Public API
- [x] API keys (create, revoke) (2026-12-17, ADR-020).
- [x] Link CRUD and statistics endpoints; alias availability check for keys (2026-12-18).
- [x] Rate limiting (in memory; Redis in Phase 10).
- [x] Final API documentation (replace the Phase 1 preview).

### Phase 10: Performance, security and infrastructure (complete 2026-12-19, ADR-023)
- [x] Dependencies pinned with hashes (`pip-tools`), reviewed and audited (`pip-audit`, `npm audit`); `mypy` added (2026-12-18).
- [x] Redirect benchmark (`scripts/bench_redirects.py`); fixed the connection pool deadlock it found, pool settings and a per-statement timeout, clicks saved in batches (2026-12-18).
- [x] Trusted proxies: one setting (`TRUSTED_PROXY_IPS`), `python -m app.serve` (2026-12-18).
- [x] Rate limits in PostgreSQL (shared by every worker), no indefinite lockouts (2026-12-18).
- [x] Abuse prevention (private addresses, other shorteners, blocked domains) on new links and destination edits (2026-12-18).
- [x] Sessions ended at logout (JTI revocation) (2026-12-18).
- [x] Two-factor authentication (TOTP) for admins and super admins, with setup codes and recovery codes (2026-12-19). Built and tested, but switched off by default (`ADMIN_TWO_FACTOR_ENABLED=false`, owner decision): admins sign in with their password only until it is turned on.
- [x] PostgreSQL query and index review with large synthetic data (`scripts/seed_synthetic.py`, `scripts/bench_queries.py`): list-order indexes (migration `0017`), analytics in one pass, pagination bounded (2026-12-19).
- [x] Account rollups for the analytics overview (owner decision, migration `0018`, ADR-023): two years of 3,400,000 clicks went from a timeout to about 3.5 s (2026-12-19). Faster still for the largest accounts is left for when real data calls for it (ADR-023, Known limits).
- [x] Application logging (JSON lines, request ids, no query strings or parameters) and a plain `500` for unexpected errors; database backup and restore scripts with a tested restore (2026-12-19).
- [x] Security review (OWASP, sensitive data and credentials); fixes include a separate `ADMIN_ORIGINS` list for admin writes and exact npm versions (2026-12-19).
- [x] Measure redirects again and decide on caching: no cache, redirects did not slow down with 1,000,000 links (2026-12-19).

### Phase 11: Deployment and testing
- [ ] Automated tests (unit, integration, end-to-end).
- [ ] Production configuration, secrets and deployment. From the Phase 10 security review: refuse to start with a short or placeholder `JWT_SECRET_KEY`, and set `COOKIE_SECURE=true`, `ENABLE_API_DOCS=false` and the production `CORS_ORIGINS`/`ADMIN_ORIGINS`.
- [ ] Proxy: keep `GET /internal/domain-check` reachable only from the proxy (Phase 10 security review).
- [ ] HTTPS certificates for branded domains and the real CNAME target (ADR-018).
- [ ] Monitoring and logging.

## 3. Milestones

| Milestone | Completion criteria | Status |
|---|---|---|
| M0: Documentation system | Engineering rules and docs exist and are audited | Done (2026-12-14) |
| M1: Public website | Phase 1 pages built and verified | Done (2026-12-15), pending owner review of legal text and prices |
| M2: Shorten and redirect | Phase 2 working end to end | Done (2026-12-16) |
| M3: Accounts and link management | Phase 3 (auth & dashboard) and Phase 4 (link management) done | Done (2026-12-16) |
| M3.5: Admin panel | Admin and super admin panel for users, links and messages (ADR-014) | Done (2026-12-17) |
| M4: Tracking and analytics | Phases 5 and 6 | Done (2026-12-17) |
| M5: Domains, QR codes and API | Phases 7, 8 and 9 | Done (2026-12-17) |
| M6: Production | Phases 10 and 11 | Pending |

## 4. Dependencies and Risks

- **Risk:** Open redirects and phishing are built into what a URL shortener does. URL validation and abuse protection must come early (Phase 2), not only in Phase 10.
- **Risk:** Short-code collisions. The generation strategy must guarantee uniqueness.
- **Dependency:** Branded domains (Phase 7) are built without certificates; HTTPS for them needs the certificate approach decided at deployment (Phase 11).

## 5. Development Rules

- Work one phase at a time, as the owner directs.
- Break large features into manageable tasks.
- Do not mark incomplete tasks as completed.
- Update this document when project scope changes.
- Verify important milestones before moving forward.
