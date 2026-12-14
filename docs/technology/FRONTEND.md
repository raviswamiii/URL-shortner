# Frontend Engineering Guidelines

These guidelines apply to any frontend technology, including React, Next.js, Vue, Angular, Svelte and other frameworks.

## Project Frontend Stack

Selected in ADR-002 (2026-12-14):

- Next.js 16.5.1 with the App Router, React 19.3.1, TypeScript (strict), in `frontend/`.
- Routes live in `frontend/src/app/`. Import alias `@/*` maps to `frontend/src/*`.
- Styling: Tailwind CSS 4 (ADR-003), loaded in `src/app/globals.css`. Use the theme utilities (`bg-background`, `text-foreground`, `font-sans`, `font-mono`) rather than hard-coded values where they fit.
- Any plain CSS added to `globals.css` must go inside a cascade layer (`@layer base` or `@layer components`). Unlayered CSS overrides Tailwind utilities.
- New theme tokens (colors, fonts, spacing) go in the `@theme` block in `globals.css`.
- Linting: `npm run lint` (ESLint with `eslint-config-next`).
- Site name and description: always import `siteConfig` from `@/config/site`. Never hard-code "SHRTO9" or the description in components or metadata.
- Page titles: set only the page-specific part (e.g. `title: "Dashboard"`). The root layout's template adds the suffix " | SHRTO9".
- Before writing Next.js code, check the version-matched docs in `frontend/node_modules/next/dist/docs/`. This Next.js version may differ from older conventions.

Component organization, state management and API communication conventions are not yet decided. Record them here when they are.

## 1. Technology Detection

- Inspect the frontend dependencies and configuration.
- Identify the framework, language, styling system and state management solution.
- Follow the selected technology's conventions.
- Do not assume React or any particular framework.

## 2. Architecture

- Maintain a modular and understandable structure.
- Organize code by features or responsibilities where appropriate.
- Separate UI, business logic, API communication and shared utilities when beneficial.
- Keep related files together.
- Avoid unnecessary architectural layers.

## 3. Component Design

- Give components clear responsibilities.
- Prefer reusable components when reuse is justified.
- Keep components readable and reasonably sized.
- Use composition appropriately.
- Avoid unnecessary prop drilling.
- Avoid giant components.
- Avoid excessive component fragmentation.

## 4. State Management

- Use the simplest suitable state management approach.
- Avoid duplicated state.
- Keep state as close as practical to where it is used.
- Avoid unnecessary global state.
- Do not introduce state management libraries without a genuine need.

## 5. API Communication

- Keep API communication organized.
- Avoid duplicating request logic.
- Handle loading, success and error states.
- Handle authentication appropriately.
- Follow the backend API contract.

## 6. UI and UX

- Maintain consistent typography, spacing and design tokens.
- Build responsive layouts.
- Use semantic elements.
- Follow accessibility best practices.
- Handle empty, loading, error and success states.
- Avoid unnecessary animations and visual complexity.

## 7. Performance

- Avoid unnecessary renders and computations.
- Optimize only when there is a meaningful reason.
- Avoid unnecessary dependencies.
- Handle large lists and media efficiently.

## 8. Testing

- Test important components and interactions.
- Test important user journeys.
- Cover meaningful edge cases.

## 9. Final Review

Before completing frontend work, check:
- Component responsibilities.
- Reusability.
- Readability.
- Responsive behaviour.
- Accessibility.
- State management.
- API integration.
- Error and loading states.
- Relevant tests.