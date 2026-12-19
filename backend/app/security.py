import hashlib
import hmac
import re
import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated, NamedTuple

import jwt
from fastapi import Depends, HTTPException, Request, Response, status
from pwdlib import PasswordHash
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.models import MAX_SESSION_ID_LENGTH, RevokedSession, User

ACCESS_COOKIE_NAME = "shrto9_access"
CSRF_COOKIE_NAME = "shrto9_csrf"
JWT_ALGORITHM = "HS256"
# JWT claim holding a digest of the password hash the session was issued against.
CREDENTIAL_CLAIM = "cred"
# JWT claim of a session that passed the admin 2FA check (ADR-023): see `create_access_token`.
MFA_CLAIM = "mfa"
# Every session token must carry these; older tokens without an id (`jti`) are refused.
REQUIRED_CLAIMS = ["sub", CREDENTIAL_CLAIM, "jti", "iat", "exp"]
SESSION_EXPIRED_MESSAGE = "Session expired. Please log in again."
INVALID_SESSION_MESSAGE = "Invalid authentication credentials."
ACCOUNT_BLOCKED_MESSAGE = "This account has been blocked."
API_KEY_NOT_ACCEPTED_MESSAGE = "API keys can't be used on this endpoint."
# Known-device cookie (ADR-023): see `set_device_cookie`.
DEVICE_COOKIE_NAME = "shrto9_device"
DEVICE_COOKIE_LIFETIME = timedelta(days=90)
# Its own key, derived from the JWT secret, so a device signature can never pass as a token.
_DEVICE_KEY = hashlib.sha256(b"shrto9 device cookie|" + settings.jwt_secret_key.encode()).digest()
_DEVICE_COOKIE_PATTERN = re.compile(
    r"(?P<user_id>[0-9]{1,18})\.(?P<issued_at>[0-9]{1,12})\.(?P<signature>[0-9a-f]{64})"
)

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


def create_access_token(user: User, *, mfa: str | None = None) -> str:
    """Create a signed, expiring JWT access token for a user, tied to their current password.

    `jti` is a random id that logout stores in `revoked_sessions`, so copies of the token stop
    working too (ADR-023). `mfa` marks a session that passed the admin 2FA check
    (`app.two_factor.mfa_stamp`); it is left out of password-only sessions.
    """
    now = datetime.now(UTC)
    expires_at = now + timedelta(minutes=settings.access_token_expire_minutes)
    payload: dict[str, str | int] = {
        "sub": str(user.id),
        CREDENTIAL_CLAIM: credential_fingerprint(user.password_hash),
        "jti": secrets.token_urlsafe(16),
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    if mfa is not None:
        payload[MFA_CLAIM] = mfa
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


def _device_signature(user_id: int, issued_at: int) -> str:
    return hmac.new(_DEVICE_KEY, f"{user_id}.{issued_at}".encode(), hashlib.sha256).hexdigest()


def set_device_cookie(response: Response, user_id: int) -> None:
    """Remember that this browser signed in to the account (ADR-023), for 90 days.

    The cookie holds the account id, when it was issued and an HMAC; the database stores
    nothing. A browser that brings it skips the account-wide failed-login limit, so an attack
    from many addresses can't lock the owner out of a browser they used before. It grants no
    access by itself and survives logout on purpose.
    """
    issued_at = int(datetime.now(UTC).timestamp())
    response.set_cookie(
        key=DEVICE_COOKIE_NAME,
        value=f"{user_id}.{issued_at}.{_device_signature(user_id, issued_at)}",
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        max_age=int(DEVICE_COOKIE_LIFETIME.total_seconds()),
        path="/",
    )


def is_known_device(request: Request, user_id: int) -> bool:
    """Whether the request brings a valid, unexpired device cookie for this account."""
    match = _DEVICE_COOKIE_PATTERN.fullmatch(request.cookies.get(DEVICE_COOKIE_NAME, ""))
    if match is None or int(match["user_id"]) != user_id:
        return False
    issued_at, signature = int(match["issued_at"]), match["signature"]
    age = datetime.now(UTC).timestamp() - issued_at
    if not 0 <= age <= DEVICE_COOKIE_LIFETIME.total_seconds():
        return False
    return hmac.compare_digest(signature, _device_signature(user_id, issued_at))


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


def verify_admin_origin(request: Request) -> None:
    """Admin writes come only from the admin panel's origins (`ADMIN_ORIGINS`), on top of
    `verify_csrf`. The customer site shares the session cookie, so without this a script running
    there could act for a signed-in admin."""
    origin = (request.headers.get("origin") or "").rstrip("/")
    if origin not in {item.rstrip("/") for item in settings.admin_origins_list}:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Origin not allowed.")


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


class SessionClaims(NamedTuple):
    user_id: int
    fingerprint: str
    session_id: str
    expires_at: datetime
    # The 2FA stamp of a session that passed the admin 2FA check, else None.
    mfa: str | None = None


class CurrentSession(NamedTuple):
    """The signed-in account and the claims of the session token it signed in with."""

    user: User
    claims: SessionClaims


def _decode_token(token: str) -> SessionClaims:
    """The claims of a validly signed, unexpired token with every required claim, or 401.

    Doesn't check revocation: `_read_session` does, and every session check goes through it.
    """
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[JWT_ALGORITHM],
            options={"require": REQUIRED_CLAIMS},
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail=SESSION_EXPIRED_MESSAGE
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail=INVALID_SESSION_MESSAGE
        ) from exc

    subject = payload["sub"]
    fingerprint = payload[CREDENTIAL_CLAIM]
    session_id = payload["jti"]
    mfa = payload.get(MFA_CLAIM)
    if (
        not isinstance(subject, str)
        or not subject.isdigit()
        or not isinstance(fingerprint, str)
        or not isinstance(session_id, str)
        or not 0 < len(session_id) <= MAX_SESSION_ID_LENGTH
        or not (mfa is None or isinstance(mfa, str))
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail=INVALID_SESSION_MESSAGE
        )
    expires_at = datetime.fromtimestamp(payload["exp"], UTC)
    return SessionClaims(int(subject), fingerprint, session_id, expires_at, mfa)


