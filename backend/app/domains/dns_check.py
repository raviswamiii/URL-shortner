"""Ownership check for branded domains: a TXT record on `_shrto9-verify.<domain>` (ADR-018).

The record has a name of its own because the domain itself needs a CNAME for routing, and a CNAME
can't share its name with any other record.
"""

import logging
from collections.abc import Awaitable, Callable

import dns.asyncresolver
import dns.exception
import dns.resolver

logger = logging.getLogger(__name__)

VERIFICATION_LABEL = "_shrto9-verify"
VERIFICATION_VALUE_PREFIX = "shrto9-verify="
LOOKUP_TIMEOUT_SECONDS = 5.0
# A name rarely holds more than a few TXT records; any beyond these are ignored.
MAX_TXT_RECORDS = 20
UNREACHABLE_MESSAGE = (
    "We couldn't reach the DNS servers for that domain. Try again in a few minutes."
)

# Takes a DNS name, returns its TXT values; raises DnsLookupError when DNS can't be asked.
TxtLookup = Callable[[str], Awaitable[list[str]]]


class DnsLookupError(Exception):
    """DNS couldn't be asked (timeout, server failure); the message is shown to the user."""


def verification_name(hostname: str) -> str:
    return f"{VERIFICATION_LABEL}.{hostname}"


def verification_value(token: str) -> str:
    return f"{VERIFICATION_VALUE_PREFIX}{token}"


async def lookup_txt(name: str) -> list[str]:
    """The TXT values on `name`, each record's strings joined; [] when the name has none."""
    try:
        resolver = dns.asyncresolver.Resolver()
        resolver.lifetime = LOOKUP_TIMEOUT_SECONDS
        answer = await resolver.resolve(name, "TXT", search=False)
    except (dns.resolver.NXDOMAIN, dns.resolver.NoAnswer):
        return []
    except dns.exception.DNSException as exc:
        logger.info("TXT lookup failed: %s", type(exc).__name__)
        raise DnsLookupError(UNREACHABLE_MESSAGE) from exc
    return [
        b"".join(record.strings).decode("utf-8", errors="replace")
        for record in list(answer)[:MAX_TXT_RECORDS]
    ]


def get_txt_lookup() -> TxtLookup:
    """FastAPI dependency, so tests swap in a fake and never touch the network."""
    return lookup_txt


async def txt_record_found(lookup: TxtLookup, hostname: str, token: str) -> bool:
    """Whether the domain's verification name holds exactly this domain's token."""
    expected = verification_value(token)
    values = await lookup(verification_name(hostname))
    return any(value.strip() == expected for value in values)
