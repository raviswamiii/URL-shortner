"""API key values: generating them, the digest that is stored, and the prefix shown in lists.

A key is `shrto9_` followed by 43 URL-safe characters (256 random bits). Only its SHA-256 digest
is stored. A fast hash is enough here, unlike passwords: the key is random, not chosen by a
person, so it can't be guessed from a list of likely values.
"""

import hashlib
import re
from datetime import datetime
from secrets import token_urlsafe
from typing import cast

from sqlalchemy import CursorResult, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import API_KEY_PREFIX_LENGTH, ApiKey

API_KEY_SCHEME = "shrto9_"
_SECRET_BYTES = 32
_API_KEY_PATTERN = re.compile(r"shrto9_[A-Za-z0-9_-]{43}")


def generate_api_key() -> str:
    """A new key from the operating system's cryptographically secure generator (`secrets`)."""
    return API_KEY_SCHEME + token_urlsafe(_SECRET_BYTES)


def looks_like_api_key(value: str) -> bool:
    """True when `value` has the shape of one of our keys (checked before any database lookup)."""
    return _API_KEY_PATTERN.fullmatch(value) is not None


def hash_api_key(key: str) -> str:
    """The stored digest of a key (64 hex characters)."""
    return hashlib.sha256(key.encode("ascii")).hexdigest()


def key_prefix(key: str) -> str:
    """The start of a key, kept in clear so its owner can tell their keys apart."""
    return key[:API_KEY_PREFIX_LENGTH]


async def revoke_all_api_keys(db: AsyncSession, user_id: int, now: datetime) -> int:
    """Revoke every live key of the account; returns how many. The caller commits."""
    result = cast(
        CursorResult,
        await db.execute(
            update(ApiKey)
            .where(ApiKey.user_id == user_id, ApiKey.revoked_at.is_(None))
            .values(revoked_at=now)
        ),
    )
    return result.rowcount or 0
