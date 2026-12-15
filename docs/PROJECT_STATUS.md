# Project Status

## 1. Current Project State

**Current Phase:** Phase 1: Discovery and Foundation (marketing site UI done)

**Overall Status:** The Home, Features, Plans, About us and Contact us pages exist. No URL-shortening functionality is implemented (no backend).

**Last Updated:** 2026-12-15

## 2. Completed Work

Record only functionality that has actually been implemented and verified.

- Engineering constitution and documentation system (AGENTS.md, CLAUDE.md, docs/). Verified: read in full during the initial audit.
- Git repository initialized (one commit on `main`).
- Basic Next.js 16.5.1 + TypeScript frontend scaffold in `frontend/` (ADR-002). Verified: lint, type check and production build pass; production server returned HTTP 200 for `/`.
- Application named SHRTO9 with a global site config in `frontend/src/config/site.ts` (ADR-004). Root layout metadata uses it. Verified: lint, type check and build pass; served page has `<title>SHRTO9</title>`, description and application-name meta tags.
- Tailwind CSS 4.3.5 added to the frontend (ADR-003). Verified: lint, type check and build pass; built CSS contains Tailwind's layers and Preflight; `/` returns HTTP 200.

- Home page, navbar, footer and light/dark theming in the "Mature Pastel Neo-Brutalism" style (ADR-005). Light is the default theme.
  - **Navbar:** Features, Plans, About us and Contact us links; a Settings menu holding the Light/Dark toggle; a mobile menu.
  - **Home sections:** Hero with URL form and preview card, Features, Analytics showcase, Custom domain, FAQ, Call to action.
  - **Footer:** link groups, copyright year, back-to-top link.
  - **Verified:**
    - lint, `tsc --noEmit` and the production build pass.
    - Browser checks at 1280px: the light default and the dark switch both look consistent.
    - The URL form shows the invalid-URL and "shortening isn't live yet" messages.
    - Browser checks at 390px: the mobile menu opens with all links, there is no horizontal overflow, and the theme choice persists after reload.

- Navbar pages built in the same style. Home sections now reuse shared building blocks (`components/shared/`, `src/content/`).
  - **Features:** Create, Track and Manage groups, each with an example panel.
  - **Plans:** three plan cards and a comparison table.
  - **About us:** why SHRTO9 exists, and three principles.
  - **Contact us:** a contact form (name, email, topic, message), a "Before you write" tips card, and a full FAQ with 8 questions.
  - The Domain and Resources pages were built first, then replaced by About us and Contact us at the owner's request.
  - **Verified for About us and Contact us:**
    - lint, build and `tsc --noEmit` pass; `/about` and `/contact` return HTTP 200, and `/domain` and `/resources` return 404.
    - An empty submit shows three errors and focuses Name. An invalid email focuses Email. A valid form shows "sending isn't live yet".
    - At 390px none of the 5 pages has horizontal overflow. The dark-mode error states were checked.
  - **Verified:**
    - lint, `tsc --noEmit` and the production build pass; all 5 routes are static and return HTTP 200.
    - Browser checks at 1280px: full-page screenshots of every page in light mode, and of Plans in dark mode.
    - The navbar highlights the current page.
    - At 390px no page has horizontal overflow. A Plans table overflow was found and fixed.
    - The browser console shows no errors.

The URL form and the contact form validate input but do not shorten or send anything: there is no backend yet. Every "Start with …" plan button and every "Shorten a link" button goes to the home page URL form.

## 3. Work In Progress

- Nothing in progress. Waiting for the project owner's next instruction.

## 4. Pending Work

1. Project owner decides the next step. Open questions are in DEVELOPMENT_PLAN.md §1.
2. Backend technology and database not yet chosen. Shortening, redirects and real analytics depend on them.
3. Footer pages `/privacy` and `/terms` are linked but not built. They need real legal text from the project owner.
4. Plan prices and limits in `frontend/src/content/plans.ts` are placeholders. The project owner must confirm them before launch.
5. Testing tools not yet chosen; no automated tests exist.
6. `frontend/README.md` is still the create-next-app default. The site has no custom favicon or social preview image.

## 5. Known Issues and Bugs

- The `/privacy` and `/terms` footer links return 404 until those pages exist.
- Analytics figures, tables and link settings on the Home and Features pages are hard-coded examples, labelled "Example data for illustration."
- `npm install` printed `ERESOLVE overriding peer dependency` warnings. Install and build succeeded, and `npm audit` reported 0 vulnerabilities.

