# AGENTS.md — Universal Engineering Constitution

This document defines the mandatory engineering standards for this repository.

These rules apply to every programming language, framework, database, infrastructure technology and AI coding agent used in this project.

They apply to all development, debugging, refactoring, testing and code reviews.

# 1. Core Engineering Principles

- Write clean, readable, understandable and maintainable code.
- Always prefer the simplest solution that correctly solves the problem.
- Avoid unnecessary complexity, overengineering and premature optimization.
- Prioritize long-term maintainability over quick implementation.
- Do not introduce abstractions without a genuine reason.
- Follow established project conventions.
- Never rewrite working code without a valid reason.
- Do not sacrifice readability just to reduce lines of code.

# 2. Technology Independence

- Never assume a particular technology stack.
- Inspect actual project configuration and dependencies before implementation.
- Identify the programming language, frameworks, database and tools currently used.
- Adapt coding practices to the selected technologies.
- Follow relevant guidelines in docs/technology/.
- Never force technology-specific patterns onto an incompatible technology.
- When technologies change, update the relevant documentation and architecture.

# 3. Project Structure

- Maintain a logical, predictable and organized folder structure.
- Every file and folder must have a clear responsibility.
- Follow separation of concerns.
- Group related files logically.
- Use feature-based organization when appropriate.
- Avoid unnecessary files, folders and abstractions.
- Keep frontend, backend, shared code and configuration appropriately separated.
- Inspect existing structure before creating new files.
- Never reorganize the project without a valid reason.

# 4. Component-Based and Modular Architecture

Frontend:
- Use modular, reusable and independently understandable components.
- Give every component a clear responsibility.
- Keep components reasonably small.
- Extract reusable components when reuse or independent responsibility justifies it.
- Keep feature-specific components close to their features.
- Separate presentation, business logic and API communication where appropriate.
- Prefer composition over complicated conditional rendering.
- Avoid unnecessary prop drilling.
- Do not create components for every trivial element.

Backend:
- Organize code into meaningful modules.
- Separate HTTP handling, business logic, data access and validation where appropriate.
- Keep responsibilities clear.
- Avoid unnecessary architectural layers.

Apply the architectural patterns that naturally fit the selected technology.

# 5. Code Quality and Simplicity

- Use descriptive names for variables, functions, classes and components.
- Keep functions focused on a clear responsibility.
- Avoid deeply nested conditions when simpler alternatives exist.
- Use early returns when they improve readability.
- Avoid duplicated business logic.
- Follow DRY without creating premature abstractions.
- Avoid unnecessary state, effects, computations and dependencies.
- Avoid excessively long functions and files.
- Do not introduce design patterns just to demonstrate architectural knowledge.
- Reuse existing utilities and components when appropriate.

# 6. Comments and Documentation

- Write meaningful comments only when they provide additional context.
- Explain why non-obvious logic exists rather than describing obvious code.
- Document important business rules and technical decisions.
- Avoid redundant comments.
- Document important reusable interfaces and functions when useful.
- Keep all project documentation accurate and synchronized with implementation.

# 7. Frontend Engineering

- Follow established frontend architecture and conventions.
- Maintain consistent design tokens, spacing, typography and styling.
- Build responsive interfaces.
- Use semantic markup and accessible UI patterns.
- Handle loading, empty, success and error states.
- Avoid unnecessary rendering and duplicated state.
- Use appropriate validation.
- Keep presentation and business logic reasonably separated.

# 8. Backend Engineering

- Follow appropriate modular architecture.
- Validate untrusted input.
- Implement consistent error handling.
- Use appropriate HTTP status codes when applicable.
- Implement authentication and authorization correctly.
- Avoid unnecessary database queries.
- Use transactions when operations require atomicity.
- Never expose internal errors or sensitive information to users.

# 9. Database Engineering

- Use appropriate data types and constraints.
- Maintain data integrity.
- Design relationships and indexes according to actual requirements.
- Avoid unnecessary queries and duplicated data.
- Handle migrations and schema changes carefully.
- Protect sensitive information.
- Follow the selected database's recommended practices.

# 10. Type Safety and Error Handling

