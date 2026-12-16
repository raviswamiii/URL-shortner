---
name: task-handoff
description: >-
  Perform post-implementation self-review, documentation synchronization, and
  structured completion reporting for SHRTO9. Use after finishing any
  meaningful code, configuration, or documentation task.
---

# Task Handoff

Ensure changes match project quality standards, documentation stays synchronized with actual code, and another agent or developer can resume work without chat history.

## Steps

1. **Self-review the diff:**
   - Inspect `git status` and `git diff`.
   - Check readability, shallow nesting, separation of concerns, no duplicated logic, no unused dependencies, no unintended edits to unrelated files, and no committed secrets.

2. **Synchronize documentation (only what actually changed):**
   - [docs/PROJECT_STATUS.md](../../../docs/PROJECT_STATUS.md): update after significant milestones or state changes (`Completed Work`, `Recent Changes`, `Latest Verification`, `Next Recommended Task`). Never mark incomplete work as done.
   - [docs/ARCHITECTURE.md](../../../docs/ARCHITECTURE.md): update if folder structure, routes, stack, or data flow changed.
   - [docs/DECISIONS.md](../../../docs/DECISIONS.md): append a new ADR for significant architectural or tooling decisions; preserve historical ADRs unchanged.
   - [docs/DEVELOPMENT_PLAN.md](../../../docs/DEVELOPMENT_PLAN.md): update if phase status or scope changed.
   - [README.md](../../../README.md) and [frontend/README.md](../../../frontend/README.md): update if public overview, scripts, setup, env vars, or project documentation index changed.

3. **Provide the completion report:**
   Include only verified facts observed in files read/written or tool output:
   - What was implemented.
   - Files created or modified.
   - Important technical decisions.
   - Tests and checks actually performed (with exact scope and results).
   - Known issues and remaining work.
   - Documentation updated.
