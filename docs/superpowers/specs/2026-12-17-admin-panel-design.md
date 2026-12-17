# Admin and Super Admin Panel: Design

**Date:** 2026-12-17
**Status:** Approved by the owner and implemented on 2026-12-17 (ADR-014).

## 1. Goal

Add an administration layer to SHRTO9 covering what exists today: users, short links and contact
messages. Three roles: `user`, `admin`, `super_admin`. The admin UI is a separate Next.js
application in `admin/` (port 3001) that talks to the existing FastAPI backend with the existing
cookie session. Click analytics, subscriptions and platform-wide settings are out of scope.

## 2. Existing pieces reused

- `get_current_user` (`backend/app/security.py`) loads the `users` row on every request, so role,
  blocked and deleted checks read database truth, never JWT claims.
- Cookie sessions (`shrto9_access`, HttpOnly, SameSite=Lax) are host-scoped, so `localhost:3001`
  shares them with `localhost:3000` locally. In production the admin app runs on its own subdomain
  and uses credentialed CORS, exactly as the frontend does today.
- `verify_csrf` (Origin allow-list plus double-submit token).
- Link soft delete (`links.deleted_at`), `link_status`, `410` HTML/JSON pages (`app/pages.py`).
- `link_queries.py` search helpers (`_escape_like` becomes public `escape_like`).
- Frontend design tokens (`globals.css`), `styles.ts`, `Dialog`, `StatusPill`, icons, `ThemeToggle`
  and `api.ts` are copied into `admin/` (no shared package).

## 3. Conflicts found during inspection

| Conflict | Resolution |
|---|---|
| `verify_csrf` only checks Origin when present; a missing Origin passes. | Origin becomes required on cookie-authenticated writes (4.4). Browsers always send Origin on cross-origin and same-origin `POST`/`PATCH`/`DELETE` fetches, so existing frontend flows are unaffected. Existing tests already send Origin through the client factory. |
| `link_status` returns only active, expired, deleted and has no owner context. | New `effective_link_status(link, owner, now)`; `link_status` gains `disabled` (4.7). |
| Redirect loads only the link row. | Redirect loads the owner with an outer join in the same query; no extra round trip. |
| `links.user_id` FK is `ON DELETE SET NULL`. | Users are soft-deleted, so this never fires; ownership history is preserved. |
| Audit FK with `ON DELETE SET NULL` would issue an UPDATE the append-only trigger rejects. | Audit FK uses `ON DELETE RESTRICT`, plus snapshots of email and role (3). |
| `users.email` is unique; soft-deleted rows keep it. | A deleted account's email cannot register again (`409`). Accepted for now; purge is a later decision. |
| `_get_owned_link` lets owners edit any non-deleted link. | `PATCH` refuses disabled links; `DELETE` stays allowed. |
| Logout does not revoke tokens (known issue). | Unchanged here. Blocked and deleted checks run on every request, so revocation by an admin is still immediate. |

## 4. Database: migration `0005_admin_roles`

Additive. Existing users become `user`.

| Table | Change |
|---|---|
| `users` | `role VARCHAR(16) NOT NULL DEFAULT 'user'`, check `role IN ('user','admin','super_admin')` |
| `users` | `blocked_at TIMESTAMPTZ NULL` |
| `users` | `deleted_at TIMESTAMPTZ NULL` (soft delete; row, email and links are kept) |
| `users` | `must_change_password BOOLEAN NOT NULL DEFAULT false` |
| `links` | `disabled_at TIMESTAMPTZ NULL` (moderation, distinct from owner delete) |
| `contact_messages` | `handled_at TIMESTAMPTZ NULL`, `handled_by BIGINT NULL REFERENCES users(id) ON DELETE SET NULL` |
| `admin_activity_logs` | new, below |

`admin_activity_logs`:

| Column | Type | Notes |
|---|---|---|
| `id` | BIGINT PK | |
| `admin_id` | BIGINT NOT NULL, FK `users.id` ON DELETE RESTRICT | no implicit UPDATE, so no trigger conflict |
| `admin_email` | VARCHAR(255) NOT NULL | snapshot |
| `admin_role` | VARCHAR(16) NOT NULL | snapshot |
| `action` | VARCHAR(40) NOT NULL | `user.block`, `user.unblock`, `user.delete`, `user.role`, `admin.create`, `admin.password_change`, `link.disable`, `link.enable`, `link.delete`, `message.handle`, `message.reopen`, `message.delete` |
| `target_type` | VARCHAR(20) NOT NULL | `user`, `link`, `message` |
| `target_id` | BIGINT NOT NULL | |
| `target_label` | VARCHAR(255) NOT NULL | email or short code snapshot |
| `details` | JSONB NOT NULL DEFAULT '{}' | non-sensitive, e.g. `{"from": "user", "to": "admin"}` (named `details` because `metadata` is reserved on SQLAlchemy models) |
| `created_at` | TIMESTAMPTZ NOT NULL DEFAULT now() | |

