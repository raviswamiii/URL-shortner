"""Pure parsers for the request headers a click is built from. No I/O; never raise on junk.

Each returns None (or device type "other") for missing, malformed or unknown values, so a
redirect is never affected by what a browser or bot chooses to send.
"""

import re
from typing import Literal, NamedTuple
from urllib.parse import urlsplit

from ua_parser import parse

from app.config import settings
from app.models import MAX_FAMILY_LENGTH, MAX_LANGUAGE_LENGTH, MAX_REFERRER_HOST_LENGTH

DeviceType = Literal["mobile", "tablet", "desktop", "other"]

# ua-parser flags most crawlers with device family "Spider"; these link-preview fetchers are
# listed too because a new or unusual version may slip past its patterns.
LINK_PREVIEW_MARKERS = (
    "facebookexternalhit",
    "whatsapp",
    "slackbot",
    "twitterbot",
    "telegrambot",
    "discordbot",
    "linkedinbot",
    "skypeuripreview",
)
DESKTOP_OPERATING_SYSTEMS = frozenset({"Windows", "Mac OS X", "Linux", "Chrome OS"})
# Real user agents are a few hundred characters; parsing is bounded so junk can't cost much.
MAX_USER_AGENT_PARSE_LENGTH = 512

_LANGUAGE_TAG = re.compile(r"[A-Za-z]{1,8}(?:-[A-Za-z0-9]{1,8})*")


class DeviceInfo(NamedTuple):
    device_type: DeviceType
    os: str | None
    browser: str | None
    is_bot: bool


UNKNOWN_DEVICE = DeviceInfo("other", None, None, False)
BOT = DeviceInfo("other", None, None, True)


def _without_www(host: str) -> str:
    return host.removeprefix("www.")


def _own_host() -> str | None:
    host = urlsplit(settings.short_base_url).hostname
    return _without_www(host) if host else None


def referrer_host(header: str | None) -> str | None:
    """Lowercased host of the `Referer` header without `www.`; None means direct or unknown.

    Visits referred by our own short-link host (a short link opened from another short link's
    page or a redirect chain) count as direct.
    """
    if not header:
        return None
    try:
        parts = urlsplit(header.strip())
        host = parts.hostname  # already lowercased; raises ValueError for a broken IPv6 host
    except ValueError:
        return None
    if parts.scheme not in ("http", "https") or not host:
        return None
    host = _without_www(host)
    if not host or host == _own_host() or len(host) > MAX_REFERRER_HOST_LENGTH:
        return None
    return host


def _canonical_subtag(subtag: str) -> str:
    if len(subtag) == 2:
        return subtag.upper()  # region, e.g. US
    if len(subtag) == 4:
        return subtag.title()  # script, e.g. Hant
    return subtag.lower()


def primary_language(header: str | None) -> str | None:
    """First language tag of `Accept-Language`, e.g. `en-US`; None for `*`, empty or invalid."""
    if not header:
        return None
    first = header.split(",", 1)[0].split(";", 1)[0].strip()
    if len(first) > MAX_LANGUAGE_LENGTH or not _LANGUAGE_TAG.fullmatch(first):
        return None
    primary, *rest = first.split("-")
    return "-".join([primary.lower(), *(_canonical_subtag(subtag) for subtag in rest)])


def _known_family(family: str) -> str | None:
    return None if family == "Other" else family[:MAX_FAMILY_LENGTH]


def _device_type(user_agent: str, device_family: str, os_family: str | None) -> DeviceType:
    # Android tablets drop "Mobile" from the user agent; iPads say "iPad". Checked before the
    # phone test because iPad user agents also contain "Mobile/".
    if device_family == "iPad" or (os_family == "Android" and "Mobile" not in user_agent):
        return "tablet"
    if "Mobi" in user_agent:  # MDN's recommended phone check
        return "mobile"
    if os_family in DESKTOP_OPERATING_SYSTEMS:
        return "desktop"
    return "other"


def describe_device(user_agent: str | None) -> DeviceInfo:
    """Device type, OS family and browser family from `User-Agent`, and whether it is a bot."""
    if not user_agent:
        return UNKNOWN_DEVICE
    user_agent = user_agent[:MAX_USER_AGENT_PARSE_LENGTH]
    lowered = user_agent.lower()
    result = parse(user_agent).with_defaults()
    if result.device.family == "Spider" or any(m in lowered for m in LINK_PREVIEW_MARKERS):
        return BOT
    os_family = _known_family(result.os.family)
    return DeviceInfo(
        device_type=_device_type(user_agent, result.device.family, os_family),
        os=os_family,
        browser=_known_family(result.user_agent.family),
        is_bot=False,
    )