async def _read_session(db: AsyncSession, token: str) -> SessionClaims:
    """Decode a session token and refuse it (401) if it was ended at logout.

    The one place session tokens are accepted: `get_current_session` (and `get_current_user`,
    built on it) and `get_optional_current_user` call it, and every other session check (roles,
    API-key endpoints) goes through those.
    """
    claims = _decode_token(token)
    revoked = await db.scalar(
        select(RevokedSession.jti).where(RevokedSession.jti == claims.session_id)
    )
    if revoked is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail=SESSION_EXPIRED_MESSAGE
        )
    return claims


async def revoke_session(db: AsyncSession, claims: SessionClaims) -> None:
    """Add a session to `revoked_sessions` (not committed), so it and its copies stop working.

    Also used when a session is replaced by a new one, such as after the admin 2FA check.
    """
    await db.execute(
        insert(RevokedSession)
        .values(jti=claims.session_id, expires_at=claims.expires_at)
        .on_conflict_do_nothing(index_elements=[RevokedSession.jti])
    )


async def end_session(request: Request, db: AsyncSession) -> None:
    """Revoke the request's session token, so copies of it stop working too (ADR-023).

    Nothing to do for a missing, invalid or expired token. Rows of tokens that have expired
    anyway are deleted here, so the table only holds sessions that could still be used.
    Commits; database errors are left to the caller.
    """
    token = _session_token(request)
    if not token:
        return
    try:
        claims = _decode_token(token)
    except HTTPException:
        return
    await revoke_session(db, claims)
    await db.execute(delete(RevokedSession).where(RevokedSession.expires_at < datetime.now(UTC)))
    await db.commit()


def _session_matches(user: User, fingerprint: str) -> bool:
    """False once the password has changed since the token was issued."""
    return hmac.compare_digest(credential_fingerprint(user.password_hash), fingerprint)


async def get_current_session(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> CurrentSession:
    """Require a valid browser session; return the account and the session's claims.

    Admin checks use the claims (the 2FA stamp, the session id); everything else only needs
    the account (`get_current_user`).
    """
    refuse_api_credentials(request)
    token = _session_token(request)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    claims = await _read_session(db, token)
    result = await db.execute(select(User).where(User.id == claims.user_id))
    user = result.scalar_one_or_none()
    # Read from the database on every request, so blocking, deletion and role changes made by an
    # admin apply to the very next request, whatever the token says.
    if user is None or user.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )
    if not _session_matches(user, claims.fingerprint):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail=SESSION_EXPIRED_MESSAGE
        )
    if user.blocked_at is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=ACCOUNT_BLOCKED_MESSAGE,
        )
    return CurrentSession(user, claims)


async def get_current_session_for_write(
    request: Request,
    session: Annotated[CurrentSession, Depends(get_current_session)],
) -> CurrentSession:
    """`get_current_session`, plus the Origin and CSRF checks for writes."""
    verify_csrf(request)
    return session


async def get_current_user(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> User:
    """Require a valid browser session and return the current User (API keys refused)."""
    return (await get_current_session(request, db)).user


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
        claims = await _read_session(db, token)
    except HTTPException:
        return None, False

    result = await db.execute(select(User).where(User.id == claims.user_id))
    user = result.scalar_one_or_none()
    # Blocked, deleted, ended and outdated sessions count as anonymous here, like stale cookies.
    if (
        user is None
        or user.deleted_at is not None
        or user.blocked_at is not None
        or not _session_matches(user, claims.fingerprint)
    ):
        return None, False

    return user, from_cookie
