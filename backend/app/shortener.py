import re
import secrets
import string
from collections.abc import Callable, Iterable
from datetime import datetime
from typing import Literal
from urllib.parse import urlsplit

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import Link, User

BASE62_ALPHABET = string.digits + string.ascii_lowercase + string.ascii_uppercase
SHORT_CODE_LENGTH = 7
MAX_GENERATION_ATTEMPTS = 5
MAX_URL_LENGTH = 2048
# Letters, digits, `.`, `-`, `_`, `:` (bracketed IPv6) and any non-ASCII letter (IDN). `urlsplit`
# already lowercases the host.
_HOST_CHARACTERS = re.compile(r"(?:[a-z0-9._:-]|[^\x00-\x7f])+")
# Paths the API serves itself, plus words likely to be confused with the product's own pages.
# Compared case-insensitively, for generated codes and custom aliases alike.
RESERVED_CODES = frozenset(
    {
        "health",
        "docs",
        "redoc",
        "openapi.json",
        "api",
        "admin",
        "account",
        "dashboard",
        "login",
        "logout",
        "register",
        "signup",
        "settings",
        "static",
        "assets",
        "favicon.ico",
        "robots.txt",
        "sitemap.xml",
    }
)

MIN_ALIAS_LENGTH = 3
MAX_ALIAS_LENGTH = 50
# Letters, digits, "-" and "_", starting and ending with a letter or digit.
ALIAS_PATTERN = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9_-]*[A-Za-z0-9])?$")

MAX_TAGS_PER_LINK = 10
MAX_TAG_LENGTH = 32
TAG_PATTERN = re.compile(r"^[a-z0-9][a-z0-9 _-]*$")

# The link's own state, shown to its owner and to admins.
LinkStatus = Literal["active", "expired", "disabled", "deleted"]
# What a visitor gets: also covers links whose owner was blocked or deleted (ADR-014).
EffectiveLinkStatus = Literal["active", "expired", "disabled", "deleted", "owner_unavailable"]


class ShortCodeGenerationError(RuntimeError):
    """Raised when a unique short code cannot be allocated after retries."""


class AliasTakenError(ValueError):
    """Raised when a requested custom alias already belongs to another link."""


def validate_alias(raw_alias: str) -> str:
    """Validate a custom alias and return it trimmed. Aliases are case-sensitive."""
    alias = raw_alias.strip()
    if not MIN_ALIAS_LENGTH <= len(alias) <= MAX_ALIAS_LENGTH:
        raise ValueError(f"Alias must be {MIN_ALIAS_LENGTH}–{MAX_ALIAS_LENGTH} characters long.")
    if not ALIAS_PATTERN.match(alias):
        raise ValueError(
            "Use letters, numbers, hyphens and underscores, "
            "starting and ending with a letter or number."
        )
    if alias.lower() in RESERVED_CODES:
        raise ValueError("That alias is reserved. Choose another one.")
    return alias


def normalize_tags(raw_tags: Iterable[str]) -> list[str]:
    """Trim, lowercase and de-duplicate tags (keeping their order), enforcing the tag rules."""
    tags: list[str] = []
    for raw_tag in raw_tags:
        tag = " ".join(raw_tag.split()).lower()
        if not tag or tag in tags:
            continue
        if len(tag) > MAX_TAG_LENGTH:
            raise ValueError(f"Tags must be {MAX_TAG_LENGTH} characters or fewer.")
        if not TAG_PATTERN.match(tag):
            raise ValueError("Tags may use letters, numbers, spaces, hyphens and underscores.")
        tags.append(tag)
    if len(tags) > MAX_TAGS_PER_LINK:
        raise ValueError(f"Add up to {MAX_TAGS_PER_LINK} tags per link.")
    return tags


def link_status(link: Link, now: datetime) -> LinkStatus:
    """Return the link's own state at the given moment: deleted, disabled, expired or active."""
    if link.deleted_at is not None:
        return "deleted"
    if link.disabled_at is not None:
        return "disabled"
    if link.expires_at is not None and link.expires_at <= now:
        return "expired"
    return "active"


def owner_is_unavailable(owner: User | None) -> bool:
    """True when the link's owner account is blocked or deleted. Anonymous links have no owner."""
    return owner is not None and (owner.blocked_at is not None or owner.deleted_at is not None)


