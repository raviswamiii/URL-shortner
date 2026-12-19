# Backend Engineering Guidelines

These guidelines apply to backend technologies such as Node.js, Express, FastAPI, Django, Flask, Spring Boot, Laravel and others.

## Project Backend Stack

Selected in ADR-006 and ADR-009, hardened in ADR-023:
- FastAPI 0.168 on Python 3.11, served by Uvicorn 0.57 in `backend/`. Start it with `python -m app.serve` (`--reload` for development, `--workers N` in production), never plain `uvicorn main:app`: `app/serve.py` turns off Uvicorn's own proxy-header trust and sets up the JSON logs (ADR-023).
- Dependencies: ranges in `requirements.in` / `requirements-dev.in`, compiled by `pip-tools` into fully pinned, hash-checked `requirements.txt` / `requirements-dev.txt`. Never edit the `.txt` files by hand; install with `pip install --require-hashes -r requirements-dev.txt`; check with `pip-audit`.
- Configuration via `pydantic-settings` in `app/config.py` reading `backend/.env` (never commit real `.env` files; every setting is listed in `.env.example`).
- Routers, one per feature, joined in `main.py`: `app/routes.py` (health, auth, links, tags, preferences, contact and the `GET /{short_code}` redirect), `app/analytics/`, `app/domains/`, `app/api_keys/`, `app/admin/` (admin, super admin, blocked domains, 2FA). Each package keeps its routes, queries and schemas apart.
- Access dependencies: `get_current_user` (browser session only) and `get_current_user_for_write` (adds the CSRF and `Origin` checks) in `app/security.py`; API keys go through `app/api_keys/auth.py` on the routes that accept them (ADR-020); admin checks in `app/authorization.py` (`get_admin_session_for_write` accepts admin writes only from `ADMIN_ORIGINS`; 2FA is checked there when it is on).
- Sessions in `app/security.py`: Argon2 via `pwdlib[argon2]`; `PyJWT` with a `jti` in the `HttpOnly` `SameSite=Lax` cookie `shrto9_access`; logout revokes the session's `jti` (`revoked_sessions`) and a password change ends every older session; double-submit `shrto9_csrf` plus `Origin` checks.
- Client addresses only through `app/client_ip.py` (`TRUSTED_PROXY_IPS` is the one setting for forwarded headers); IPv6 rate limits count the /64.
- Rate limits in PostgreSQL (`app/rate_limit.py`, `PostgresRateLimitCounter`, UNLOGGED `rate_limit_counters`): fixed windows shared by every worker, applied through `RateLimit` objects. Every limit ends with its window, so none locks an account out indefinitely.
- Destination rules for new links, destination edits and domain redirects in `app/abuse.py` (private addresses, other shorteners, `blocked_domains`).
- Clicks are saved in batches by a per-worker `ClickWriter` (`app/tracking/recorder.py`) after the redirect is sent; the analytics overview's account rollups are kept in the same transaction (`app/tracking/rollups.py`).
- Alias rules, reserved words, tag normalization, link status, URL validation and Base62 codes live in `app/shortener.py`; link list filters in `app/link_queries.py`; the HTML pages for unknown, expired and deleted links in `app/pages.py` (ADR-012). The frontend shows the backend's messages instead of repeating these rules.
- `PATCH` handlers apply only the fields the client sent (`model_fields_set`), so "not sent" and "set to null" stay distinct.
- Errors and logs: expected errors use `HTTPException` with a plain message; anything unhandled is logged with its traceback and answered `500` with a fixed message and the request id (`main.py`, `app/logging_config.py`). Never log query strings, bodies, headers, passwords, tokens or IP addresses.
- Owner tasks are commands in `app/cli.py` (`python -m app.cli ...`), not endpoints.
- Security headers and the `ENABLE_API_DOCS` toggle live in `main.py` (ADR-011).
- Checks inside `backend/`: `ruff check .`, `ruff format --check .`, `mypy` (non-strict; `app`, `tests`, `main.py` must stay clean).

## 1. Technology Detection

- Inspect the backend framework, language and dependencies.
- Follow the selected framework's established conventions.
- Do not assume Node.js, Python or Express.

## 2. Architecture

- Maintain modular architecture.
- Follow separation of concerns.
- Group related business functionality.
- Separate request handling, business logic, data access and validation when appropriate.
- Avoid unnecessary abstraction layers.

## 3. API Design

- Use appropriate HTTP methods and status codes.
- Maintain consistent request and response structures.
- Validate incoming requests.
- Handle errors consistently.
- Document important endpoints.
- Maintain API compatibility when appropriate.

## 4. Business Logic

- Keep business logic separate from transport-specific handling when beneficial.
- Avoid duplicating business rules.
- Use focused and understandable functions.
- Keep complex operations manageable.

## 5. Authentication and Authorization

- Implement authentication using appropriate security practices.
- Enforce authorization on protected operations.
- Protect user-specific resources.
- Never rely solely on frontend authorization.

## 6. Database Communication

- Keep data access organized.
- Avoid unnecessary database queries.
- Use transactions where atomicity is required.
- Handle database failures appropriately.
- Follow relevant database guidelines.

## 7. Error Handling

- Handle expected failures explicitly.
- Use consistent error responses.
- Do not expose stack traces or sensitive implementation details to clients.
- Log useful diagnostic information safely.

## 8. Performance and Scalability

- Avoid unnecessary processing.
- Use pagination for appropriate large datasets.
- Optimize database access.
- Introduce caching or queues only when justified.
- Avoid premature optimization.

## 9. Testing

- Test business logic.
- Test API endpoints.
- Test authentication and authorization.
- Cover important edge cases.

## 10. Final Review

Check:
- API correctness.
- Input validation.
- Security.
- Business logic separation.
- Database efficiency.
- Error handling.
- Testing coverage.