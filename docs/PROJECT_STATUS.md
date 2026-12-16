# Project Status

## 1. Current Project State

**Current Phase:** Phase 1: Public website and marketing pages (built; awaiting owner review)

**Overall Status:** All Phase 1 pages from the owner's project document are built and verified. No URL-shortening functionality exists yet. The FastAPI backend and PostgreSQL database (ADR-006) start in Phase 2.

**Last Updated:** 2026-12-16

## 2. Completed Work

Record only functionality that has actually been implemented and verified.

**Foundation (2026-12-14):**
- Engineering constitution and documentation system (AGENTS.md, CLAUDE.md, docs/).
- Next.js 16.5.1 + TypeScript frontend in `frontend/` (ADR-002) with Tailwind CSS 4 (ADR-003).
- Application named SHRTO9, defined once in `frontend/src/config/site.ts` (ADR-004).

**Design system (2026-12-15):** "Mature Pastel Neo-Brutalism" look, with a light default and a dark theme. The navbar has a sun/moon button that switches between them (ADR-005). It replaced the earlier Settings (gear) menu at the owner's request.

**Design refresh (2026-12-15, ADR-007):** same colours and fonts, applied with a more modern look on every page.
- **Cards:** bold outlines, hard shadows and a hover lift.
- **Backdrops:** a faint line grid replaces the lavender header bands; rounded lavender panels replace full-width tinted sections.
- **Headings:** larger titles, pill-shaped eyebrows and a highlighter mark on key words. On page titles longer than three words, the highlighted words start on a line of their own (a `<br />` before them), like the home hero; titles of up to three words (Contact, FAQ and the legal pages) stay on one line. The lime mark covers the full height of the words, the same shape in both themes; in dark mode the text turns dark so it stays readable (the 404 digits work the same way).
- **Motion:** sections fade in on scroll.
- **Home features grid:** six equal cards in three columns. Each card has a tinted preview across its top and the text below. This replaced the earlier mixed-size tiles with a box inside each card, which the owner found cluttered.
- **Responsive consistency:**
  - Every section uses the same padding: 48, 56 or 64px at the top and bottom, by screen size. Before, spacing ranged from 16 to 112px, with extra wrappers on some pages.
  - Lavender panels share one padding size. Column gaps, card-grid gaps and heading-to-content gaps are the same everywhere.
  - Titles scale smoothly with screen width.
  - On a phone held sideways, the top padding and titles shrink and the navbar stops being sticky.
  - Checked on 15 routes at 375×812, 844×390, 768×1024, 1024×768 and 1440×900: no sideways scrolling, and one h1 per page.
- **Narrow-phone fixes:**
  - Short links in the example cards wrap after a "/" (`BreakableUrl`) instead of being cut off.
  - The DNS record and the Features "Track" stats become label/value rows below 640px.
  - The hero stat tiles fit at 320px.
  - The mobile menu is a single vertical list at every width (it used to be a 2×2 grid from 640px up).
  - Checked for overflowing text on 10–12 routes at widths from 320 to 1440px.
  - The hero stat tiles now size themselves to the card's own width (container queries): three tiles when there is room, rows when the card is very narrow.
  - Inline code no longer splits across lines ("Retry-" / "After").
  - A stricter check measures each piece of text against its box: no text crosses its box on 15 routes at 21 widths from 320 to 1440px.
- **Alignment:**
  - On tall screens, the log-in and sign-up forms are centered between the navbar and footer, instead of leaving a large gap below. Their titles use a smaller size of their own (28–44px), so "Create your account" stays on one line from 320px up.
  - The home Features header and the About "Why we exist" section now align their two columns at the top.
- **404 page:** centered between the navbar and footer. It shows a large "404" (96–192px) with the highlighter mark, then a smaller title, a short description and two buttons. It no longer uses PageHeader. The error page ("Something went wrong") is unchanged.
- **Width:** page content (and the navbar and footer) can be up to 80rem (1280px) wide, up from 72rem (1152px). It grows on big screens so the sides don't sit empty: 84rem (1344px) from 1536px and 92rem (1472px) from 1800px (`containerClass` in `components/ui/styles.ts`).
- **Smooth scrolling** (`components/layout/SmoothScroll.tsx`, rendered once in the root layout): mouse-wheel scrolling now eases to each new position on every page, with no extra library.
  - Touch, keyboard and scrollbar scrolling stay native.
  - Anchor links keep the existing CSS smooth scrolling.
  - Scroll areas inside the page (code blocks, the mobile menu) scroll on their own.
  - It turns off for visitors who ask for reduced motion.
  - The page's own scrollbar is hidden (`globals.css`); scroll areas inside the page keep theirs.
  - `data-scroll-behavior="smooth"` on `<html>` lets Next.js turn CSS smooth scrolling off during page changes. Before, a new page slowly scrolled up from the old position and stopped 70px short of the top.
