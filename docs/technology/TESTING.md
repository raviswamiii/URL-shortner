# Testing and Quality Assurance Guidelines

These guidelines apply regardless of the programming language, framework or testing tools.

## Project Testing Stack

- **Backend (ADR-009, ADR-012):** `pytest`, `pytest-asyncio`, and `httpx` (`ASGITransport`) configured in `backend/pyproject.toml`. Run `.venv\Scripts\python.exe -m pytest -q` inside `backend/` (the whole suite takes about 10 minutes, mostly PostgreSQL integration tests). Also run `ruff check .`, `ruff format --check .` and `mypy` (which checks `tests/` too).
  - Unit and API tests with fake sessions or no database, such as `test_links.py`, `test_auth.py`, `test_tracking_parsing.py`, `test_client_ip.py`.
  - PostgreSQL integration tests for everything else. They use the `pg_session` and `api_client` fixtures in `conftest.py` (`sign_up(api_client, name)` makes a signed-in client), and run against `TEST_DATABASE_URL` (the `shrto9_test` database) inside a transaction that is rolled back.
  - Use integration tests for anything that depends on PostgreSQL behaviour (`ILIKE`, arrays, counts, constraints, time zones, locks). They are skipped when `TEST_DATABASE_URL` is unset, and fail if it points at the dev database; setup is in the README.
  - Autouse fixtures in `conftest.py` keep tests apart from the real system: no click reaches the dev database; admin 2FA is on with a test-only key (`test_two_factor_off.py` covers it off); admin writes are allowed from the test origin (`test_admin_origins.py` checks the real split); rate-limit windows hold still during a test; real DNS always fails, and domain tests patch in a fake. Branded-host redirects are tested by sending a `Host` header; the test client's own host is `localhost:8000`, a default host (ADR-018).
  - Pre-counted data is tested against the direct count: `test_account_rollups.py` compares the analytics overview from the rollups with the live count in several time zones and ranges.
  - Deliberate breaks: after writing tests for a fix or a security check, break the code on purpose (one change at a time, restored byte for byte afterwards) and confirm a test fails. Record what was broken and how many tests failed in PROJECT_STATUS "Latest Verification".
- **Frontend and admin panel:** `npm test` runs `tests/**/*.test.ts` with Node's built-in runner (`node --test`) for pure helpers (ADR-017), including the QR encoder and drawing helpers in `frontend/src/lib/qr.ts` (ADR-019) and the admin sign-in steps in `admin/src/lib/authSteps.ts`. No component or browser test tool is chosen yet; `npm run lint`, `npx tsc --noEmit` and `npm run build` are the other checks. Browser checks are done by hand (or with a browser driver) against throwaway accounts.

## 1. Testing Strategy

Choose appropriate testing tools based on the actual technology stack.

Use the following levels where appropriate:

- Unit tests: Individual functions and isolated business logic.
- Integration tests: Communication between application modules and external dependencies.
- API tests: Endpoint behaviour and response validation.
- End-to-end tests: Complete user journeys.
- Regression tests: Prevent previously fixed bugs from returning.

## 2. Test Quality

- Test actual behaviour rather than implementation details unnecessarily.
- Cover important business rules.
- Include meaningful edge cases.
- Test expected failures.
- Avoid meaningless tests written only to increase coverage.

## 3. Test Organization

- Keep tests logically organized.
- Use descriptive test names.
- Follow existing test conventions.
- Keep tests maintainable.
- Avoid unnecessary duplication.

## 4. Test Data

- Use controlled test data.
- Avoid depending on production data.
- Clean up test data appropriately.
- Do not expose secrets in test files.

## 5. Verification

After relevant modifications:

- Run affected tests.
- Run the broader test suite when appropriate.
- Run linting.
- Run type checking when supported.
- Verify application builds.
- Investigate failures rather than ignoring them.

## 6. Reporting

Always report:
- Tests executed.
- Tests passed.
- Tests failed.
- Checks skipped and why.
- Known limitations.

Never claim tests passed without actually running them.

## 7. Continuous Improvement

When a bug is discovered:
1. Understand its root cause.
2. Fix the underlying problem.
3. Add a regression test where practical.
4. Verify that existing functionality remains intact.