def effective_link_status(link: Link, owner: User | None, now: datetime) -> EffectiveLinkStatus:
    """Whether a visitor is redirected, and why not. The first matching rule wins:

    1. deleted, 2. disabled by a moderator, 3. owner blocked or deleted, 4. expired, 5. active.
    """
    if link.deleted_at is not None:
        return "deleted"
    if link.disabled_at is not None:
        return "disabled"
    if owner_is_unavailable(owner):
        return "owner_unavailable"
    if link.expires_at is not None and link.expires_at <= now:
        return "expired"
    return "active"


def validate_destination_url(
    raw_url: str,
    short_base_url: str = settings.normalized_short_base_url,
) -> str:
    """Validate and normalize a destination URL for shortening."""
    url = raw_url.strip()
    if not url:
        raise ValueError("Enter a web address to shorten.")
    if len(url) > MAX_URL_LENGTH:
        raise ValueError(f"URL must be {MAX_URL_LENGTH} characters or fewer.")
    if any(ch.isspace() or ord(ch) < 32 for ch in url):
        raise ValueError("URL must not contain spaces or control characters.")

    parsed = urlsplit(url)
    if parsed.scheme.lower() not in {"http", "https"}:
        raise ValueError("URL must start with http:// or https://.")
    if parsed.username or parsed.password:
        raise ValueError("URL must not include embedded credentials.")

    hostname = parsed.hostname
    if not hostname or "." not in hostname or hostname.startswith(".") or hostname.endswith("."):
        raise ValueError("Enter a valid domain name, like https://example.com/page.")
    # Browsers percent-decode a host and rewrite some punctuation before using it
    # (`127.0.0.1%2e` is visited as 127.0.0.1), so every later check would judge a different host
    # from the one visited. Only plain host characters pass; international names stay allowed.
    if not _HOST_CHARACTERS.fullmatch(hostname):
        raise ValueError("Enter a valid domain name, like https://example.com/page.")

    short_hostname = urlsplit(short_base_url).hostname
    if short_hostname and _canonical_host(hostname) == _canonical_host(short_hostname):
        raise ValueError("Cannot shorten a URL pointing to this service.")

    return url


def _canonical_host(hostname: str) -> str:
    """Lowercase a hostname and drop a leading "www." so variants of one site compare equal."""
    return hostname.lower().removeprefix("www.")


def generate_short_code(length: int = SHORT_CODE_LENGTH) -> str:
    """Generate a cryptographically random Base62 short code."""
    while True:
        code = "".join(secrets.choice(BASE62_ALPHABET) for _ in range(length))
        if code.lower() not in RESERVED_CODES:
            return code


def build_short_url(
    short_code: str,
    base_url: str = settings.normalized_short_base_url,
) -> str:
    """Construct the full public short URL for a short code."""
    return f"{base_url.rstrip('/')}/{short_code}"


def short_url_on(short_code: str, hostname: str | None) -> str:
    """The short URL on a branded domain (always HTTPS), or on the default domain."""
    if hostname is None:
        return build_short_url(short_code)
    return build_short_url(short_code, f"https://{hostname}")


def link_short_url(link: Link) -> str:
    return short_url_on(link.short_code, link.domain.hostname if link.domain else None)


async def create_short_link(
    db: AsyncSession,
    original_url: str,
    user_id: int | None = None,
    code_generator: Callable[[], str] = generate_short_code,
    *,
    alias: str | None = None,
    tags: list[str] | None = None,
    expires_at: datetime | None = None,
    domain_id: int | None = None,
) -> Link:
    """Persist a Link with a short code that is unique on its domain.

    A custom alias is used as-is and raises AliasTakenError if it exists on that domain;
    generated codes are retried when they collide.
    """

    def build(short_code: str) -> Link:
        return Link(
            short_code=short_code,
            original_url=original_url,
            user_id=user_id,
            tags=list(tags or []),
            expires_at=expires_at,
            domain_id=domain_id,
        )

    if alias is not None:
        link = build(alias)
        db.add(link)
        try:
            await db.commit()
        except IntegrityError as exc:
            await db.rollback()
            raise AliasTakenError("That alias is already taken. Choose another one.") from exc
        await db.refresh(link)
        return link

    for _ in range(MAX_GENERATION_ATTEMPTS):
        link = build(code_generator())
        db.add(link)
        try:
            await db.commit()
            await db.refresh(link)
            return link
        except IntegrityError:
            await db.rollback()

    raise ShortCodeGenerationError("Unable to generate a unique short code. Please try again.")
