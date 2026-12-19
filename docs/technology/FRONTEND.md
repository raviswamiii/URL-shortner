# Frontend Engineering Guidelines

These guidelines apply to any frontend technology, including React, Next.js, Vue, Angular, Svelte and other frameworks.

## Project Frontend Stack

Selected in ADR-002 (2026-12-14):

- Next.js 16.5.1 with the App Router, React 19.3.1, TypeScript (strict), in `frontend/`.
- Routes live in `frontend/src/app/`. Import alias `@/*` maps to `frontend/src/*`.
- Styling: Tailwind CSS 4 (ADR-003) utilities only; no CSS Modules (ADR-005). Global styles and tokens are in `src/app/globals.css`.
- Any plain CSS added to `globals.css` must go inside a cascade layer (`@layer base` or `@layer components`). Unlayered CSS overrides Tailwind utilities.

Design system and theming (ADR-005, "Mature Pastel Neo-Brutalism"):
- **Token colors only:** `background`, `surface`, `lavender`, `lavender-soft`, `line`, `foreground`, `muted`, `accent`, `accent-contrast`, `pink`, `footer*`. Never use raw hex values in components.
- **Adding a token:** define its value in both `:root` (light) and `.dark` in `globals.css`, then map it in `@theme inline`.
- **Accent and pink:** `accent` (muted lime) is for primary actions and highlights only. `pink` is used rarely, for example the Expired status.
- **Outlines and shadows (ADR-007):** cards, buttons and inputs use `border-2 border-line` with a hard offset shadow (`shadow-hard-sm`, `shadow-hard` or `shadow-hard-lg`, by size). Thin `line-soft` lines are for dividers only. Do not use blurred shadows or blurred colour glows.
- **Shared class helpers:** use the helpers in `@/components/ui/styles` instead of repeating class lists:
  - layout: `containerClass`; `sectionSpacingClass` on every page section (`sectionBottomClass` when the top comes from elsewhere); `pageTopSpacingClass` on the first block of a page; `panelPaddingClass` inside a `panelClass` panel;
  - buttons and cards: `buttonClass(variant, size)`, `cardClass` (add a shadow), `cardHoverClass`, `panelClass` for a section panel, `tintClasses` for pastel fills;
  - text: `eyebrowClass`, `highlightClass`, `pageTitleClass`, `sectionTitleClass`, `sectionLeadClass`, `textLinkClass`.
- **Backgrounds and motion:** use `.grid-pattern` for a decorative backdrop and `.reveal` to fade a block in on scroll (both in `globals.css`). Hover lifts use `translate` utilities, which work together with `.reveal`. Motion must respect reduced-motion settings.
- **Icons:** add new icons to `src/components/ui/icons.tsx` using `BaseIcon`. Do not add an icon library.
- **Fonts:** `font-display` (Outfit) for headings and buttons, `font-sans` (DM Sans) for body text, `font-mono` (DM Mono) for URLs and data.
- **Theme state:** lives in `src/components/theme/theme.ts`. Light is the default (`DEFAULT_THEME`).
- **Responsive rules:**
  - Page and section titles scale with screen width (`clamp()` in the helpers). Don't add per-breakpoint title sizes.
  - Sections never add wrapper divs for extra spacing.
  - Two-column text layouts align their columns at the top. Don't use `items-end` or offset padding to push one column down. Text beside a visual may be centered (`items-center`).
  - `main` is a flex column (`layout.tsx`), so a short page can fill the height above the footer with `flex-1`. AuthShell does this to center the log-in and sign-up forms.
  - Column gaps are `gap-10 lg:gap-16`. Card grids are `gap-5 lg:gap-6`. The gap between a heading and its content is `mt-10 sm:mt-12`.
  - On narrow screens, short links and values the user needs to read must wrap, not be cut off with `truncate`. Render displayed URLs with `BreakableUrl` (`src/components/ui/BreakableUrl.tsx`) plus `wrap-anywhere`, so they break after a "/". Only long example destination URLs may end in "…". Small label/value grids switch to stacked rows below `sm`. When a grid sits inside a card whose width doesn't follow the screen width (such as the hero preview), size it with container queries (`@container` and `@3xs:`/`@xs:`/`@md:`) instead of screen breakpoints. Inline code chips don't wrap (`whitespace-nowrap`), so keep them short.
  - **Nothing may stick out of its box at any width down to 320px:**
    - Tables must fit or change layout. `DataTable` and the plan comparison turn rows into blocks below `sm`. The dashboard's `LinkList` shows cards below a 56rem card. Give long-text columns `w-full max-w-0` and `truncate` instead of a fixed `min-w-*`. Only code blocks (`<pre>`) scroll sideways.
    - Labels whose length varies may wrap: `StatusPill` does, so don't add `whitespace-nowrap` to pills or chips that can hold long text.
    - A single-column grid with inputs needs `grid-cols-1`. A plain `grid` sizes its column to the inputs' built-in width, and they spill out on narrow screens.
    - Icons in buttons don't shrink (`[&>svg]:shrink-0` is part of `buttonClass`).
  - **Layout changes one way:** when a component switches layout on its container's width, make sure that width only shrinks as the window narrows. The dashboard sidebar appears at `xl` for this reason (see ARCHITECTURE.md).
  - The `short:` variant (in `globals.css`) targets phones held sideways. Use it to shrink top padding and titles; the navbar stops being sticky there.