- **Navigation:** in the desktop navbar, the current page and a hovered link get a lime underline, which replaced the outlined box. In the mobile menu, the current page gets a lavender fill, with no underline. Hovered links only darken their text, so the fill always marks the current page.

It was built on Home first and approved by the owner after two rounds of feedback (no blurred glows; no soft, flat cards), then rolled out through the shared components. Home now reuses the shared call to action, FAQ list and step list.
- Verified:
  - lint, `tsc --noEmit` and the build pass (21 static routes);
  - Playwright screenshots of every page type in light mode at 1280px, plus spot checks in dark mode and on mobile;
  - none of the 15 routes scrolls sideways at 390px, in either theme, and each has one h1.

**Phase 1: public website (2026-12-15).** Pages:
- **Home:** hero with the URL form, features, analytics showcase, custom domain, FAQ, and a call to action.
- **Features:** Create, Track, Manage and API groups.
  - The analytics copy covers clicks over time, popular times, referrers, location, language, device type, OS and browser.
  - Expiry options are listed: never, 90 days or a custom date.
- **How it works:** four steps, what happens when someone clicks, and what is recorded.
- **Plans:** placeholder prices. "Team members" was replaced with "API access".
- **API docs:** marked as a preview. Covers authentication, endpoints, create-link and statistics examples, the link object, errors and rate limits.
- **About us** and **Contact us:** the contact page has a form, tips, a short FAQ and a link to the full FAQ.
- **FAQ:** 15 questions in 5 groups.
- **Legal:** Privacy policy, Terms and conditions, Cookie policy and Acceptable use policy, each marked as a draft.
- **Log in** and **Sign up:** UI only, `noindex`.
- **Error pages:** a designed 404 page and an error page with "Try again".

Site-wide:
- **Navbar:** Features, Plans, About us and Contact us, plus Log in and Sign up. The full nav shows from 1024px; below that, the mobile menu holds the links.
  - How it works and API docs were taken out of the navbar at the owner's request. They are now in the footer and linked from related sections: home Features, and the API section of Features.
  - Verified: lint, build and `tsc` pass. At 1024px and 1280px the navbar shows 4 links with no overlap; at 390px the menu button shows. There is no horizontal overflow.
- **Footer:** Product, Company and Legal groups.
  - "Back to top" now scrolls to the top. It used to point at the sticky navbar's id, which the browser treated as already in view, so nothing happened.
  - Verified: on Features, the link scrolls from 3314px to 0, also on a second click.
- **Icons:** the browser tab icon (`app/icon.svg`) and the iPhone/iPad home-screen icon (`app/apple-icon.tsx`, a 180×180 PNG) both show the SHRTO9 logo mark. The template's Vercel `favicon.ico` was removed.
  - Verified: both are served and linked in `<head>`, and they render correctly in the browser, including at 16px.
- **`frontend/README.md`:** rewritten for this project (setup, scripts, configuration, folder guide).
- **SEO:** canonical URLs, Open Graph and Twitter tags on every page, a generated 1200×630 sharing image, `sitemap.xml` and `robots.txt`. The site URL comes from `NEXT_PUBLIC_SITE_URL`.
- **Forms:** a shared validation hook and accessible field components, used by Contact, Log in and Sign up.

**Verified (2026-12-15):**
- **Checks:** `npm run lint`, `npx tsc --noEmit` and `npm run build` pass. The build has 21 static routes, including the icons.
- **HTTP status:** with `next start`, every page returns 200 and an unknown path returns 404. `/sitemap.xml` (12 URLs), `/robots.txt` and `/opengraph-image` (PNG) are served.
- **Metadata:** every page has a canonical URL, `og:image` and `twitter:image`. `/login` has `noindex`.
- **Screenshots** (Playwright): Features and API docs (light, 1280px); Privacy (light); FAQ (dark); How it works (dark, mobile); 404 and the mobile menu (dark, 1024px).
- **390px:** none of the 14 pages or the 404 page scrolls sideways. Wide tables and code scroll inside their own boxes.
- **Sign up:** an empty submit shows 4 errors and focuses Name. A bad email focuses Email. A valid form shows "Creating accounts isn't available yet. Nothing was saved."
- **Log in:** an empty submit shows 2 errors and focuses Email. A valid form shows "Signing in isn't available yet. Nothing was sent."
- **Contact:** an empty submit shows 3 errors and focuses Name. A valid form shows the "isn't live yet" message.
- **Console:** no errors except the expected 404 for the test URL.

## 3. Work In Progress

- Nothing in progress. Waiting for the project owner's review of Phase 1.

## 4. Pending Work

