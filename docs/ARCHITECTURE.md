# Project Architecture

> **Implementation status:** No application code exists yet (as of 2026-12-14). Nothing below describes implemented architecture. Sections are marked **Not yet decided** until the relevant decision is approved and recorded in DECISIONS.md.

## 1. Project Overview

**Project Name:** URL Shortener (working name, taken from the repository folder "URL Shortner").

**Project Type:** URL shortening service (inferred from the project name; scope not yet approved).

**Purpose:** Not yet defined. Proposed purpose is in DEVELOPMENT_PLAN.md, pending approval.

**Target Users:** Not yet defined.

## 2. Technology Stack

No technology has been selected. The `.gitignore` lists `node_modules`, which hints at Node.js, but this is not a confirmed decision.

| Layer | Technology | Version |
|---|---|---|
| Frontend | Not yet decided | — |
| Backend | Not yet decided | — |
| Language | Not yet decided | — |
| Database | Not yet decided | — |
| Authentication | Not yet decided (may not be required) | — |
| Caching | Not yet decided (may not be required) | — |
| Deployment | Not yet decided | — |
| Testing | Not yet decided | — |

## 3. High-Level Architecture

Not yet designed.

## 4. Actual Folder Structure

```
.
├── AGENTS.md              Universal engineering rules for all AI agents and developers
├── CLAUDE.md              Claude Code-specific instructions (imports AGENTS.md)
├── README.md              Public project overview
├── .gitignore
└── docs/
    ├── ARCHITECTURE.md     System architecture (this file)
    ├── DEVELOPMENT_PLAN.md Roadmap and milestones
    ├── PROJECT_STATUS.md   Current progress and handoff notes
    ├── DECISIONS.md        Architectural decision records
    ├── AI_WORKFLOW.md      Step-by-step AI development workflow
    └── technology/         Technology-independent engineering guidelines
        ├── FRONTEND.md
        ├── BACKEND.md
        ├── DATABASE.md
        ├── LANGUAGE.md
        └── TESTING.md
```

No source, configuration or test directories exist yet.

## 5. Frontend Architecture

Not yet decided. It has not yet been decided whether the project includes a frontend.

## 6. Backend Architecture

Not yet decided.

## 7. Database Architecture

Not yet decided.

## 8. Authentication and Security

Not yet decided. Whether user accounts are required is an open question (see DEVELOPMENT_PLAN.md).

## 9. Data Flow

Not yet designed.

## 10. External Integrations

None.

## 11. Architectural Constraints

- All work follows AGENTS.md.
- Technology must not be assumed; it must be selected and recorded in DECISIONS.md before implementation.

## 12. Last Updated

2026-12-14: Initialized during the documentation audit. Recorded the actual (documentation-only) folder structure. No architecture is designed or implemented yet.

IMPORTANT:
Only document architecture that actually exists or has been formally approved. Clearly distinguish planned architecture from implemented architecture.