Indexes: `created_at`, `admin_id`, `action`.

Trigger `admin_activity_logs_append_only`, BEFORE UPDATE OR DELETE, raises an exception. Nothing in
the application updates or deletes log rows. The downgrade drops the trigger, function and table.

## 5. Backend

### 5.1 Layout

```
backend/app/
  authorization.py   require_admin, require_admin_for_write, require_super_admin(_for_write)
  cli.py             python -m app.cli grant-super-admin <email> | revoke-super-admin <email>
  admin/
    __init__.py
    routes.py        APIRouter(prefix="/api/v1/admin")
    schemas.py       request and response models
    queries.py       search, filter and paging SQL for users, links, messages, logs, stats
    audit.py         record_action(db, actor, action, target_type, target_id, label, details)
```

### 5.2 Authentication and roles

- `get_current_user`: `deleted_at` set answers `401 Authentication required.`; `blocked_at` set
  answers `403 This account has been blocked.`
- `get_optional_current_user` (anonymous shortening): blocked or deleted sessions fall back to
  anonymous, like stale cookies do today.
- Login: deleted accounts fail like unknown emails (`401 Invalid email or password.`, one Argon2
  verification either way). Blocked accounts answer `403 This account has been blocked.` only after
  the password matched.
- `require_admin`: role `admin` or `super_admin`, else `403 Admin access required.` When
  `must_change_password` is set, every admin endpoint except `GET /me` and `POST /password` answers
  `403 Password change required.`
- `require_super_admin`: role `super_admin`, else `403 Super admin access required.`
- Write variants build on `get_current_user_for_write` (CSRF plus Origin).
- Role changes take effect on the next request because the row is reloaded every time.
- `RegisterRequest`, `PreferencesUpdateRequest` and `UserResponse` are unchanged; no public endpoint
  reads or writes `role`. Unknown body fields are ignored by Pydantic; a test proves a `role` key on
  registration has no effect.

### 5.3 Super admin lifecycle: CLI only

- `python -m app.cli grant-super-admin <email>`: existing, non-deleted, non-blocked account.
- `python -m app.cli revoke-super-admin <email>`: sets role `user`; refuses for the last super admin.
- Print one line; exit code 1 on failure. No HTTP endpoint assigns or removes `super_admin`.
- CLI actions are not in `admin_activity_logs` (no acting admin account); they run on the server
  by the owner.

### 5.4 Origin enforcement

`verify_csrf` requires `Origin` on cookie-authenticated state-changing requests: missing answers
`403 Origin required.`, unlisted answers `403 Origin not allowed.` Bearer requests are unchanged.
`CORS_ORIGINS` lists explicit origins only; `.env.example` adds `http://localhost:3001`.

### 5.5 Admin endpoints (`/api/v1/admin`, admin or super admin)

Lists return `{items, total, page, page_size}`, `page_size` 1–100. Searches use `ILIKE` with
escaped wildcards. Every mutation writes one audit row in the same transaction as the change.

| Method and path | Rules |
|---|---|
| `GET /me` | Admin profile: id, name, email, role, must_change_password, created_at. |
| `POST /password` | `{current_password, new_password}`; new password follows registration rules and must differ; clears `must_change_password`. Audited, no password data. |
| `GET /stats` | Users: total, active, blocked, deleted, admins. Links: total, active, expired, disabled, deleted. Messages: total, open. Five newest users, five newest links. |
| `GET /users` | `search` (name, email), `role`, `state` (`active`, `blocked`, `deleted`, `all`), `sort` (`newest`, `oldest`, `name`, `email`), paging; link count per user. |
| `GET /users/{id}` | Profile, state, link counts by status. |
| `GET /users/{id}/links` | That user's links including disabled and deleted, paged. |
| `POST /users/{id}/block` | Target role `user`; super admins may also block `admin`. Not self, not deleted, not already blocked. |
| `POST /users/{id}/unblock` | Same role rules; must be blocked. |
| `DELETE /users/{id}` | Body `{confirm_email}` equals the target email (case-insensitive). Same role rules; not self; not already deleted. Sets `deleted_at`; links stay and stop redirecting (5.8). |
| `GET /links` | `search` (short code, original URL), `status` (`active`, `expired`, `disabled`, `deleted`, `owner_unavailable`, `all`), `owner_id`, `sort` (`newest`, `oldest`, `alias`), paging. Items carry `status`, `effective_status` and `owner {id, name, email, blocked, deleted}` or null. |
| `POST /links/{id}/disable` | Not deleted; not already disabled. |
| `POST /links/{id}/enable` | Must be disabled and not deleted. |
| `DELETE /links/{id}` | Soft delete; not already deleted. |
| `GET /messages` | `state` (`open`, `handled`, `all`; default `open`), `q` (name, email), paging. |
| `POST /messages/{id}/handled` | Sets `handled_at`, `handled_by`. |
| `POST /messages/{id}/reopen` | Clears both. |
| `DELETE /messages/{id}` | Hard delete: the message is visitor personal data with no purpose once handled. The audit row keeps id and topic only. |
| `GET /activity` | `q` (admin email or target label), `action`, paging, newest first. Read only. |

