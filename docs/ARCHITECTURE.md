# Project Architecture

> **Implementation status (2026-12-15):** The frontend in `frontend/` has the Home, Features, Plans, About us and Contact us pages, a shared navbar and footer, and light/dark theming (ADR-005). The pages are presentational only: no links are shortened or stored. No backend or database exists. Sections are marked **Not yet decided** until the relevant decision is approved and recorded in DECISIONS.md.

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
| Frontend styling | Tailwind CSS via `@tailwindcss/turbopack` (ADR-003); token-based light/dark theme, Tailwind utilities only (ADR-005) | Tailwind 4.3.5 |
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
│   ├── src/app/            App Router: root layout, global styles and theme tokens, one folder per page (features/, plans/, about/, contact/)
│   ├── src/components/
│   │   ├── layout/         Navbar, MainNav, MobileMenu, SettingsMenu, Footer
│   │   ├── shared/         Building blocks used by several pages (PageHeader, SectionHeading, InPageNav, CallToAction, FaqList, IconCardGrid, StepList, DnsRecordTable)
│   │   ├── home/           Home page sections (Hero, HeroPreview, ShortenForm, Features, AnalyticsShowcase, CustomDomain, Faq)
│   │   ├── features/       Features page: FeatureGroup and its example panels
│   │   ├── plans/          Plans page: PlanCards, PlanComparison
│   │   ├── contact/        Contact page: ContactForm (client-side validation only)
│   │   ├── theme/          Theme state helpers and the Light/Dark toggle
│   │   └── ui/             Small primitives: icons, Logo, StatusPill, CheckList, class helpers (styles.ts)
│   ├── src/content/        Copy shared between pages: faqs.ts, plans.ts (placeholder prices and limits)
│   ├── src/config/
│   │   ├── site.ts         Global site configuration (application name and description)
│   │   └── navigation.ts   Navbar and footer links
│   ├── src/lib/url.ts      URL validation helper
│   ├── public/             Static assets served as-is (currently empty)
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

**Implemented:**
- **Routes:** Next.js App Router under `frontend/src/app/`. All are statically prerendered.
  - `/` (home), `/features`, `/plans`, `/about` and `/contact` are built. Each non-home page sets its own `metadata` title and description.
  - The footer also links to `/privacy` and `/terms`. These pages are not built and return 404.
- **Page structure:** every non-home page is `PageHeader` (the page's only h1, optionally with an `InPageNav` of jump links), then its sections, then `CallToAction`.
  - **Features:** three `FeatureGroup` sections (Create, Track, Manage), each with an example panel.
  - **Plans:** `PlanCards` and `PlanComparison`, both driven by `src/content/plans.ts`.
  - **About us:** why the product exists, and three principles shown with `IconCardGrid`.
  - **Contact us:** `ContactForm`, a "Before you write" tips card, and the full FAQ (`generalFaqs` + `moreFaqs`).
    - The form validates name, email (`src/lib/email.ts`) and message length on submit, and moves focus to the first invalid field.
    - With no backend, a valid form shows a message that nothing was sent.
  - **Shared content:** FAQ copy lives in `src/content/faqs.ts`, so the home page and Contact us show the same answers.
- **Navigation** (`src/config/navigation.ts`):
  - The navbar shows the Product links (Features, Plans) and the Company links (About us, Contact us).
  - The footer groups them as Product, Company and Legal.
- **Root layout** (`layout.tsx`) renders, in order:
  - a skip link;
  - the sticky `Navbar` (logo, main nav, Settings menu, "Shorten a link" button, mobile menu);
  - `<main>`;
  - the `Footer` (link groups, copyright year, back-to-top link).
- **Home page** (`page.tsx`) composes the sections in `src/components/home/`. Hero (with the URL form and a preview card), Features, AnalyticsShowcase, CustomDomain, Faq and CallToAction.
  - The analytics numbers and table rows are hard-coded examples and are labelled "Example data for illustration."
- **URL form** (`ShortenForm`, client component): validates input with `isShortenableUrl` from `src/lib/url.ts`, which accepts only absolute http(s) URLs with a dotted hostname.
  - A valid URL shows a message that shortening is not live yet.
  - There is no API call.
- **Theming (ADR-005):**
  - Design tokens are CSS variables in `globals.css`: `:root` holds the light values and `.dark` the dark values. `@theme inline` exposes them as Tailwind utilities (`bg-surface`, `border-line`, `shadow-hard`, etc.).
  - The `dark` variant is class-based.
  - `src/components/theme/theme.ts` holds the default theme (light), the inline init script that prevents a flash of the wrong theme, and the read/subscribe/set helpers.
  - `ThemeToggle`, inside `SettingsMenu`, uses `useSyncExternalStore`. The choice persists in `localStorage["theme"]`.
- **Fonts:** Outfit (display), DM Sans (body), DM Mono (URLs/data) via `next/font/google`.
- **Shared styling:** helpers in `src/components/ui/styles.ts`. Icons are inline SVG components in `src/components/ui/icons.tsx`, with no icon dependency.
- **Footer year:** Cache Components forbids `new Date()` during prerender, so `Footer` reads the year through a `"use cache"` function with `cacheLife("max")`.
- **Navigation links:** defined once in `src/config/navigation.ts`.
- **Site name and description:** come from `siteConfig` in `src/config/site.ts`. The root layout uses it for metadata: default title "SHRTO9", title template `%s | SHRTO9` for child pages, description and `application-name`.
- **`next.config.ts`:** enables `cacheComponents` and `partialPrefetching` and runs `@tailwindcss/turbopack` on `*.css` files.
- **Import alias:** `@/*` points to `frontend/src/*`.

**Not yet decided:** global state management, API communication, data fetching.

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

2026-12-15: Domain and Resources pages replaced by About us and Contact us, at the project owner's request.

2026-12-15: Features, Plans, Domain and Resources pages added; shared page building blocks in `components/shared/`; shared copy in `src/content/`.

2026-12-15: Home page, navbar, footer and light/dark theming added (ADR-005).

2026-12-14: Application named SHRTO9; global site config added (ADR-004).

2026-12-14: Tailwind CSS added to the frontend (ADR-003).

2026-12-14: Basic Next.js + TypeScript frontend scaffold added in `frontend/` (ADR-002).

2026-12-14: Initialized during the documentation audit. Recorded the actual (documentation-only) folder structure.

IMPORTANT:
Only document architecture that actually exists or has been formally approved. Clearly distinguish planned architecture from implemented architecture.