- Use the strongest practical type safety supported by the selected technology.
- Avoid unsafe type conversions.
- Handle expected errors explicitly.
- Never silently swallow errors.
- Handle missing, null and unexpected values safely.
- Provide meaningful error messages.

# 11. Security

- Never hardcode passwords, API keys, tokens or credentials.
- Store secrets in environment variables or approved secret-management systems.
- Never commit actual secrets.
- Validate untrusted inputs.
- Enforce authorization on protected operations.
- Protect sensitive user information.
- Follow secure authentication and session-management practices.
- Review security implications before introducing dependencies or integrations.

# 12. Dependencies

- Prefer existing dependencies when practical.
- Do not install packages for problems that can be solved cleanly with existing tools.
- Evaluate security, compatibility, maintenance and performance before adding dependencies.
- Avoid multiple dependencies solving the same problem.
- Explain significant new dependencies.

# 13. Testing and Verification

- Test important business logic and critical user flows.
- Cover meaningful edge cases.
- Add regression tests when fixing bugs.
- Run relevant tests after modifications.
- Run linting and type checks where configured.
- Verify production builds.
- Never claim something works without verifying it.
- Never remove tests just to make a build pass.

# 14. Git and Change Management

- Make focused, logically grouped changes.
- Do not modify unrelated files.
- Never overwrite existing user changes without permission.
- Do not delete working functionality without justification.
- Ask before making destructive changes.
- Review the final diff before completing significant tasks.
- Never commit secrets or sensitive information.

# 15. Mandatory AI Development Workflow

Before implementation:
1. Read AGENTS.md and relevant project skills in `.agents/skills/` (or `CLAUDE.md` if using Claude Code).
2. Read docs/PROJECT_STATUS.md.
3. Read docs/ARCHITECTURE.md.
4. Inspect the existing codebase.
5. Read relevant technology documentation in `docs/technology/`.
6. Understand existing conventions and dependencies.
7. Identify the simplest maintainable solution.
8. Present a plan and ask for approval before significant features or major architectural changes.

During implementation:
1. Implement one logical feature at a time.
2. Follow established architecture.
3. Reuse existing components and utilities.
4. Avoid unnecessary refactoring.
5. Keep documentation and types synchronized.
6. Do not make assumptions about unseen code.

After implementation:
1. Review modified files.
2. Check readability and complexity.
3. Check component and module responsibilities.
4. Run relevant tests and quality checks.
5. Fix introduced issues.
6. Update relevant documentation.
7. Update PROJECT_STATUS.md.
8. Update README.md when project information or developer instructions change.
9. Report what was implemented, which files were created or modified, important technical decisions, checks and tests actually performed, and any known issues or remaining tasks.

# 16. Documentation Maintenance

The following documents must remain accurate:

- README.md: Public project overview, features, technology stack, installation, configuration, usage and deployment.
- ARCHITECTURE.md: Actual system architecture and data flow.
- DEVELOPMENT_PLAN.md: Project roadmap and milestones.
- PROJECT_STATUS.md: Current progress, completed work, pending work and known issues.
- DECISIONS.md: Important architectural decisions and reasoning.
- Technology documentation: Actual technology-specific engineering conventions.

README.md must be reviewed and updated:
- After project initialization.
- After major features are introduced.
- When the technology stack changes.
- When installation or environment configuration changes.
- When scripts, commands or usage instructions change.
- When deployment procedures change.
- Before important releases.

Do not update README with speculative or unverified features.
Do not rewrite the entire README unnecessarily.
Keep it accurate, useful and concise.

# 17. Project Continuity

- Read PROJECT_STATUS.md before continuing work in a new session.
- Never assume previous conversation context represents the current project state.
- Update PROJECT_STATUS.md after significant milestones.
- Record important architectural decisions in DECISIONS.md.
- Update architecture and technology documentation when necessary.
- When recurring mistakes are identified, propose improvements to these instructions.
- Never silently change established conventions.

# 18. Engineering Priority

Prioritize decisions in this order:

1. Correctness and security.
2. Simplicity and readability.
3. Maintainability and consistency.
4. Reusability where genuinely beneficial.
5. Performance where necessary.
6. Scalability without premature complexity.

FINAL RULE:

Build software as if another professional developer will inherit, maintain, debug and extend every part of this codebase.