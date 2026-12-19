"""Who is calling an API endpoint: an API key or a browser session (ADR-020).

Only endpoints that use these dependencies accept API keys; every other endpoint refuses any
`Authorization` header (`app.security.refuse_api_credentials`). CORS is never relied on: every
request is authenticated here, whatever its origin.

- A request with `Authorization: Bearer <key>` is authenticated by the key alone, even if it also
  carries a session cookie. Browsers never attach this header by themselves, so key requests
  need no CSRF token. A missing, malformed, unknown or revoked key answers 401 and never falls
  back to the cookie or to an anonymous request.
- A request without that header uses the browser session, and writes also need the CSRF check.

Each key's account is read from the database on every request, so revoking a key, blocking or
deleting the account applies to the very next request.
"""

import hmac
import logging
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api_keys.keys import hash_api_key, looks_like_api_key
from app.client_ip import get_rate_limit_ip
from app.config import settings
from app.database import get_db
from app.models import ApiKey, User
from app.rate_limit import RateLimit, RateLimitCounter, RateLimitResult, RateLimits
from app.security import (
    ACCOUNT_BLOCKED_MESSAGE,
    get_current_user,
    get_optional_current_user,
    verify_csrf,
)

logger = logging.getLogger(__name__)

INVALID_KEY_MESSAGE = "Invalid or revoked API key."
MALFORMED_HEADER_MESSAGE = "Send your API key as: Authorization: Bearer <key>."
READ_ONLY_KEY_MESSAGE = "This API key is read-only. Use a key with full access to make changes."
# `last_used_at` is written at most this often per key.
LAST_USED_RESOLUTION = timedelta(minutes=1)
# Where the per-key limit result is kept for the response headers (see main.py).
RATE_LIMIT_STATE_KEY = "api_rate_limit"

# Per key: how many requests a program may make (shared by every worker, app/rate_limit.py).
api_key_rate_limiter = RateLimit("api-key", settings.api_key_rate_limit_per_minute, 60)
# Per IP: failed key attempts, so guessing costs time and can't flood the database.
api_key_failure_rate_limiter = RateLimit(
    "api-key-failures-ip", settings.api_key_failure_rate_limit_per_minute, 60
)

DbSession = Annotated[AsyncSession, Depends(get_db)]


def rate_limit_headers(result: RateLimitResult) -> dict[str, str]:
    """`X-RateLimit-*` headers for a key's budget, plus `Retry-After` once it has run out."""
    headers = {
        "X-RateLimit-Limit": str(result.limit),
        "X-RateLimit-Remaining": str(result.remaining),
    }
    if result.retry_after is not None:
        headers["Retry-After"] = str(result.retry_after)
    return headers


async def _failed_attempt(request: Request, limits: RateLimitCounter, detail: str) -> HTTPException:
    """401 for a bad key, or 429 once this IP has sent too many bad keys. Never echoes the key."""
    result = await api_key_failure_rate_limiter.hit(limits, get_rate_limit_ip(request))
    retry_after = result.retry_after
    if retry_after is not None:
        return HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many invalid API key attempts. Try again in {retry_after}s.",
            headers={"Retry-After": str(retry_after)},
        )
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


async def _bearer_key(request: Request, limits: RateLimitCounter) -> str | None:
    """The key from `Authorization: Bearer <key>`, or None when the header is absent."""
    header = request.headers.get("authorization")
    if header is None:
        return None
    scheme, _, value = header.strip().partition(" ")
    value = value.strip()
    if scheme.lower() != "bearer" or not value:
        raise await _failed_attempt(request, limits, MALFORMED_HEADER_MESSAGE)
    return value


async def _record_use(db: AsyncSession, api_key: ApiKey, now: datetime) -> None:
    """Note when the key was last used, at most once a minute. Best effort: a failure is logged."""
    if api_key.last_used_at is not None and now - api_key.last_used_at < LAST_USED_RESOLUTION:
        return
    try:
        await db.execute(update(ApiKey).where(ApiKey.id == api_key.id).values(last_used_at=now))
        await db.commit()
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        logger.warning("Couldn't record API key use: %s", type(exc).__name__)


async def _authenticate_key(
    request: Request, db: AsyncSession, limits: RateLimitCounter, key: str
) -> tuple[User, ApiKey]:
    """The account and key for a presented key, after the per-key rate limit."""
    if not looks_like_api_key(key):
        raise await _failed_attempt(request, limits, INVALID_KEY_MESSAGE)
    digest = hash_api_key(key)
    try:
        row = (
            await db.execute(
                select(ApiKey, User)
                .join(User, User.id == ApiKey.user_id)
                .where(ApiKey.key_hash == digest, ApiKey.revoked_at.is_(None))
            )
        ).one_or_none()
    except (SQLAlchemyError, OSError) as exc:
        logger.exception("Database error while checking an API key: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to check your API key right now.",
        ) from exc

    if row is None:
        raise await _failed_attempt(request, limits, INVALID_KEY_MESSAGE)
    api_key, user = row
    # The lookup already matched the digest; compared again in constant time all the same.
    if not hmac.compare_digest(api_key.key_hash, digest) or user.deleted_at is not None:
        raise await _failed_attempt(request, limits, INVALID_KEY_MESSAGE)
    if user.blocked_at is not None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=ACCOUNT_BLOCKED_MESSAGE)

    result = await api_key_rate_limiter.hit(limits, str(api_key.id))
    setattr(request.state, RATE_LIMIT_STATE_KEY, result)
    if not result.allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Rate limit reached for this API key. Try again in {result.retry_after}s.",
            headers=rate_limit_headers(result),
        )
    await _record_use(db, api_key, datetime.now(UTC))
    return user, api_key


def _require_full_access(api_key: ApiKey) -> None:
    if api_key.access != "full":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=READ_ONLY_KEY_MESSAGE)


async def require_api_reader(request: Request, db: DbSession, limits: RateLimits) -> User:
    """Reads: any live API key, or a browser session."""
    key = await _bearer_key(request, limits)
    if key is None:
        return await get_current_user(request, db)
    user, _ = await _authenticate_key(request, db, limits, key)
    return user


async def require_api_writer(request: Request, db: DbSession, limits: RateLimits) -> User:
    """Changes: an API key with full access, or a browser session that passes the CSRF check."""
    key = await _bearer_key(request, limits)
    if key is None:
        user = await get_current_user(request, db)
        verify_csrf(request)
        return user
    user, api_key = await _authenticate_key(request, db, limits, key)
    _require_full_access(api_key)
    return user


async def get_optional_link_creator(
    request: Request, db: DbSession, limits: RateLimits
) -> tuple[User | None, bool]:
    """Creating a link: a full-access key, a session, or nobody (anonymous, rate-limited).

    Returns (user, needs_csrf). A key request needs no CSRF token; a session request does.
    """
    key = await _bearer_key(request, limits)
    if key is None:
        return await get_optional_current_user(request, db)
    user, api_key = await _authenticate_key(request, db, limits, key)
    _require_full_access(api_key)
    return user, False


# The dependencies that let an endpoint accept API keys (the docs test looks for these).
API_KEY_DEPENDENCIES = (require_api_reader, require_api_writer, get_optional_link_creator)
# Of those, the ones that need a full-access key.
FULL_ACCESS_DEPENDENCIES = (require_api_writer, get_optional_link_creator)

ApiReader = Annotated[User, Depends(require_api_reader)]
ApiWriter = Annotated[User, Depends(require_api_writer)]
OptionalLinkCreator = Annotated[tuple[User | None, bool], Depends(get_optional_link_creator)]
