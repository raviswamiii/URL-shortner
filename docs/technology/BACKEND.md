# Backend Engineering Guidelines

These guidelines apply to backend technologies such as Node.js, Express, FastAPI, Django, Flask, Spring Boot, Laravel and others.

## Project Backend Stack

Selected in ADR-006 and ADR-009:
- FastAPI 0.168.1 (Python 3.11) + Uvicorn in `backend/`.
- Configuration via `pydantic-settings` in `backend/app/config.py` reading `backend/.env` (never commit real `.env` files).
- Endpoints live in `backend/app/routes.py` (`GET /health`, `/api/v1/auth/*`, `/api/v1/links*` (including `/api/v1/links/summary`), `/api/v1/tags`, `/api/v1/account/preferences`, `POST /api/v1/contact`, `GET /{short_code}`).
- Write endpoints for signed-in users (`PATCH`, `DELETE`, preferences) depend on `get_current_user_for_write`, which adds the CSRF check for cookie sessions.
- Link list filters and sorting live in `backend/app/link_queries.py`; the HTML pages for unknown, expired and deleted short links live in `backend/app/pages.py` (ADR-012).
- Alias rules, reserved words, tag normalization and link status live in `backend/app/shortener.py`. The frontend shows the backend's messages instead of repeating these rules.
- `PATCH` handlers apply only the fields the client sent (`model_fields_set`), so "not sent" and "set to null" stay distinct.
- Auth & CSRF live in `backend/app/security.py` (Argon2 via `pwdlib[argon2]`, `PyJWT` in `HttpOnly` `SameSite=Lax` cookie `shrto9_access`, double-submit `shrto9_csrf` + `Origin` checks).
- Per-IP rate limiting (anonymous link creation, login, sign-up) uses `SlidingWindowRateLimiter` from `backend/app/rate_limit.py`; routes apply it through `_enforce_rate_limit`.
- Security headers and the `ENABLE_API_DOCS` toggle live in `backend/main.py` (ADR-011).
- URL validation and Base62 short-code generation live in `backend/app/shortener.py`.
- Linting: `ruff check .` inside `backend/`.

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