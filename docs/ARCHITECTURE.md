# Project Architecture

> **Implementation status (2026-12-14):** A basic Next.js + TypeScript frontend scaffold exists in `frontend/` (starter page only, no project features). No backend or database exists. Sections are marked **Not yet decided** until the relevant decision is approved and recorded in DECISIONS.md.

## 1. Project Overview

**Project Name:** SHRTO9 (ADR-004). In code, the name comes from `frontend/src/config/site.ts`. The repository folder is still named "URL Shortner".

**Project Type:** URL shortening service (inferred from the project name; scope not yet approved).

**Purpose:** Not yet defined. Proposed purpose is in DEVELOPMENT_PLAN.md, pending approval.

**Target Users:** Not yet defined.

## 2. Technology Stack

Frontend technology is selected (ADR-002). All other layers are undecided.

| Layer | Technology | Version |
|---|---|---|
| Frontend | Next.js (App Router, Turbopack) + React | Next.js 16.5.1, React 19.3.1 |
| Frontend language | TypeScript (`strict: true`) | ^5 |
| Frontend linting | ESLint (`eslint-config-next`: core-web-vitals + typescript) | ESLint ^10 |
| Frontend styling | Tailwind CSS via `@tailwindcss/turbopack` (ADR-003); CSS Modules also available | Tailwind 4.3.5 |
| Package manager | npm | 11.13.0 (Node.js 24.16.0 used for setup) |
| Backend | Not yet decided | — |
| Backend language | Not yet decided | — |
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
├── frontend/               Next.js + TypeScript web application
│   ├── AGENTS.md           Next.js-generated agent notes (re-added by `next dev`; keep it)
│   ├── src/app/            App Router: routes, root layout, global styles
│   ├── src/config/site.ts  Global site configuration (application name and description)
│   ├── public/             Static assets served as-is
│   ├── next.config.ts      Next.js configuration
│   ├── eslint.config.mjs   ESLint configuration
│   ├── tsconfig.json       TypeScript configuration (`@/*` maps to `src/*`)
│   └── package.json        Frontend scripts and dependencies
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

No backend or test directories exist yet.

## 5. Frontend Architecture

**Implemented (scaffold only):**
- Next.js App Router under `frontend/src/app/`. Only the default starter page (`/`) and the built-in not-found route exist.
- `next.config.ts` enables `cacheComponents` and `partialPrefetching` (create-next-app 16.5.1 defaults) and runs `@tailwindcss/turbopack` on `*.css` files.
- Tailwind CSS is loaded in `src/app/globals.css`. Color and font variables are available as utilities (`bg-background`, `text-foreground`, `font-sans`, `font-mono`). Custom base styles sit in `@layer base` so utilities can override them.
- The starter page still uses its own CSS Module (`page.module.css`).
- Site name and description come from `siteConfig` in `src/config/site.ts`. The root layout uses it for metadata: default title "SHRTO9", title template `%s | SHRTO9` for child pages, description and `application-name`.
- Fonts loaded through `next/font/google` (Geist), from the starter template.
- Import alias `@/*` points to `frontend/src/*`.

**Not yet decided:** component and feature organization, routing structure, state management, API communication, design tokens.

Note: this Next.js version ships its own docs in `frontend/node_modules/next/dist/docs/`. Check them before writing Next.js code, because APIs may differ from older versions.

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

2026-12-14: Application named SHRTO9; global site config added (ADR-004).

2026-12-14: Tailwind CSS added to the frontend (ADR-003).

2026-12-14: Basic Next.js + TypeScript frontend scaffold added in `frontend/` (ADR-002).

2026-12-14: Initialized during the documentation audit. Recorded the actual (documentation-only) folder structure.

IMPORTANT:
Only document architecture that actually exists or has been formally approved. Clearly distinguish planned architecture from implemented architecture.