- **Checking new UI:** check it in both themes, at mobile width (about 390px) and with a phone held sideways (about 844×390).

Layout and navigation:
- Navbar and footer links are defined in `src/config/navigation.ts`. Change links there, not in components.
- **Component folders:**
  - Page-specific sections go in `src/components/<page>/`: home, features, plans, contact, auth, legal.
  - Form building blocks go in `src/components/forms/`.
  - Pieces used by more than one page go in `src/components/shared/`.
  - Small primitives go in `src/components/ui/`.
  - Site-wide layout goes in `src/components/layout/`.
- **New pages:** start with `PageHeader`, end with `CallToAction`, and use `SectionHeading` for each section's h2. Give sections that are jump targets an `id` and `scroll-mt-20`.
- **Shared copy:** text used on more than one page (FAQs, plan details) lives in `src/content/`. Edit it there, not in components.
- **Status labels:** use `StatusPill` with a tone: `positive` (lime), `neutral` (lavender) or `attention` (pink).
- **Screen-reader text in tables:** a scroll wrapper containing `sr-only` text must also have `relative`. Otherwise the absolutely positioned text escapes the wrapper and causes horizontal page overflow on mobile.
- Mark example or placeholder data visibly in the UI (for example "Example data for illustration.").
- With Cache Components enabled, values that change at runtime (such as `new Date()`) cannot be read during prerender. Use a `"use cache"` function with `cacheLife(...)`, as `Footer.tsx` does, or read the value at request time.
- Linting: `npm run lint` (ESLint with `eslint-config-next`).
- Dependencies (ADR-023): every package in `package.json` is pinned to an exact version (no `^` or `~`), in `frontend/` and `admin/` alike; install with `npm ci`, check with `npm audit`. Add a package only after checking it, at an exact version.
- Site name and description: always import `siteConfig` from `@/config/site`. Never hard-code "SHRTO9" or the description in components or metadata.
- Page titles: set only the page-specific part (e.g. `title: "Dashboard"`). The root layout's template adds the suffix " | SHRTO9".
- Before writing Next.js code, check the version-matched docs in `frontend/node_modules/next/dist/docs/`. This Next.js version may differ from older conventions.

Page metadata and SEO:
- **Every page** exports `metadata = createPageMetadata({ title, description, path })` from `@/lib/metadata`. It sets the canonical URL, Open Graph and Twitter tags, and the sharing image.
- **Do not set `openGraph` by hand.** Next.js merges metadata shallowly, so a partial `openGraph` drops the layout's values.
- **Pages that must not be indexed** (such as auth pages) spread the helper's result and add `robots: { index: false }`.
- **Sitemap:** new public pages appear in `sitemap.xml` automatically once they are in `footerNav`.
- **App routes:** `/dashboard` and its pages use `app/dashboard/layout.tsx` (sidebar, top bar, `DashboardProvider`). `SiteChrome` (`components/layout/SiteChrome.tsx`) hides the site navbar and footer on the top-level segments listed in `APP_SEGMENTS`. A new dashboard page needs a route under `app/dashboard/`, an entry in `DASHBOARD_PAGES`, and `export const instant = false` (the layout gates pages on the client-side sign-in check).
- **Site & API URLs:** `siteConfig.url` comes from `NEXT_PUBLIC_SITE_URL` and `siteConfig.apiUrl` comes from `NEXT_PUBLIC_API_URL` (see `frontend/.env.example`).

