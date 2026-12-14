# AI Development Workflow

## 1. Session Initialization

At the beginning of a new session:

1. Read AGENTS.md.
2. Read the agent-specific instruction file.
3. Read docs/PROJECT_STATUS.md.
4. Read docs/ARCHITECTURE.md.
5. Read relevant technology guidelines.
6. Inspect the actual codebase.
7. Identify the current development state.

## 2. Understanding a Task

Before implementation:
- Understand the requested functionality.
- Identify relevant existing code.
- Identify affected modules and dependencies.
- Check whether similar functionality already exists.
- Identify missing requirements.
- Ask questions only when essential information is missing.

## 3. Planning

For significant tasks, present:
- Understanding of the task.
- Proposed implementation approach.
- Files to create or modify.
- Dependencies required.
- Potential risks.
- Testing strategy.

Wait for approval before major architectural changes.

## 4. Implementation

- Implement one logical feature at a time.
- Follow AGENTS.md.
- Follow the existing architecture.
- Prefer simple and readable solutions.
- Reuse existing components and utilities.
- Avoid unnecessary refactoring.
- Avoid modifying unrelated files.
- Never overwrite existing user changes without permission.

## 5. Self-Review

Before completing work, inspect:
- Code readability.
- Complexity.
- Naming conventions.
- Component and module responsibilities.
- Separation of concerns.
- Duplicate logic.
- Security.
- Error handling.
- Unnecessary dependencies.

## 6. Verification

Run relevant:
- Unit tests.
- Integration tests.
- End-to-end tests.
- Lint checks.
- Type checks.
- Production builds.

Only report checks that were actually executed.

## 7. Documentation Maintenance

After significant changes:

- Update PROJECT_STATUS.md.
- Update ARCHITECTURE.md when system architecture changes.
- Update DEVELOPMENT_PLAN.md when scope or milestones change.
- Update DECISIONS.md when significant decisions are made.
- Update technology documentation when engineering conventions change.
- Update README.md whenever public project information, features, setup, configuration, scripts, usage or deployment instructions change.

## 8. README Maintenance Rules

README.md is a continuously maintained project document, not a one-time file.

Review README.md:
- After initial project setup.
- After adding major features.
- After changing technologies.
- After changing installation instructions.
- After changing environment variables.
- After changing application scripts or commands.
- After changing deployment procedures.
- Before important releases.

Keep all information accurate and consistent with the actual implementation.

Do not document planned functionality as completed functionality.

Avoid unnecessary full rewrites. Make focused updates.

## 9. Task Completion Report

At the end of each significant task, report:

1. What was implemented.
2. Files created or modified.
3. Important decisions.
4. Tests and checks performed.
5. Known issues.
6. Remaining work.
7. Documentation updated.

## 10. Session Handoff

Before ending a significant development session:

- Update PROJECT_STATUS.md.
- Record incomplete work.
- Record important blockers.
- Identify the next recommended task.
- Ensure another AI agent can continue without relying on previous chat history.