No endpoint may block, unblock, delete or change the role of a `super_admin` (`403`). Acting on
your own account and acting beyond your role (an admin moderating another admin) answer `403`;
state conflicts (already blocked, already deleted, same role) answer `409`; a mistyped confirmation
email answers `400`. Each comes with a message.

### 5.6 Super admin endpoints (`/api/v1/admin/super`)

| Method and path | Rules |
|---|---|
| `GET /admins` | All `admin` and `super_admin` accounts with state. |
| `POST /users/{id}/role` | Body `{role: "user" | "admin"}` (schema rejects other values). Target role `user` or `admin`, not self, not deleted, not blocked. No-op changes answer `409`. |
| `POST /admins` | Body `{name, email}`. Creates an account with role `admin`, `must_change_password=true` and a generated password (`secrets.token_urlsafe(15)`, 20 characters). The plaintext appears once in this response; it is never logged or stored. `409` if the email exists. |

Removing an admin: demote with `POST /users/{id}/role`, or soft-delete with `DELETE /users/{id}`.

### 5.7 Changes to existing backend files

- `models.py`: new columns, `AdminActivityLog`, `Role` literal.
- `security.py`: blocked and deleted checks; Origin required.
- `routes.py`: login checks; `PATCH /api/v1/links/{id}` answers
  `403 This link was disabled by a moderator and can't be edited.`; redirect uses effective status;
  `UNAVAILABLE_PAGES` gains `disabled` and `owner_unavailable`; `_to_link_response` reports
  `disabled`.
- `shortener.py`: `LinkStatus` gains `disabled`; `effective_link_status`.
- `link_queries.py`: public `escape_like`; owner's `status=active` filter excludes disabled links.
- `schemas.py`: `LinkResponse.status` gains `disabled`.
- `main.py`: include the admin router.
- `tests/conftest.py`: helper to create a user with a role and sign in.

### 5.8 Redirect precedence

First match wins. Non-active states answer `410` (HTML for browsers, JSON otherwise). Unknown codes
answer `404`.

| Order | Condition | `effective_status` | Visitor page title |
|---|---|---|---|
| 1 | `link.deleted_at` set | `deleted` | This short link was deleted |
| 2 | `link.disabled_at` set | `disabled` | This short link has been disabled |
| 3 | owner `deleted_at` or `blocked_at` set | `owner_unavailable` | This short link is unavailable |
| 4 | `expires_at <= now` | `expired` | This short link has expired |
| 5 | otherwise | `active` | `302` redirect |

