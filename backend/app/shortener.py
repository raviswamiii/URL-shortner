import secrets
import string
from collections.abc import Callable
from urllib.parse import urlsplit

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import Link

BASE62_ALPHABET = string.digits + string.ascii_lowercase + string.ascii_uppercase
SHORT_CODE_LENGTH = 7
MAX_GENERATION_ATTEMPTS = 5
MAX_URL_LENGTH = 2048
RESERVED_CODES = frozenset({"health", "docs", "redoc", "openapi.json", "api"})


class ShortCodeGenerationError(RuntimeError):
    """Raised when a unique short code cannot be allocated after retries."""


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


async def create_short_link(
    db: AsyncSession,
    original_url: str,
    user_id: int | None = None,
    code_generator: Callable[[], str] = generate_short_code,
) -> Link:
    """Persist a Link with a unique short code, retrying if a code collides."""
    for _ in range(MAX_GENERATION_ATTEMPTS):
        link = Link(short_code=code_generator(), original_url=original_url, user_id=user_id)
        db.add(link)
        try:
            await db.commit()
            await db.refresh(link)
            return link
        except IntegrityError:
            await db.rollback()

    raise ShortCodeGenerationError("Unable to generate a unique short code. Please try again.")
