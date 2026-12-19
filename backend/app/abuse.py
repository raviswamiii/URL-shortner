"""Destinations a short link may not point to (Phase 10, ADR-023).

Checked when a destination is new: creating a link (signed in, API key or anonymous), changing a
link's destination, and setting a branded domain's root or not-found redirect. Existing links are
never re-checked or disabled, and saving a link without changing its destination keeps working
even if its destination would be refused today. A refused destination answers 422 with a plain
message.

Refused:
- IP addresses that are not public (private, loopback, link-local such as the cloud metadata
  address 169.254.169.254, shared, reserved, multicast, unspecified), in every spelling browsers
  accept: `127.1`, `0x7f.0.0.1`, `017700000001`, `2130706433`, and IPv4 inside IPv6
  (`[::ffff:127.0.0.1]`, 6to4 and the NAT64 prefix `64:ff9b::/96`).
- Names only private networks use: `localhost`, `.local`, `.internal`, `.home.arpa`, `.lan`,
  and the other special-use endings in `LOCAL_TLDS`.
- SHRTO9's own hosts and their subdomains, and every verified branded domain: links to our own
  short links would chain or loop.
- Other URL shorteners (a built-in list): a chain of short links hides the real destination.
- Domains an admin blocked (`blocked_domains`), with all their subdomains.

Not done on purpose: DNS lookups (slow, and the answer can change right after the check; the
server never fetches the destination anyway) and look-alike domain detection (too many false
positives).
"""

import ipaddress
import re
from urllib.parse import urlsplit

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.domains.hostnames import RESERVED_TLDS, own_hosts
from app.domains.queries import verified_domain_id
from app.models import BlockedDomain

PRIVATE_ADDRESS = "Links to private or local network addresses aren't allowed."
INVALID_ADDRESS = "Enter a valid domain name, like https://example.com/page."
OWN_HOST = "Link to the final address, not to another SHRTO9 short link."
OTHER_SHORTENER = "Link to the final address instead of another short link."
BLOCKED_DOMAIN = "Links to this domain aren't allowed."
UNAVAILABLE = "Unable to check that address right now."

# Endings only private networks use, on top of the special-use names branded domains refuse.
LOCAL_TLDS = RESERVED_TLDS | frozenset({"lan", "home", "localdomain"})

# Well-known public URL shorteners. Their subdomains are refused too.
OTHER_SHORTENERS = frozenset(
    {
        "bit.ly",
        "bitly.com",
        "bl.ink",
        "buff.ly",
        "cutt.ly",
        "goo.gl",
        "is.gd",
        "lnkd.in",
        "ow.ly",
        "rb.gy",
        "rebrand.ly",
        "s.id",
        "shorturl.at",
        "t.co",
        "t.ly",
        "tiny.cc",
        "tinyurl.com",
        "v.gd",
    }
)

_NAT64 = ipaddress.IPv6Network("64:ff9b::/96")
_HEX_NUMBER = re.compile(r"0[xX][0-9A-Fa-f]*")


class RefusedDestination(ValueError):
    """The destination may not be shortened; the message is shown to the user."""


def _refused(message: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=message)


def _ipv4_number(part: str) -> int | None:
    """One part of a browser-style IPv4 address: decimal, 0x hex or leading-zero octal."""
    if _HEX_NUMBER.fullmatch(part):
        return int(part[2:] or "0", 16)
    if part.isascii() and part.isdigit():
        if len(part) > 1 and part.startswith("0"):
            return int(part, 8) if set(part) <= set("01234567") else None
        return int(part)
    return None


def _ends_in_a_number(hostname: str) -> bool:
    """Browsers read such a host as an IPv4 address (WHATWG URL standard)."""
    last = hostname.rsplit(".", 1)[-1]
    return bool(last) and (
        (last.isascii() and last.isdigit()) or _HEX_NUMBER.fullmatch(last) is not None
    )


