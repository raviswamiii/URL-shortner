"""Branded domain names (Phase 7, ADR-018): what users type, and what arrives in `Host`.

Both are reduced to one form, lowercase ASCII without a port or trailing dot (international names
in their xn-- form), so the database only ever compares that form.
"""

import ipaddress
import re
from collections.abc import Iterable

from app.config import settings
from app.models import MAX_HOSTNAME_LENGTH

# Special-use names no public DNS can answer for (RFC 6761, 6762, 9476 and ICANN's .internal).
RESERVED_TLDS = frozenset(
    {"localhost", "local", "test", "invalid", "example", "internal", "arpa", "onion", "alt"}
)
MAX_INPUT_LENGTH = 300

_LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")
_TLD = re.compile(r"[a-z]{2,63}|xn--[a-z0-9-]{1,59}")
_HOST_HEADER = re.compile(
    r"(?:\[(?P<ipv6>[0-9A-Fa-f:.]+)\]|(?P<name>[A-Za-z0-9.-]+))(?::[0-9]{1,5})?"
)


class InvalidDomainError(ValueError):
    """The text isn't a domain that can be connected; the message is shown to the user."""


def own_hosts() -> frozenset[str]:
    """The app's own hosts, which nobody may connect (nor any of their subdomains)."""
    return settings.default_hosts | {settings.normalized_branded_domain_target}


def normalize_domain(raw: str, reserved_hosts: Iterable[str] | None = None) -> str:
    """The domain in stored form, or InvalidDomainError with a message for the user.

    `https://` and one trailing slash are accepted, because people paste addresses. A path, port,
    credentials, IP address, single label, special-use name, or the app's own hosts and their
    subdomains are refused.
    """
    value = raw.strip()
    if not value:
        raise InvalidDomainError("Enter a domain, like go.yourbrand.com.")
    if len(value) > MAX_INPUT_LENGTH:
        raise InvalidDomainError("That domain is too long.")
    for scheme in ("https://", "http://"):
        if value.lower().startswith(scheme):
            value = value[len(scheme) :]
            break
    value = value.removesuffix("/")
    if any(ch.isspace() or ch in "/\\?#@:[]%" for ch in value):
        raise InvalidDomainError(
            "Enter only the domain, without a path or port, like go.yourbrand.com."
        )
    value = value.removesuffix(".")
    try:
        hostname = value.encode("idna").decode("ascii").lower()
    except UnicodeError:
        raise InvalidDomainError("That isn't a valid domain name.") from None

    if len(hostname) > MAX_HOSTNAME_LENGTH:
        raise InvalidDomainError("That domain is too long.")
    labels = hostname.split(".")
    if len(labels) < 2:
        raise InvalidDomainError("Enter a full domain, like go.yourbrand.com.")
    if not all(_LABEL.fullmatch(label) for label in labels):
        raise InvalidDomainError(
            "A domain can use only letters, digits, hyphens and dots, and no part of it can start "
            "or end with a hyphen."
        )
    # The last part must look like a real ending; this also rules out IPv4 addresses.
    if not _TLD.fullmatch(labels[-1]):
        raise InvalidDomainError("That isn't a valid domain name.")
    if labels[-1] in RESERVED_TLDS:
        raise InvalidDomainError(
            "That domain only works on private networks, so it can't be verified."
        )
    reserved = own_hosts() if reserved_hosts is None else reserved_hosts
    if any(hostname == host or hostname.endswith(f".{host}") for host in reserved):
        raise InvalidDomainError("That domain belongs to SHRTO9 and can't be connected.")
    return hostname


def host_from_header(value: str | None) -> str | None:
    """The `Host` header in stored form (no port, lowercase, no trailing dot).

    None for a missing or malformed header, which then matches no domain. Never raises: the header
    comes from the client and only selects which domain's public links are looked up.
    """
    if not value or len(value) > MAX_INPUT_LENGTH:
        return None
    match = _HOST_HEADER.fullmatch(value.strip())
    if match is None:
        return None
    if match["ipv6"]:
        try:
            return str(ipaddress.IPv6Address(match["ipv6"]))
        except ValueError:
            return None
    name = match["name"].lower().removesuffix(".")
    if not name or len(name) > MAX_HOSTNAME_LENGTH or ".." in name or name.startswith("."):
        return None
    return name
