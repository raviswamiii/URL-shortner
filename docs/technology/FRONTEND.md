# Frontend Engineering Guidelines

These guidelines apply to any frontend technology, including React, Next.js, Vue, Angular, Svelte and other frameworks.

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