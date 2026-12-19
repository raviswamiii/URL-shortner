# SHRTO9 Admin

The admin panel for SHRTO9: a separate Next.js app on port 3001 that uses the same FastAPI backend and the same session cookie as the customer site in `../frontend`. Only accounts with the `admin` or `super_admin` role can use it. The design and the rules it follows are in ADR-014 (`../docs/DECISIONS.md`) and `../docs/superpowers/specs/2026-12-17-admin-panel-design.md`.

## What it does

- **Overview:** account, link and message counts, newest accounts and links.
- **Users:** search and filter accounts; open an account to see its links; block, unblock or delete it (deleting asks you to type the account's email).
- **Links:** search and filter every short link; disable, enable or delete one. A link whose owner is blocked or deleted shows "Owner unavailable".
- **Messages:** contact form messages; reply by email, mark handled, reopen or delete.
- **Activity:** the append-only log of every admin change.
- **Blocked domains:** domains new links may not point to; add one with a reason or remove it.
- **Super admin** (super admins only): list admins, promote a user to admin or demote an admin, create an admin account (its temporary password, and with 2FA on its two-factor setup code, are shown once), and with 2FA on issue an admin a new 2FA setup code.
- **Two-factor sign-in** (only when the backend has `ADMIN_TWO_FACTOR_ENABLED=true`; off by default): after the password, a code from an authenticator app or a recovery code. First setup needs the password, a setup code and the QR code; **Recovery codes** in the menu replaces the recovery codes. With 2FA off the panel hides these pages' links and buttons, and admins sign in with their password only. See "Admin two-factor authentication" in the root `README.md`.

Super admin access itself is never granted or removed here; the owner does that on the server with the backend CLI.

## Run it

1. Start the backend (see the root `README.md`), apply migrations (`alembic upgrade head`), and make sure `CORS_ORIGINS` in `backend/.env` includes `http://localhost:3001`.
2. Give your account the super admin role, from `backend/`:

   ```bash
   .venv/Scripts/python.exe -m app.cli grant-super-admin you@example.com
   ```

   With admin 2FA switched on, also run `.venv/Scripts/python.exe -m app.cli issue-2fa-code you@example.com`: it prints a one-time setup code for your first 2FA setup.

3. Start the panel:

   ```bash
   npm install
   npm run dev
   ```

4. Open http://localhost:3001 and log in (with 2FA on, then set up two-factor authentication with the setup code).

| Script | What it does |
|---|---|
| `npm run dev` | Development server on port 3001 |
| `npm run build` | Production build |
| `npm start` | Serves the production build on port 3001 |
| `npm run lint` | ESLint |
| `npm test` | Unit tests in `tests/` (Node's built-in test runner) |

## Configuration

Copy `.env.example` to `.env.local` to change these:

| Variable | Default | Meaning |
|---|---|---|
| `NEXT_PUBLIC_ADMIN_URL` | `http://localhost:3001` | Where the panel is served |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | The backend |

## Notes

- Every permission is checked by the backend. The panel hides buttons the backend would refuse, but that is only for clarity.
- Locally both apps share the session cookie (cookies ignore the port), so logging in or out of one does the same in the other.
- In production, serve the panel on the same site as the API (for example `admin.` and `api.` subdomains of one domain), add its exact origin to `CORS_ORIGINS`, set `ADMIN_ORIGINS` to that origin only (admin writes from any other origin get `403`), and set `COOKIE_SECURE=true` on the backend.
- These files are copies of the frontend's and must be kept in step by hand: `src/app/globals.css`, `src/app/icon.svg`, `src/components/ui/{styles.ts,Dialog.tsx,StatusPill.tsx,icons.tsx}`, `src/components/forms/*` (including `useResetWhenHidden.ts`), `src/components/theme/*`, `src/lib/api.ts`, `src/lib/email.ts`. Each starts with a comment naming its source.
- The panel is marked `noindex` and its `robots.txt` disallows everything.
- Next keeps a page's state when you leave it. Pages that show one-time values (the 2FA key, recovery codes) clear them when left, so they are never shown again by going back.
