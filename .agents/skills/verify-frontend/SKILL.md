---
name: verify-frontend
description: >-
  Verify SHRTO9 frontend changes with ESLint, TypeScript type-checking,
  production Next.js build, and project UI convention checks. Use after
  editing files in frontend/ or before reporting frontend work as complete.
---

# Verify Frontend

Run the project's automated checks and UI verification checklist for `frontend/`. Only report checks that were actually executed and observed passing after your final edit.

## Automated Checks

Run all commands from `frontend/`:

1. **Lint:**
   ```powershell
   npm run lint
   ```
2. **Type check:**
   ```powershell
   npx tsc --noEmit
   ```
3. **Production build:**
   ```powershell
   npm run build
   ```

If any check fails, fix the issue and re-run all three checks after your final edit.

## SHRTO9 UI & Convention Checklist

When changes affect UI, routes, styling, or metadata, verify against [docs/technology/FRONTEND.md](../../../docs/technology/FRONTEND.md):

1. **Branding & metadata:**
   - Application name and site URL come from `siteConfig` (`frontend/src/config/site.ts`), never hard-coded.
   - Every page exports `metadata = createPageMetadata(...)` (`frontend/src/lib/metadata.ts`); auth/non-indexed pages add `robots: { index: false }`.
2. **Theming & styling:**
   - Uses design tokens from `frontend/src/app/globals.css` (no raw hex colors in components) and shared helpers from `frontend/src/components/ui/styles.ts`.
   - Plain CSS in `globals.css` stays inside `@layer base` or `@layer components`.
3. **Responsive & theme verification (when visually testable):**
   - Check both light and dark themes.
   - Check mobile (`~390px` width) and landscape phone (`~844x390` via `short:` variant) for horizontal overflow, wrapping URLs (`BreakableUrl`), and single `<h1>` per page.
4. **Placeholder honesty:**
   - Until backend phases are implemented, forms validate client-side and display a clear notice that nothing was sent, and example data remains labeled.
