"""The visitor's IP address, also behind reverse proxies (Phase 10).

This is the only code that reads `X-Forwarded-For`, and `TRUSTED_PROXY_IPS` is the only setting
that decides whether it is believed. The address is used for rate limits and for the click
location lookup; it is never stored.

A proxy appends the address it received the request from to the header, so only the entries
added by our own proxies can be trusted; anything to their left may have been sent by the
client. Hence:

- When the direct connection is not from a trusted proxy, forwarding headers are ignored.
- Otherwise the header is read from right to left, skipping trusted proxies, and the first
  untrusted address is the visitor.
- When every entry is trusted, or an entry is malformed before an untrusted one is found, the
  direct peer (our nearest proxy) is used: never a value the client could have chosen.
- `Forwarded`, `X-Real-IP` and `X-Forwarded-Proto` are ignored.
"""

import ipaddress

from fastapi import Request

from app.config import IPNetwork, settings

IPAddress = ipaddress.IPv4Address | ipaddress.IPv6Address


def _parse_ip(text: str) -> IPAddress | None:
    try:
        address = ipaddress.ip_address(text.strip())
    except ValueError:
        return None
    # An IPv4 client seen through an IPv6 socket (::ffff:203.0.113.5) is that IPv4 address.
    if isinstance(address, ipaddress.IPv6Address) and address.ipv4_mapped is not None:
        return address.ipv4_mapped
    return address


def _is_trusted(address: IPAddress, trusted: tuple[IPNetwork, ...]) -> bool:
    return any(address in network for network in trusted)


def resolve_client_ip(
    peer: str | None, forwarded_for: list[str], trusted: tuple[IPNetwork, ...]
) -> str:
    """The visitor's address from the direct peer and the X-Forwarded-For header lines."""
    peer_ip = _parse_ip(peer or "")
    if peer_ip is None:
        return peer or "unknown"
    if not trusted or not _is_trusted(peer_ip, trusted):
        return str(peer_ip)
    # Several header lines are one list, in order.
    entries = [entry for line in forwarded_for for entry in line.split(",")]
    for entry in reversed(entries):
        address = _parse_ip(entry)
        if address is None:
            break
        if not _is_trusted(address, trusted):
            return str(address)
    return str(peer_ip)


def get_client_ip(request: Request) -> str:
    """The visitor's IP address for this request (see the module docstring)."""
    peer = request.client.host if request.client else None
    return resolve_client_ip(
        peer, request.headers.getlist("x-forwarded-for"), settings.trusted_proxy_networks
    )


def rate_limit_address(address: str) -> str:
    """What per-IP rate limits count against: the address itself for IPv4, the /64 network for
    IPv6. One customer usually holds a whole IPv6 /64, so counting single addresses would let
    them escape every per-IP limit by switching address."""
    parsed = _parse_ip(address)
    if isinstance(parsed, ipaddress.IPv6Address):
        return str(ipaddress.IPv6Network((parsed, 64), strict=False))
    return address


def get_rate_limit_ip(request: Request) -> str:
    """The visitor's address as per-IP rate limits count it (see `rate_limit_address`)."""
    return rate_limit_address(get_client_ip(request))
