import hashlib
import hmac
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
# JWT claim holding a digest of the password hash the session was issued against.
CREDENTIAL_CLAIM = "cred"
ACCOUNT_BLOCKED_MESSAGE = "This account has been blocked."
API_KEY_NOT_ACCEPTED_MESSAGE = "API keys can't be used on this endpoint."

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


def credential_fingerprint(password_hash: str) -> str:
    """A short digest of the stored password hash, carried in every session token.

    Changing the password changes the hash (Argon2 salts each one), so every session issued
    before the change stops working. The digest reveals nothing about the password.
    """
    return hashlib.sha256(password_hash.encode()).hexdigest()[:32]


def create_access_token(user: User) -> str:
    """Create a signed, expiring JWT access token for a user, tied to their current password."""
    now = datetime.now(UTC)
    expires_at = now + timedelta(minutes=settings.access_token_expire_minutes)
    payload = {
        "sub": str(user.id),
        CREDENTIAL_CLAIM: credential_fingerprint(user.password_hash),
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=JWT_ALGORITHM)


def generate_csrf_token() -> str:
    """Generate a random CSRF double-submit token."""
    return secrets.token_urlsafe(32)


def set_access_cookie(response: Response, access_token: str) -> None:
    """Attach the HttpOnly session cookie (the CSRF cookie is left as it is)."""
    response.set_cookie(
        key=ACCESS_COOKIE_NAME,
        value=access_token,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        max_age=settings.access_token_expire_minutes * 60,
        path="/",
    )


def set_auth_cookies(response: Response, access_token: str, csrf_token: str) -> None:
    """Attach HttpOnly session cookie and readable CSRF cookie."""
    max_age = settings.access_token_expire_minutes * 60
    set_access_cookie(response, access_token)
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


def _session_token(request: Request) -> str | None:
    """The browser session token. Sessions live only in the HttpOnly cookie (ADR-010).

    `Authorization: Bearer` carries API keys, never session tokens (ADR-020).
    """
    return request.cookies.get(ACCESS_COOKIE_NAME) or None


def refuse_api_credentials(request: Request) -> None:
    """401 when a request sends an `Authorization` header to an endpoint that only takes sessions.

    API keys work only on the endpoints that opt in (`app.api_keys.auth`); everywhere else a key,
    or any other `Authorization` value, is refused instead of being ignored.
    """
    if request.headers.get("authorization") is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=API_KEY_NOT_ACCEPTED_MESSAGE,
        )


def _decode_token(token: str) -> tuple[int, str]:
    """Return (user id, credential fingerprint) from a valid token, or raise 401."""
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
    fingerprint = payload.get(CREDENTIAL_CLAIM)
    if not isinstance(subject, str) or not subject.isdigit() or not isinstance(fingerprint, str):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials.",
        )
    return int(subject), fingerprint


def _session_matches(user: User, fingerprint: str) -> bool:
    """False once the password has changed since the token was issued."""
    return hmac.compare_digest(credential_fingerprint(user.password_hash), fingerprint)


async def get_current_user(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> User:
    """Require a valid browser session and return the current User (API keys refused)."""
    refuse_api_credentials(request)
    token = _session_token(request)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    user_id, fingerprint = _decode_token(token)
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    # Read from the database on every request, so blocking, deletion and role changes made by an
    # admin apply to the very next request, whatever the token says.
    if user is None or user.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )
    if not _session_matches(user, fingerprint):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please log in again.",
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
    """Require a signed-in browser session that also passes the Origin and CSRF checks."""
    verify_csrf(request)
    return user


async def get_optional_current_user(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> tuple[User | None, bool]:
    """Return (User, True) for a valid session cookie, or (None, False) otherwise.

    Expired or invalid cookies fall back to anonymous on public endpoints so visitors on the
    homepage shortener are not blocked by stale cookies. An `Authorization` header never falls
    back to anonymous: endpoints that take API keys check it first (`app.api_keys.auth`).
    """
    refuse_api_credentials(request)
    token = _session_token(request)
    from_cookie = True
    if not token:
        return None, False

    try:
        user_id, fingerprint = _decode_token(token)
    except HTTPException:
        return None, False

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    # Blocked, deleted and outdated sessions count as anonymous here, like stale cookies.
    if (
        user is None
        or user.deleted_at is not None
        or user.blocked_at is not None
        or not _session_matches(user, fingerprint)
    ):
        return None, False

    return user, from_cookie