def _browser_ipv4(hostname: str) -> ipaddress.IPv4Address:
    """The IPv4 address a browser connects to for `hostname` (`127.1`, `0x7f.0.0.1`, ...)."""
    parts = hostname.split(".")
    numbers = [_ipv4_number(part) for part in parts]
    values = [number for number in numbers if number is not None]
    if not 1 <= len(parts) <= 4 or len(values) != len(parts):
        raise RefusedDestination(INVALID_ADDRESS)
    *leading, last = values
    if any(number > 255 for number in leading) or last >= 256 ** (5 - len(parts)):
        raise RefusedDestination(INVALID_ADDRESS)
    value = last
    for index, number in enumerate(leading):
        value += number << (8 * (3 - index))
    return ipaddress.IPv4Address(value)


def _is_public(address: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    candidates: list[ipaddress.IPv4Address | ipaddress.IPv6Address] = [address]
    if isinstance(address, ipaddress.IPv6Address):
        if address.ipv4_mapped is not None:
            candidates.append(address.ipv4_mapped)
        if address.sixtofour is not None:
            candidates.append(address.sixtofour)
        if address in _NAT64:
            candidates.append(ipaddress.IPv4Address(int(address) & 0xFFFFFFFF))
    return all(candidate.is_global and not candidate.is_multicast for candidate in candidates)


def _matches(hostname: str, domains: frozenset[str]) -> bool:
    """`hostname` is one of `domains` or a subdomain of one."""
    return any(hostname == domain or hostname.endswith(f".{domain}") for domain in domains)


def destination_hostname(url: str) -> str:
    """The URL's host in the form domains are compared in: lowercase ASCII, no trailing dot."""
    hostname = (urlsplit(url).hostname or "").removesuffix(".")
    try:
        return hostname.encode("idna").decode("ascii").lower()
    except UnicodeError:
        # Some hosts browsers accept (such as `_` in a label) can't pass Python's IDNA codec.
        return hostname.lower()


def check_destination_host(hostname: str) -> None:
    """The checks that need no database. Raises RefusedDestination."""
    if not hostname:
        raise RefusedDestination(INVALID_ADDRESS)
    address: ipaddress.IPv4Address | ipaddress.IPv6Address | None
    try:
        address = ipaddress.ip_address(hostname)
    except ValueError:
        address = _browser_ipv4(hostname) if _ends_in_a_number(hostname) else None
    if address is not None:
        if not _is_public(address):
            raise RefusedDestination(PRIVATE_ADDRESS)
        return
    if hostname.rsplit(".", 1)[-1] in LOCAL_TLDS:
        raise RefusedDestination(PRIVATE_ADDRESS)
    if _matches(hostname, own_hosts()):
        raise RefusedDestination(OWN_HOST)
    if _matches(hostname, OTHER_SHORTENERS):
        raise RefusedDestination(OTHER_SHORTENER)


def _parent_domains(hostname: str) -> list[str]:
    """`a.b.example.com` gives itself, `b.example.com`, `example.com` and `com`."""
    labels = hostname.split(".")
    return [".".join(labels[index:]) for index in range(len(labels))]


async def check_destination(db: AsyncSession, url: str) -> None:
    """Refuse (422) a new destination that breaks the rules above. 503 if the database fails."""
    hostname = destination_hostname(url)
    try:
        check_destination_host(hostname)
    except RefusedDestination as exc:
        raise _refused(str(exc)) from exc
    try:
        blocked = await db.scalar(
            select(BlockedDomain.id)
            .where(BlockedDomain.hostname.in_(_parent_domains(hostname)))
            .limit(1)
        )
        branded = blocked is None and await verified_domain_id(db, hostname) is not None
    except (SQLAlchemyError, OSError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=UNAVAILABLE
        ) from exc
    if blocked is not None:
        raise _refused(BLOCKED_DOMAIN)
    if branded:
        raise _refused(OWN_HOST)