## 6. Important Technical Context

- Frontend: Next.js 16.5.1, React 19.3.1, TypeScript 5 (strict), ESLint 10, Tailwind CSS 4.3.5, App Router, `src/` directory, npm.
- Tailwind runs through the `@tailwindcss/turbopack` loader in `next.config.ts`, not PostCSS. There is no `postcss.config.mjs`. Plain CSS in `globals.css` must be inside `@layer base` or `@layer components`, otherwise it overrides Tailwind utilities.
- This Next.js version may differ from older Next.js knowledge. Read `frontend/node_modules/next/dist/docs/` before writing Next.js code (as `frontend/AGENTS.md` says).
- `frontend/AGENTS.md` is generated by Next.js and re-added by `next dev`. Keep it.
- `next.config.ts` enables `cacheComponents` and `partialPrefetching` (template defaults).
- No backend or database. Do not assume one.
- Root `.gitignore` ignores `.env`, `node_modules` and `.claude/*.local.json` only. Other `.claude/` files, including agent log files, are tracked by git. `frontend/.gitignore` also ignores `.next/`, `.env*` and build output.
- GEMINI.md was in the planned structure but is not in the repository. Add it only if Gemini will be used.
- Application name: SHRTO9. In code, always use `siteConfig.name` from `@/config/site`; never hard-code it. The repository folder is still named "URL Shortner".

## 7. Recent Changes

| Date | Change | Verification |
|---|---|---|
| 2026-12-15 | Domain and Resources pages replaced by About us and Contact us (with contact form); footer split into Product, Company and Legal | lint, build, `tsc --noEmit` pass; Playwright form and layout checks |
| 2026-12-15 | Features, Plans, Domain, Resources pages; shared page components and content files | lint, `tsc --noEmit`, build pass; Playwright checks of all pages at 1280px and 390px |
| 2026-12-15 | Home page, navbar, footer, light/dark theme (ADR-005); starter page, `page.module.css` and template SVGs removed | lint, `tsc --noEmit`, build pass; Playwright browser checks at 1280px and 390px in both themes |
| 2026-12-14 | App named SHRTO9; global site config `frontend/src/config/site.ts` | lint, `tsc --noEmit`, build pass; served `<title>SHRTO9</title>` |
| 2026-12-14 | Tailwind CSS added to the frontend | lint, `tsc --noEmit`, build pass; Tailwind layers present in built CSS; `next start` → HTTP 200 |
| 2026-12-14 | Next.js + TypeScript frontend scaffold in `frontend/` | `npm run lint` pass, `tsc --noEmit` pass, `npm run build` pass, `next start` → HTTP 200 |
| 2026-12-14 | Initial documentation audit; docs and README initialized | Contents reviewed manually |
| 2026-12-14 | Documentation system created by the project owner | Files read in full |

## 8. Latest Verification

2026-12-15, in `frontend/`:
- `npm run lint`: passed, no issues.
- `npx tsc --noEmit`: passed.
- `npm run build`: passed (routes `/`, `/features`, `/plans`, `/about`, `/contact` and `/_not-found`, all static).
- `next start` smoke test: `GET /` returned HTTP 200.
- Playwright checks:
  - 1280px light (default) and dark full-page screenshots reviewed.
  - Form messages checked for an empty input and for a valid URL.
  - 390px mobile menu checked.
  - No horizontal overflow.
  - Theme persists after reload.
- No automated tests exist yet (no testing tool chosen).

## 9. Next Recommended Task

Wait for the project owner's instruction. Likely next steps are to confirm plan prices and limits, add the legal pages, or choose the backend and database so that shortening works.

## 10. Instructions for Continuing

Before continuing:
1. Read AGENTS.md.
2. Read CLAUDE.md or the relevant agent instructions.
3. Read ARCHITECTURE.md.
4. Read DEVELOPMENT_PLAN.md.
5. Inspect the actual codebase.
6. Verify the current implementation state.
7. Continue from the existing project rather than rebuilding it.

IMPORTANT:
- Update this file after every significant milestone.
- Keep it concise but informative.
- Never claim something is completed without checking.
- Remove outdated progress information.
- Record important blockers and unfinished work.
