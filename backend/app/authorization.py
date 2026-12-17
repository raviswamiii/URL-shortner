"""Role checks for administrative endpoints (ADR-014).

Each dependency builds on `get_current_user`, which reloads the account from the database on every
request. Role changes, blocking and deletion therefore apply to the very next request; JWT claims
and anything the browser sends about roles are never trusted.
"""

from typing import Annotated

from fastapi import Depends, HTTPException, status

from app.models import User
from app.security import get_current_user, get_current_user_for_write

ADMIN_REQUIRED_MESSAGE = "Admin access required."
SUPER_ADMIN_REQUIRED_MESSAGE = "Super admin access required."
PASSWORD_CHANGE_REQUIRED_MESSAGE = "Password change required."


def _forbidden(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=detail)


def _check_admin(user: User, *, allow_pending_password: bool = False) -> User:
    if not user.is_admin:
        raise _forbidden(ADMIN_REQUIRED_MESSAGE)
    # Admins created with a temporary password must replace it before doing anything else.
    if user.must_change_password and not allow_pending_password:
        raise _forbidden(PASSWORD_CHANGE_REQUIRED_MESSAGE)
    return user


def _check_super_admin(user: User) -> User:
    _check_admin(user)
    if user.role != "super_admin":
        raise _forbidden(SUPER_ADMIN_REQUIRED_MESSAGE)
    return user


async def require_admin(user: Annotated[User, Depends(get_current_user)]) -> User:
    """Admin or super admin, for reads."""
    return _check_admin(user)


async def require_admin_for_write(
    user: Annotated[User, Depends(get_current_user_for_write)],
) -> User:
    """Admin or super admin, for writes (CSRF token and Origin checked)."""
    return _check_admin(user)


async def require_admin_pending_password(
    user: Annotated[User, Depends(get_current_user)],
) -> User:
    """Admin or super admin, even before a required password change (`GET /admin/me`)."""
    return _check_admin(user, allow_pending_password=True)


async def require_admin_pending_password_for_write(
    user: Annotated[User, Depends(get_current_user_for_write)],
) -> User:
    """Admin or super admin changing their own password, even while a change is required."""
    return _check_admin(user, allow_pending_password=True)


async def require_super_admin(user: Annotated[User, Depends(get_current_user)]) -> User:
    """Super admin only, for reads."""
    return _check_super_admin(user)


async def require_super_admin_for_write(
    user: Annotated[User, Depends(get_current_user_for_write)],
) -> User:
    """Super admin only, for writes (CSRF token and Origin checked)."""
    return _check_super_admin(user)


AdminUser = Annotated[User, Depends(require_admin)]
AdminWriter = Annotated[User, Depends(require_admin_for_write)]
PendingAdmin = Annotated[User, Depends(require_admin_pending_password)]
PendingAdminWriter = Annotated[User, Depends(require_admin_pending_password_for_write)]
SuperAdminUser = Annotated[User, Depends(require_super_admin)]
SuperAdminWriter = Annotated[User, Depends(require_super_admin_for_write)]
