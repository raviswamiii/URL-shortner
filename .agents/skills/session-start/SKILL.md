---
name: session-start
description: >-
  Initialize a development session for SHRTO9 by verifying current project
  status, architecture, technology guidelines, and repository state before
  making changes. Use at the start of a new task or session, or when resuming
  work on the project.
---

# Session Start

Run this initialization sequence before planning or editing any code or documentation in the SHRTO9 repository. Never assume prior conversation context reflects the current state on disk.

## Steps

1. **Read core engineering rules:**
   - [AGENTS.md](../../../AGENTS.md)
   - [frontend/AGENTS.md](../../../frontend/AGENTS.md) when working inside `frontend/`.

2. **Check current project state and roadmap:**
   - [docs/PROJECT_STATUS.md](../../../docs/PROJECT_STATUS.md) (active phase, completed work, known issues, next recommended task).
   - [docs/DEVELOPMENT_PLAN.md](../../../docs/DEVELOPMENT_PLAN.md) (phase scope and open questions).

3. **Review architecture and decisions:**
   - [docs/ARCHITECTURE.md](../../../docs/ARCHITECTURE.md) (actual vs. planned architecture, folder layout, conventions).
   - [docs/DECISIONS.md](../../../docs/DECISIONS.md) (accepted ADRs and pending decisions).

4. **Read relevant technology guidelines:**
   - [docs/technology/FRONTEND.md](../../../docs/technology/FRONTEND.md)
   - [docs/technology/LANGUAGE.md](../../../docs/technology/LANGUAGE.md)
   - [docs/technology/TESTING.md](../../../docs/technology/TESTING.md)
   - [docs/technology/BACKEND.md](../../../docs/technology/BACKEND.md) and [docs/technology/DATABASE.md](../../../docs/technology/DATABASE.md) once backend work begins.
   - For Next.js changes, inspect `frontend/node_modules/next/dist/docs/` before writing code.

5. **Inspect the workspace:**
   - Check `git status` and inspect the target files you expect to touch before proposing a plan or editing.

## Verification

Before proceeding with implementation, confirm you can state:
- The active roadmap phase and whether the requested task belongs to it.
- Which parts exist today vs. remain planned.
- Existing helpers, components, or configs to reuse.