1. Owner review: draft legal text, placeholder plan prices, and API details on `/api-docs`.
2. Phase 2 (core shortener with FastAPI and PostgreSQL) when the owner says to start.
3. Testing tools not yet chosen; no automated tests exist.

## 5. Known Issues and Bugs

- Forms (shorten, contact, log in, sign up) validate but send nothing: there is no backend.
- The API base URL on `/api-docs` is a placeholder (`https://api.example.com/v1`).
- Legal pages are drafts and need legal review before launch.
- Analytics figures and tables on the Home and Features pages are examples, labelled "Example data for illustration."
- `npm install` printed `ERESOLVE overriding peer dependency` warnings. Install and build succeeded, and `npm audit` reported 0 vulnerabilities.

## 6. Important Technical Context

- Frontend: Next.js 16.5.1, React 19.3.1, TypeScript 5 (strict), ESLint 10, Tailwind CSS 4.3.5, App Router, `src/` directory, npm.
- Tailwind runs through the `@tailwindcss/turbopack` loader in `next.config.ts`, not PostCSS. Plain CSS in `globals.css` must be inside `@layer base` or `@layer components`.
- This Next.js version may differ from older Next.js knowledge. Read `frontend/node_modules/next/dist/docs/` before writing Next.js code. Examples: `error.tsx` receives `retry`, not `reset`, and metadata objects merge shallowly. That is why every page uses `createPageMetadata`.
- `next.config.ts` enables `cacheComponents`, so `new Date()` cannot run during prerender. See `Footer.tsx`.
- `frontend/AGENTS.md` is generated by Next.js and re-added by `next dev`. Keep it.
- Root `.gitignore` ignores `.env`, `node_modules` and `.claude/*.local.json` only. Other `.claude/` files, including agent log files, are tracked by git. `frontend/.gitignore` ignores `.env*` except `.env.example`.
- Application name: always use `siteConfig.name` from `@/config/site`; never hard-code it.

## 7. Recent Changes

| Date | Change | Verification |
|---|---|---|
| 2026-12-16 | Migrated AI workflow configuration to Google Antigravity: consolidated reusable rules into `AGENTS.md`, added `.agents/skills/` (`session-start`, `verify-frontend`, `task-handoff`), added ADR-008, retained `CLAUDE.md`/`.claude/` | Secret scan of `.claude/` logs; YAML frontmatter & relative link checks; `git diff` review (no app code touched) |
| 2026-12-15 | Design refresh on every page (ADR-007): shared style helpers, restyled shared components, grid backdrops, inset panels, scroll reveal | lint, `tsc --noEmit`, build pass; Playwright screenshots and 390px overflow check on all routes, both themes |
| 2026-12-15 | Phase 1 completed: How it works, FAQ, API docs, 4 legal pages, Log in, Sign up, 404 and error pages; API added to Features, Home and Plans; Paused status and team members removed; SEO metadata, sharing image, sitemap and robots; shared form components; roadmap and ADR-006 | lint, `tsc --noEmit`, build pass; HTTP checks of all routes; Playwright layout, overflow and form checks |
| 2026-12-15 | Domain and Resources pages replaced by About us and Contact us | lint, build, `tsc --noEmit` pass; Playwright checks |
| 2026-12-15 | Features and Plans pages; shared page components and content files | lint, `tsc --noEmit`, build pass; Playwright checks |
| 2026-12-15 | Home page, navbar, footer, light/dark theme (ADR-005) | lint, `tsc --noEmit`, build pass; Playwright checks |
| 2026-12-14 | App named SHRTO9; Tailwind CSS; Next.js + TypeScript scaffold | lint, `tsc --noEmit`, build pass; `next start` → HTTP 200 |
| 2026-12-14 | Documentation system created and audited | Files read in full |

## 8. Latest Verification

2026-12-15, in `frontend/`, after the final changes:
- `npm run lint`: passed.
- `npx tsc --noEmit`: passed.
- `npm run build`: passed, with 21 static routes.
- `next start` on port 3123: all routes checked as in §2. The server was stopped afterwards.
- No automated tests exist yet (no testing tool chosen).

## 9. Next Recommended Task

Owner reviews Phase 1 (legal text, prices, API preview). Then start Phase 2: set up the FastAPI backend and PostgreSQL, and make the home page form create real short links.

## 10. Instructions for Continuing

Before continuing:
1. Read AGENTS.md (and run `.agents/skills/session-start/SKILL.md`, or read `CLAUDE.md` if using Claude Code).
2. Read ARCHITECTURE.md.
3. Read DEVELOPMENT_PLAN.md.
4. Inspect the actual codebase.
5. Verify the current implementation state.
6. Continue from the existing project rather than rebuilding it.

IMPORTANT:
- Update this file after every significant milestone.
- Keep it concise but informative.
- Never claim something is completed without checking.
- Remove outdated progress information.
- Record important blockers and unfinished work.
