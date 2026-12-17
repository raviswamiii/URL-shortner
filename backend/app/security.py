import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, Request, Response, status
from pwdlib import PasswordHash
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.models import User

ACCESS_COOKIE_NAME = "shrto9_access"
CSRF_COOKIE_NAME = "shrto9_csrf"
JWT_ALGORITHM = "HS256"
ACCOUNT_BLOCKED_MESSAGE = "This account has been blocked."

password_hasher = PasswordHash.recommended()

# Verified against when a login email is unknown, so failed logins take the same time whether
# or not the account exists (prevents discovering registered emails by timing).
DUMMY_PASSWORD_HASH = password_hasher.hash(secrets.token_urlsafe(32))


def hash_password(password: str) -> str:
    """Hash a plain-text password with Argon2."""
    return password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    """Verify a plain-text password against its stored Argon2 hash."""
    return password_hasher.verify(password, password_hash)


def create_access_token(user_id: int) -> str:
    """Create a signed, expiring JWT access token for a user ID."""
    now = datetime.now(UTC)
    expires_at = now + timedelta(minutes=settings.access_token_expire_minutes)
    payload = {
        "sub": str(user_id),
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=JWT_ALGORITHM)


def generate_csrf_token() -> str:
    """Generate a random CSRF double-submit token."""
    return secrets.token_urlsafe(32)


def set_auth_cookies(response: Response, access_token: str, csrf_token: str) -> None:
    """Attach HttpOnly session cookie and readable CSRF cookie."""
    max_age = settings.access_token_expire_minutes * 60
    response.set_cookie(
        key=ACCESS_COOKIE_NAME,
        value=access_token,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        max_age=max_age,
        path="/",
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=csrf_token,
        httponly=False,
        samesite="lax",
        secure=settings.cookie_secure,
        max_age=max_age,
        path="/",
    )


def clear_auth_cookies(response: Response) -> None:
    """Clear authentication and CSRF cookies on logout."""
    response.delete_cookie(
        key=ACCESS_COOKIE_NAME,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        path="/",
    )
    response.delete_cookie(
        key=CSRF_COOKIE_NAME,
        httponly=False,
        samesite="lax",
        secure=settings.cookie_secure,
        path="/",
    )


def verify_csrf(request: Request) -> None:
    """Enforce the Origin allow-list and double-submit CSRF token validation.

    Browsers send Origin on every cross-origin and same-origin POST, PATCH and DELETE, so a
    cookie-authenticated write without one did not come from our frontend or admin app.
    """
    origin = request.headers.get("origin")
    if not origin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Origin required.",
        )
    allowed = {item.rstrip("/") for item in settings.cors_origins_list}
    if origin.rstrip("/") not in allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Origin not allowed.",
        )

    cookie_csrf = request.cookies.get(CSRF_COOKIE_NAME)
    header_csrf = request.headers.get("x-csrf-token")
    if not cookie_csrf or not header_csrf or not secrets.compare_digest(cookie_csrf, header_csrf):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="CSRF verification failed.",
        )


def _extract_token(request: Request) -> tuple[str | None, bool]:
    """Return (token, from_cookie). Supports HttpOnly cookie now and Bearer for future API use."""
    cookie_token = request.cookies.get(ACCESS_COOKIE_NAME)
    if cookie_token:
        return cookie_token, True

    auth_header = request.headers.get("authorization")
    if auth_header and auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip(), False

    return None, False


def _decode_user_id(token: str) -> int:
    try:
        payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please log in again.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials.",
        ) from exc

    subject = payload.get("sub")
    if not isinstance(subject, str) or not subject.isdigit():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials.",
        )
    return int(subject)


async def get_current_user(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> User:
    """Require a valid authenticated session and return the current User."""
    token, _ = _extract_token(request)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    user_id = _decode_user_id(token)
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    # Read from the database on every request, so blocking, deletion and role changes made by an
    # admin apply to the very next request, whatever the token says.
    if user is None or user.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )
    if user.blocked_at is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=ACCOUNT_BLOCKED_MESSAGE,
        )
    return user


async def get_current_user_for_write(
    request: Request,
    user: Annotated[User, Depends(get_current_user)],
) -> User:
    """Require a signed-in user for a state-changing request.

    Browser sessions (cookie) must also pass the CSRF check; Bearer tokens can't be sent by
    another site automatically, so they skip it.
    """
    _, from_cookie = _extract_token(request)
    if from_cookie:
        verify_csrf(request)
    return user


async def get_optional_current_user(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> tuple[User | None, bool]:
    """Return (User, from_cookie) when valid credentials exist, or (None, False) otherwise.

    Expired or invalid cookies fall back to anonymous on public endpoints so visitors on the
    homepage shortener are not blocked by stale cookies.
    """
    token, from_cookie = _extract_token(request)
    if not token:
        return None, False

    try:
        user_id = _decode_user_id(token)
    except HTTPException:
        return None, False

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    # Blocked or deleted sessions count as anonymous here, like stale cookies.
    if user is None or user.deleted_at is not None or user.blocked_at is not None:
        return None, False

    return user, from_cookie
