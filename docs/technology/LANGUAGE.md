# Programming Language Guidelines

These guidelines apply to every programming language used in this project.

## Project Languages

- Frontend and admin panel: TypeScript 5.9 with `strict: true` (`frontend/tsconfig.json`, `admin/tsconfig.json`). Type check with `npx tsc --noEmit` inside each app.
- Backend: Python 3.11 (`backend/.venv`). Inside `backend/`: lint with `.venv\Scripts\python.exe -m ruff check .`, format with `ruff format .` (line length 100), type check with `.venv\Scripts\python.exe -m mypy` (non-strict; `app`, `tests` and `main.py` stay free of errors).

## 1. Language Detection

- Identify the language and version from project configuration.
- Follow its official conventions and ecosystem standards.
- Do not apply another language's syntax or conventions.

## 2. Readability

- Use meaningful variable, function, class and module names.
- Prefer clear and straightforward expressions.
- Avoid unnecessarily clever code.
- Keep functions focused.
- Avoid excessive nesting.

## 3. Type Safety

- Use the strongest practical type safety supported by the language.
- Avoid unsafe conversions.
- Handle nullable and optional values correctly.
- Define appropriate data structures and interfaces.

## 4. Code Organization

- Use modules and packages appropriately.
- Keep related functionality together.
- Avoid oversized modules.
- Avoid circular dependencies.
- Follow established project naming conventions.

## 5. Error Handling

- Use the language's appropriate error-handling mechanisms.
- Handle expected failures.
- Avoid silently swallowing errors.
- Provide meaningful diagnostic information.

## 6. Dependencies

- Prefer existing language features and dependencies.
- Avoid unnecessary packages.
- Review package maintenance, security and compatibility.

## 7. Formatting and Linting

- Use suitable formatters and linters for the selected language.
- Follow consistent formatting conventions.
- Avoid disabling quality rules without justification.

## 8. Documentation

- Document non-obvious logic.
- Document important public interfaces.
- Keep comments synchronized with implementation.

## 9. Final Review

Check readability, type safety, error handling, naming, module structure and consistency.