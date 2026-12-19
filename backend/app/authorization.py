"""Role and 2FA checks for administrative endpoints (ADR-014, ADR-023).

Each dependency builds on `get_current_session`, which reloads the account from the database on
every request. Role changes, blocking and deletion therefore apply to the very next request; JWT
claims and anything the browser sends about roles are never trusted. Admin writes also go through
`get_admin_session_for_write`: besides the CSRF check, the Origin must be in `ADMIN_ORIGINS`.

With `ADMIN_TWO_FACTOR_ENABLED` on (it is off by default), admin access also needs two-factor
authentication: the session must carry the 2FA stamp of the account's current setup
(`app.two_factor.session_has_two_factor`). Every admin dependency then requires it unless it says
otherwise; only these are reachable with a password-only session:

- `GET /admin/me` (`PendingAdmin`), so the admin app knows which step to show;
- `POST /admin/password` (`PendingAdminWriter`), only while a password change is required;
- the 2FA setup and verify endpoints (`TwoFactorPendingAdminWriter`).
"""

from typing import Annotated

from fastapi import Depends, HTTPException, Request, status

from app.config import settings
from app.models import User
from app.security import (
    CurrentSession,
    get_current_session,
    get_current_session_for_write,
    verify_admin_origin,
)
from app.two_factor import session_has_two_factor

ADMIN_REQUIRED_MESSAGE = "Admin access required."
SUPER_ADMIN_REQUIRED_MESSAGE = "Super admin access required."
PASSWORD_CHANGE_REQUIRED_MESSAGE = "Password change required."
TWO_FACTOR_SETUP_REQUIRED_MESSAGE = "Two-factor setup required."
TWO_FACTOR_REQUIRED_MESSAGE = "Two-factor code required."
TWO_FACTOR_OFF_MESSAGE = "Two-factor authentication is switched off."


def _forbidden(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=detail)


async def require_two_factor_enabled() -> None:
    """404 for the 2FA endpoints while `ADMIN_TWO_FACTOR_ENABLED` is off: they don't exist then."""
    if not settings.admin_two_factor_enabled:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=TWO_FACTOR_OFF_MESSAGE)


def _check_admin(
    session: CurrentSession,
    *,
    allow_pending_password: bool = False,
    require_two_factor: bool = True,
) -> CurrentSession:
    user = session.user
    if not user.is_admin:
        raise _forbidden(ADMIN_REQUIRED_MESSAGE)
    # Admins created with a temporary password must replace it before doing anything else,
    # 2FA setup included; that one step needs no 2FA (the setup code comes after it).
    if user.must_change_password:
        if allow_pending_password:
            return session
        raise _forbidden(PASSWORD_CHANGE_REQUIRED_MESSAGE)
    if require_two_factor and settings.admin_two_factor_enabled:
        if user.totp_enabled_at is None:
            raise _forbidden(TWO_FACTOR_SETUP_REQUIRED_MESSAGE)
        if not session_has_two_factor(user, session.claims.mfa):
            raise _forbidden(TWO_FACTOR_REQUIRED_MESSAGE)
    return session


def check_admin_two_factor(session: CurrentSession) -> None:
    """For customer endpoints that change an account's credentials (`POST /account/password`):
    an admin account needs the same 2FA there as in the panel, so the password alone can't change
    an admin's password. No effect on other accounts, or while admin 2FA is switched off."""
    if session.user.is_admin:
        _check_admin(session, allow_pending_password=True)


async def get_admin_session_for_write(
    request: Request,
    session: Annotated[CurrentSession, Depends(get_current_session_for_write)],
) -> CurrentSession:
    """`get_current_session_for_write`, plus: only from the admin panel's origins."""
    verify_admin_origin(request)
    return session


def _check_super_admin(session: CurrentSession) -> User:
    user = _check_admin(session).user
    if user.role != "super_admin":
        raise _forbidden(SUPER_ADMIN_REQUIRED_MESSAGE)
    return user


async def require_admin(
    session: Annotated[CurrentSession, Depends(get_current_session)],
) -> User:
    """Admin or super admin with 2FA, for reads."""
    return _check_admin(session).user


async def require_admin_for_write(
    session: Annotated[CurrentSession, Depends(get_admin_session_for_write)],
) -> User:
    """Admin or super admin with 2FA, for writes (CSRF token and Origin checked)."""
    return _check_admin(session).user


async def require_admin_session(
    session: Annotated[CurrentSession, Depends(get_current_session)],
) -> CurrentSession:
    """Any admin or super admin session, before a password change or 2FA too (`GET /admin/me`)."""
    return _check_admin(session, allow_pending_password=True, require_two_factor=False)


async def require_admin_pending_password_for_write(
    session: Annotated[CurrentSession, Depends(get_admin_session_for_write)],
) -> CurrentSession:
    """Admin changing their own password: without 2FA only while a change is required."""
    return _check_admin(session, allow_pending_password=True)


async def require_admin_without_two_factor_for_write(
    session: Annotated[CurrentSession, Depends(get_admin_session_for_write)],
) -> CurrentSession:
    """Admin setting up or entering 2FA: needs the password changed, not 2FA itself."""
    return _check_admin(session, require_two_factor=False)


async def require_super_admin(
    session: Annotated[CurrentSession, Depends(get_current_session)],
) -> User:
    """Super admin with 2FA, for reads."""
    return _check_super_admin(session)


async def require_super_admin_for_write(
    session: Annotated[CurrentSession, Depends(get_admin_session_for_write)],
) -> User:
    """Super admin with 2FA, for writes (CSRF token and Origin checked)."""
    return _check_super_admin(session)


AdminUser = Annotated[User, Depends(require_admin)]
AdminWriter = Annotated[User, Depends(require_admin_for_write)]
PendingAdmin = Annotated[CurrentSession, Depends(require_admin_session)]
PendingAdminWriter = Annotated[CurrentSession, Depends(require_admin_pending_password_for_write)]
TwoFactorPendingAdminWriter = Annotated[
    CurrentSession, Depends(require_admin_without_two_factor_for_write)
]
SuperAdminUser = Annotated[User, Depends(require_super_admin)]
SuperAdminWriter = Annotated[User, Depends(require_super_admin_for_write)]