Forms:
- **Hook:** build forms with `useValidatedForm(validate, fieldOrder)` from `@/components/forms/useValidatedForm`. `validate` takes `FormData` and returns an errors object; use `readField` to get trimmed values. Do not trim passwords.
- **Fields:** use `TextField`, `TextAreaField`, `SelectField` and `CheckboxField` from `@/components/forms/fields`. They wire up the label, hint, error, `aria-invalid` and `aria-describedby`.
- **Feedback:** show the outcome with `FormStatus` (a polite live region, `tone="success"` or `"error"`). Forms without backend endpoints yet (Contact) must say that nothing was sent; `ShortenForm`, `LoginForm`, `RegisterForm` and the dashboard forms (`CreateLinkForm`, `LinkEditorDialog`, `ExpiryDefaultsCard`) call the backend API.
- **Dropdowns:** never use a native `<select>` or `<datalist>`; the browser draws their option lists and they can't match the design.
  - Use `SelectField` (`components/forms/fields.tsx`). It is a WAI-ARIA select-only combobox: arrow keys, Home/End, Enter or Space, Escape, and type-to-find.
  - `SelectField` is controlled with `value` + `onChange(value)`, or uncontrolled with `defaultValue`. A hidden input keeps `name` working with `FormData`.
  - Suggestion lists, like tag suggestions in `TagInput`, render `ListboxPopup` from `components/forms/listbox.tsx` next to a `role="combobox"` input.
  - `ListboxPopup` opens in the browser's top layer (Popover API), so dialogs and `overflow` can't clip it. It flips above the field when there is more room there.
- **Dates:** never use a native `<input type="date">` (or `datetime-local`, `month`, `week`, `time`); the browser draws its calendar.
  - Use `DateField` (`components/forms/date-field.tsx`). Its value is a local `yyyy-mm-dd` string (`toDateInputValue` in `lib/expiry.ts`), with optional `min`/`max` in the same format.
  - It follows the WAI-ARIA date picker dialog pattern. The calendar opens in the top layer through `useAnchoredPopover(..., "content")`, and a hidden input keeps `name` working.
- **Dialogs:** use `components/ui/Dialog` (native `<dialog>` + `showModal()`), which gives focus trapping, Esc and the backdrop for free. Its `onClose` also fires when the parent closes it, so the handler must be safe to run twice.
- **Backend-owned rules:** alias and tag rules live in the backend; show its error messages (`ApiError.message`, availability `reason`) instead of copying the rules into the frontend.
- **Validation helpers:** reuse `isValidEmail` (`@/lib/email`) and `isShortenableUrl` (`@/lib/url`).

Long documents and data:
- **Long documents:** use `DocLayout` (sections plus an "On this page" list) for FAQ, legal and documentation pages. Legal pages use `LegalPage`, which adds the last-updated date and the draft notice.
- **Tables:** use `DataTable`, which scrolls sideways on small screens and makes the first cell of each row its header.
- **Code:** use `InlineCode` for code inside running text and `CodeBlock` for samples. Code blocks are dark in both themes.

API requests live in `src/lib/api.ts` (credentialed requests with in-memory CSRF token, no `localStorage` tokens), `src/lib/auth.ts`, and `src/lib/links.ts` using `siteConfig.apiUrl`. Auth UI state lives in `AuthProvider` (`src/components/auth/AuthProvider.tsx`).

## 1. Technology Detection

- Inspect the frontend dependencies and configuration.
- Identify the framework, language, styling system and state management solution.
- Follow the selected technology's conventions.
- Do not assume React or any particular framework.

## 2. Architecture

- Maintain a modular and understandable structure.
- Organize code by features or responsibilities where appropriate.
- Separate UI, business logic, API communication and shared utilities when beneficial.
- Keep related files together.
- Avoid unnecessary architectural layers.

## 3. Component Design

- Give components clear responsibilities.
- Prefer reusable components when reuse is justified.
- Keep components readable and reasonably sized.
- Use composition appropriately.
- Avoid unnecessary prop drilling.
- Avoid giant components.
- Avoid excessive component fragmentation.

## 4. State Management

- Use the simplest suitable state management approach.
- Avoid duplicated state.
- Keep state as close as practical to where it is used.
- Avoid unnecessary global state.
- Do not introduce state management libraries without a genuine need.

## 5. API Communication

- Keep API communication organized.
- Avoid duplicating request logic.
- Handle loading, success and error states.
- Handle authentication appropriately.
- Follow the backend API contract.

## 6. UI and UX

- Maintain consistent typography, spacing and design tokens.
- Build responsive layouts.
- Use semantic elements.
- Follow accessibility best practices.
- Handle empty, loading, error and success states.
- Avoid unnecessary animations and visual complexity.

## 7. Performance

- Avoid unnecessary renders and computations.
- Optimize only when there is a meaningful reason.
- Avoid unnecessary dependencies.
- Handle large lists and media efficiently.

## 8. Testing

- Test important components and interactions.
- Test important user journeys.
- Cover meaningful edge cases.

## 9. Final Review

Before completing frontend work, check:
- Component responsibilities.
- Reusability.
- Readability.
- Responsive behaviour.
- Accessibility.
- State management.
- API integration.
- Error and loading states.
- Relevant tests.