Anonymous links skip step 3. The admin link list shows `status` (the link's own state) and, when
`effective_status` is `owner_unavailable`, an extra pill "Owner blocked" or "Owner deleted". The
`owner_unavailable` filter lists exactly those links.

## 6. Existing frontend (`frontend/`) touches

- `lib/links.ts`: `LinkStatus` gains `"disabled"`.
- Link display: "Disabled" pill (attention tone); edit action hidden for disabled links.
- `lib/auth.ts` `fetchCurrentUser`: `403` from `/auth/me` is treated as signed out.
- Login form already shows the API message; verified, not changed.

No public page is redesigned.

## 7. Admin application (`admin/`)

- Next.js 16.5.1, React 19.3.1, TypeScript strict, Tailwind 4 via `@tailwindcss/turbopack`, the
  same security headers and CSP as `frontend/`, `cacheComponents`. `npm run dev` uses port 3001.
- Env: `NEXT_PUBLIC_API_URL` (default `http://localhost:8000`), `NEXT_PUBLIC_ADMIN_URL` (default
  `http://localhost:3001`). `noindex` metadata and a `robots.txt` that disallows everything.
- Copied from `frontend/` and kept in sync by hand: theme tokens and base layer of `globals.css`,
  `ui/styles.ts`, `ui/Dialog.tsx`, `ui/StatusPill.tsx`, needed icons, `ui/Logo.tsx`,
  `theme/theme.ts`, `theme/ThemeToggle.tsx`, `lib/api.ts`, `forms/fields.tsx`, `forms/listbox.tsx`.
  Each copy starts with a comment naming its source.
- Pages:
  - `/login`: sign in, then `GET /admin/me`. A non-admin sees "This account has no admin access"
    and is logged out.
  - `/change-password`: forced when `must_change_password` is set; also linked from the sidebar.
  - `/`: overview stat cards, newest users, newest links.
  - `/users` and `/users/[id]`: table with search and filters; detail page with links and
    block, unblock and delete actions.
  - `/links`: search, status filter, owner pills, disable, enable, delete.
  - `/messages`: state filter, mark handled, reopen, delete.
  - `/activity`: audit list with a search (admin email or target) and an action filter.
  - `/super-admin`: admins list, create admin (temporary password shown once with a copy button),
    promote a user found by email, demote, remove. Not in an admin's nav; a direct visit shows
    "Super admin only". The backend enforces it regardless.
- `AdminAuthProvider` loads `/auth/me` (for the CSRF token), then `/admin/me`: no session goes to
  `/login`; `must_change_password` goes to `/change-password`; a `403` (signed in on the customer
  site with a non-admin account) goes to `/login` with a "no admin access" message.
- Layout mirrors the user dashboard: sticky sidebar, top bar with title and theme toggle, menu
  button below 1280px.
- Destructive actions use confirmation dialogs; deleting a user requires typing the email. Every
  table has loading, empty and error states.

## 8. Security summary

- Every admin route is protected by backend dependencies; the UI only hides what the backend forbids.
- Role, blocked and deleted state come from the database on each request; revocation is immediate.
- `super_admin` is granted and revoked only through the CLI.
- Self-block, self-delete and self-role-change are rejected.
- Public endpoints cannot set `role`.
- Cookie writes need an allowed Origin and the CSRF token.
- Temporary passwords: generated server-side, returned once, never logged or stored in plaintext.
- No admin response contains password hashes or tokens.
- The audit log is append-only, enforced by a database trigger.

## 9. Tests

Backend (`pytest` with the PostgreSQL fixtures): `tests/test_admin_access.py`,
`tests/test_admin_users.py`, `tests/test_admin_links_messages.py`, `tests/test_redirect_status.py`,
`tests/test_cli.py`.

- Permission matrix: anonymous `401`, user `403`, admin `200` on admin endpoints; admin `403`,
  super admin `200` on super endpoints.
- Promote then the target's next `/admin/me` is `200`; demote then it is `403` immediately.
- `role` in a register body is ignored; preferences cannot change role.
- Blocked: login `403`, existing session `403`, unblock restores access, anonymous shortening still
  works with a blocked cookie.
- Deleted: login `401`, existing session `401`, re-registration `409`.
- Admin cannot block or delete an admin or super admin; nobody can touch a super admin through the
  API; self-block, self-delete and self-role-change rejected.
- Delete requires the matching `confirm_email`.
- Created admin gets a password once and must change it before `GET /stats`.
- Redirect precedence: each row in 5.8, plus combinations (deleted and disabled; disabled and owner
  blocked; owner blocked and expired) and an anonymous expired link.
- Owner `PATCH` on a disabled link `403`; `DELETE` `204`.
- Each mutation writes one audit row with snapshots; SQL `UPDATE` and `DELETE` on the log table fail.
- Missing Origin on a cookie write `403`.
- CLI grant and revoke; last super admin refused.

Admin app: `npx tsc --noEmit`, `npm run lint`, `npm run build`, then Playwright: non-admin login,
forced password change, each page, block and unblock, disable and enable, promote and demote,
create admin, dark theme, 390px width. Existing frontend: `tsc`, lint, build, and a disabled link
on the dashboard.

## 10. Configuration and documentation

- `backend/.env.example`: `CORS_ORIGINS` adds `http://localhost:3001`.
- `admin/.env.example`: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_ADMIN_URL`.
- README: admin setup, ports, first super admin CLI, production origins and cookies.
- `docs/DECISIONS.md`: ADR-014.
- `docs/ARCHITECTURE.md`, `docs/PROJECT_STATUS.md`, `docs/DEVELOPMENT_PLAN.md` updated.
