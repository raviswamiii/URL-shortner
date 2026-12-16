# Project Architecture

> **Implementation status (2026-12-15):** Phase 1 (public website) is built in `frontend/`. The site has 14 pages plus 404 and error pages, a shared navbar and footer, light/dark theming (ADR-005), and SEO and social-sharing metadata. Forms validate in the browser but nothing is sent or stored: the FastAPI backend and PostgreSQL database (ADR-006) are approved but not built yet.

## 1. Project Overview

**Project Name:** SHRTO9 (ADR-004). In code, the name comes from `frontend/src/config/site.ts`. The repository folder is still named "URL Shortner".

**Project Type:** URL shortening service with link management, click analytics, branded domains, QR codes and a public API.

**Purpose:** Turn long URLs into short links that are easy to share, customise and measure (from the owner's project document).

**Target Users:** People and teams who share links, such as marketers, creators and small businesses, and developers who use the API.

## 2. Technology Stack

| Layer | Technology | Version | Status |
|---|---|---|---|
| Frontend | Next.js (App Router, Turbopack) + React | Next.js 16.5.1, React 19.3.1 | Implemented (ADR-002) |
| Frontend language | TypeScript (`strict: true`) | ^5 | Implemented |
| Frontend linting | ESLint (`eslint-config-next`: core-web-vitals + typescript) | ESLint ^10 | Implemented |
| Frontend styling | Tailwind CSS via `@tailwindcss/turbopack` (ADR-003); token-based light/dark theme (ADR-005) | Tailwind 4.3.5 | Implemented |
| Package manager | npm | 11.13.0 (Node.js 24.16.0) | Implemented |
| Backend | FastAPI (Python) | — | Approved, not built (ADR-006) |
| Database | PostgreSQL | — | Approved, not built (ADR-006) |
| Cache | Redis, only when needed | — | Approved, not built (ADR-006) |
| Authentication | Accounts from Phase 3 | — | Not built; `/login` and `/register` are UI only |
| Deployment | Not yet decided | — | — |
| Testing | Not yet decided | — | — |

## 3. High-Level Architecture

**Planned (ADR-006):** the Next.js website and third-party clients call a FastAPI REST API, which stores links and clicks in PostgreSQL. Short links redirect through the backend. Redis is added only if measurements show it is needed.

**Implemented:** only the Next.js website, which is fully static. It makes no API calls.

## 4. Actual Folder Structure

```
.
├── .agents/skills/        Antigravity project skills (session-start, verify-frontend, task-handoff)
├── AGENTS.md              Primary engineering rules for Antigravity and all developers
├── CLAUDE.md              Retained Claude Code instructions (imports AGENTS.md)
├── README.md              Public project overview
├── .gitignore
├── frontend/               Next.js + TypeScript web application
│   ├── AGENTS.md           Next.js-generated agent notes (re-added by `next dev`; keep it)
│   ├── .env.example        Documents NEXT_PUBLIC_SITE_URL
│   ├── src/app/            App Router: root layout, global styles and theme tokens, one folder per page,
│   │                       not-found.tsx, error.tsx, icon.svg, apple-icon.tsx, opengraph-image.tsx, sitemap.ts, robots.ts
│   ├── src/components/
│   │   ├── layout/         Navbar, MainNav, MobileMenu, Footer
│   │   ├── shared/         Used by several pages: PageHeader, SectionHeading, InPageNav, CallToAction, FaqList,
│   │   │                   IconCardGrid, StepList, DnsRecordTable, DocLayout, DataTable
│   │   ├── forms/          useValidatedForm hook and accessible field components (TextField, SelectField, ...)
│   │   ├── auth/           AuthShell, LoginForm, RegisterForm (UI only until Phase 3)
│   │   ├── legal/          LegalPage: shared layout for the four policies
│   │   ├── home/           Home page sections
│   │   ├── features/       Features page: FeatureGroup and its example panels
│   │   ├── plans/          Plans page: PlanCards, PlanComparison
│   │   ├── contact/        ContactForm
│   │   ├── theme/          Theme state helpers and ThemeToggle (sun/moon navbar button)
│   │   └── ui/             Small primitives: icons, Logo, StatusPill, CheckList, Code (InlineCode, CodeBlock), styles.ts
│   ├── src/content/        Copy shared between pages: faqs.ts (grouped FAQ), plans.ts (placeholder prices)
│   ├── src/config/
│   │   ├── site.ts         Site name, description and public URL (from NEXT_PUBLIC_SITE_URL)
│   │   └── navigation.ts   Navbar, footer, legal and auth links
│   ├── src/lib/            url.ts and email.ts validation helpers; metadata.ts (createPageMetadata)
│   ├── public/             Static assets served as-is (currently empty)
│   ├── next.config.ts      Next.js configuration
│   ├── eslint.config.mjs   ESLint configuration
│   ├── tsconfig.json       TypeScript configuration (`@/*` maps to `src/*`)
│   └── package.json        Frontend scripts and dependencies
└── docs/
    ├── ARCHITECTURE.md     System architecture (this file)
    ├── DEVELOPMENT_PLAN.md 11-phase roadmap and milestones
    ├── PROJECT_STATUS.md   Current progress and handoff notes
    ├── DECISIONS.md        Architectural decision records
    ├── AI_WORKFLOW.md      Step-by-step AI development workflow
    └── technology/         Engineering guidelines per area (FRONTEND, BACKEND, DATABASE, LANGUAGE, TESTING)
```

No backend or test directories exist yet.

## 5. Frontend Architecture

**Routes** (all statically prerendered):

| Route | Page |
|---|---|
| `/` | Home |
| `/features` | Features: Create, Track, Manage and API groups |
| `/how-it-works` | Four-step journey, what happens on a click, what is recorded |
| `/plans` | Plan cards and comparison (placeholder prices) |
| `/api-docs` | API documentation, marked as a preview |
| `/about`, `/contact` | About us; contact form, tips and a short FAQ |
| `/faq` | All questions, grouped by topic |
| `/privacy`, `/terms`, `/cookies`, `/acceptable-use` | Legal policies, marked as drafts |
| `/login`, `/register` | Auth forms, UI only, `noindex` |
| `/sitemap.xml`, `/robots.txt`, `/opengraph-image` | SEO files generated by Next.js |
| any other path | `not-found.tsx` (HTTP 404) |

**Page structure:**
- Every non-home page starts with `PageHeader`, which holds the page's only h1, and usually ends with `CallToAction`.
- Long documents (FAQ, API docs, legal pages) use `DocLayout`: a sticky "On this page" list beside the sections.
- Legal pages go through `LegalPage`, which adds the "Last updated" date and the draft notice.
- Tables use `DataTable`, which scrolls sideways on small screens instead of widening the page.

**Forms:**
- Contact, Log in and Sign up use `useValidatedForm` and the field components in `components/forms/`.
- On submit, the hook validates the fields, shows each error under its field with `aria-invalid` and `aria-describedby`, and moves focus to the first invalid field.
- A valid form shows a `role="status"` message saying that nothing was sent, because there is no backend yet.
- The home URL form (`ShortenForm`) validates with `isShortenableUrl` from `src/lib/url.ts`.

**Navigation** (`src/config/navigation.ts`):
- **Navbar:** Features, Plans, About us and Contact us, plus Log in and Sign up. The navbar is kept short on purpose.
- **Secondary pages:** How it works, API docs and FAQ are reached from the footer and from related sections:
  - "How it works" next to "See all features" on the home page;
  - "Read the API docs" in the API section of Features;
  - "See all questions" in the home and Contact FAQ sections.
- **Breakpoint:** the full nav shows from `lg` (1024px). Below that, the mobile menu holds the links.
- **Footer:** groups the links as Product, Company (with FAQ) and Legal.

**SEO and sharing:**
- The root layout sets `metadataBase` from `siteConfig.url`, the default and template titles, Open Graph and Twitter tags.
- Every page builds its metadata with `createPageMetadata` (`src/lib/metadata.ts`), which provides:
  - title and description;
  - canonical URL;
  - Open Graph and Twitter tags;
  - the generated sharing image.
- The helper is needed because Next.js merges metadata shallowly: a page's `openGraph` replaces the layout's whole object.
- `sitemap.ts` lists the home page and every footer link, and leaves out the auth pages. `robots.ts` allows all crawlers and points to the sitemap.
- `siteConfig.url` reads `NEXT_PUBLIC_SITE_URL` and defaults to `http://localhost:3000`. Set the variable in production so canonical and sitemap URLs are correct.

**Theming (ADR-005):**
- Design tokens are CSS variables in `globals.css` (`:root` for light, `.dark` for dark), exposed to Tailwind through `@theme inline`.
- The `dark` variant is class-based. The theme choice persists in `localStorage["theme"]` and is applied by an inline script before first paint.

**Other:**
- **Fonts:** Outfit (display), DM Sans (body) and DM Mono (URLs, data and code), loaded with `next/font/google`.
- **Icons:** inline SVG components in `src/components/ui/icons.tsx`; there is no icon dependency.
- **Footer year:** Cache Components forbids `new Date()` during prerender, so `Footer` reads the year through a `"use cache"` function with `cacheLife("max")`.
- **Error page:** `error.tsx` receives `{ error, retry }` (this Next.js version's prop names) and offers "Try again".
- **Import alias:** `@/*` points to `frontend/src/*`.

Note: this Next.js version ships its own docs in `frontend/node_modules/next/dist/docs/`. Check them before writing Next.js code.

## 6. Backend Architecture

Approved: FastAPI (ADR-006). Not built. The planned endpoints are previewed on `/api-docs`.

## 7. Database Architecture

Approved: PostgreSQL (ADR-006). Not built; no schema yet.

## 8. Authentication and Security

Accounts are planned for Phase 3. Today `/login` and `/register` validate input in the browser only and send nothing. No secrets are used by the frontend; `NEXT_PUBLIC_SITE_URL` is public configuration.

## 9. Data Flow

None yet: the website is static and calls no API.

## 10. External Integrations

Google Fonts (fetched at build time by `next/font`). No runtime integrations.

## 11. Architectural Constraints

- All work follows AGENTS.md.
- Technology must be recorded in DECISIONS.md before implementation.
- Work proceeds one roadmap phase at a time, as the owner directs.

## 12. Last Updated

2026-12-16: Migrated AI workflow configuration to Google Antigravity (`AGENTS.md` + `.agents/skills/`, ADR-008); application architecture and Phase 1 state unchanged.

2026-12-15: Phase 1 public website completed (new pages, forms, legal pages, SEO). Backend stack recorded (ADR-006).

2026-12-15: Domain and Resources pages replaced by About us and Contact us, at the project owner's request.

2026-12-15: Features, Plans, Domain and Resources pages added; shared building blocks and content files.

2026-12-15: Home page, navbar, footer and light/dark theming added (ADR-005).

2026-12-14: App named SHRTO9 (ADR-004); Tailwind CSS (ADR-003); Next.js + TypeScript scaffold (ADR-002).

2026-12-14: Initialized during the documentation audit.

IMPORTANT:
Only document architecture that actually exists or has been formally approved. Clearly distinguish planned architecture from implemented architecture.
