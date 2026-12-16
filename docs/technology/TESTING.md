# Testing and Quality Assurance Guidelines

These guidelines apply regardless of the programming language, framework or testing tools.

## Project Testing Stack

- **Backend (ADR-009):** `pytest`, `pytest-asyncio`, and `httpx` (`ASGITransport`) configured in `backend/pyproject.toml`. Tests live in `backend/tests/` (`test_links.py`). Run `.venv\Scripts\python.exe -m pytest -v` inside `backend/`.
- **Frontend:** Automated test runner not yet chosen (`npm run lint`, `npx tsc --noEmit`, and `npm run build` are the active checks).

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