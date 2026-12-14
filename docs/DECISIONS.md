# Architectural Decision Records

This document records important technical and architectural decisions and the reasoning behind them.

## Decision Record Template

### ADR-[Number]: [Decision Title]

**Date:** [Date]

**Status:** Proposed / Accepted / Rejected / Superseded

**Context:**

What problem or requirement led to this decision?

**Options Considered:**

1. Option A.
2. Option B.
3. Option C.

**Decision:**

What approach was selected?

**Reasoning:**

Why was this approach selected?

**Trade-offs:**

What advantages and disadvantages does this introduce?

**Consequences:**

How does this decision affect the architecture, development and maintenance?

---

## Recorded Decisions

### ADR-001: Adopt a technology-independent engineering constitution

**Date:** 2026-12-14

**Status:** Accepted

**Context:**

The project will be developed with help from AI coding agents. Their work must follow consistent standards and continue across sessions without relying on chat history.

**Options Considered:**

1. No written standards.
2. Standards written for one specific technology stack.
3. Technology-independent rules, with agent-specific files and maintained project documents.

**Decision:**

Option 3. AGENTS.md holds the universal rules. Agent-specific files (CLAUDE.md) import or reference it. Project state and design live in docs/.

**Reasoning:**

The stack is not chosen yet. Technology-independent rules stay valid whatever stack is selected. Written status and architecture documents let any agent or developer continue the work.

**Trade-offs:**

Documents must be kept in sync with the code, which costs effort on every significant change.

**Consequences:**

Every significant change must update PROJECT_STATUS.md and any affected documents. Technology guidelines must be adapted once a stack is chosen.

---

### Pending decisions

These must be decided and recorded before implementation starts:

- Technology stack (language, framework, database, testing tools).
- Interface: API, web UI or both.
- Whether user accounts and authentication are required.
- Short-code generation strategy.
- Deployment target.

## Rules

- Record significant architectural decisions.
- Record important technology selection decisions.
- Record decisions that affect security, database structure or system design.
- Avoid recording trivial implementation details.
- Do not silently reverse accepted decisions.
- If a decision becomes outdated, create a new decision explaining why.
- Preserve historical decisions rather than deleting them.