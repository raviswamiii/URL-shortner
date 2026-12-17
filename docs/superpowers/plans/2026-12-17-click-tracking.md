# Phase 5 Click Tracking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Record one anonymous click row on every successful short-link redirect (referrer host, country and city, language, device type, OS, browser) and show total click counts on the dashboard and in the admin panel.

**Architecture:** Pure header parsers (`app/tracking/parsing.py`) and an optional MaxMind-format location lookup (`app/tracking/geo.py`) feed `build_click`, which runs inside the redirect handler. The row is inserted by `record_click` as a FastAPI background task in its own session, after the 302 has been sent, so recording can never slow down or break a redirect. Counts come from one grouped `COUNT(*)` query over the ids of the page of links being returned.

**Tech Stack:** FastAPI, async SQLAlchemy 2 + asyncpg, Alembic, PostgreSQL, pytest (asyncio auto), `ua-parser` 1.x, `maxminddb` 3.x; Next.js 16 + React 19 + Tailwind 4 for the customer site (`frontend/`) and admin panel (`admin/`).

**Spec:** `docs/superpowers/specs/2026-12-17-click-tracking-design.md` (approved 2026-12-17).

## Global Constraints

- Never store the IP address, the full referrer URL, the full user agent, or any cookie or identifier. The redirect sets no cookie.
- Recording must never change the redirect outcome: the 302 and `Cache-Control: no-store` stay exactly as today; any parsing, lookup or database failure is logged (exception type only, no visitor data) and swallowed.
- Only `active` links record clicks. 404 and every 410 (deleted, disabled, owner unavailable, expired) record nothing.
- Known bots and link-preview fetchers are redirected but not counted.
- Total clicks only. No unique visitors.
- Column limits: `referrer_host` 255, `country_code` 2, `city` 120, `language` 35, `device_type` 10 (`mobile`/`tablet`/`desktop`/`other`), `os` 60, `browser` 60.
- `GEOIP_DATABASE_PATH` is optional. Unset, missing or corrupt file: location is NULL, one warning, redirects unaffected. The `.mmdb` file is never committed (`backend/data/` git-ignored).
- **Tests must never write clicks to the dev database.** An autouse fixture in `tests/conftest.py` replaces the real session factory with one that raises; `api_client` routes recording into the test transaction.
- Commands run from `backend/` in Git Bash: use `.venv/Scripts/python.exe` with `-mpytest` / `-malembic` / `-mruff` / `-mpip` (no space after `-m`; the commit hook rejects ` -m `).
- Do not commit. The owner commits. Each task ends with a checkpoint listing the files and a suggested message; commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Python line length 100; ruff rules `E, F, I, UP, B`.

## File Structure

Backend (create):
- `backend/app/tracking/__init__.py`: package marker with a one-line docstring.
- `backend/app/tracking/parsing.py`: `referrer_host`, `primary_language`, `describe_device`, `DeviceInfo`. Pure, no I/O.
- `backend/app/tracking/geo.py`: `GeoLookup` and the module-level `geo_lookup`.
- `backend/app/tracking/recorder.py`: `ClickSessionFactory`, `get_click_session_factory`, `build_click`, `record_click`.
- `backend/app/tracking/counts.py`: `click_counts(db, link_ids)`.
- `backend/alembic/versions/0007_clicks.py`: the `clicks` table.
- `backend/tests/test_tracking_parsing.py`, `backend/tests/test_tracking_geo.py`, `backend/tests/test_click_tracking.py`.

Backend (modify):
- `backend/requirements.txt`: add `ua-parser`, `maxminddb`.
- `backend/app/config.py`: `geoip_database_path`.
- `backend/.env.example`: document `GEOIP_DATABASE_PATH`.
- `backend/app/models.py`: `Click` model and the column-length constants.
- `backend/app/routes.py`: redirect schedules recording; `LinkResponse` counts on list, detail and PATCH; `single_link_click_count` helper.
- `backend/app/schemas.py`: `LinkResponse.click_count`.
- `backend/app/admin/schemas.py`: `AdminLinkItem.click_count`.
- `backend/app/admin/routes.py`: counts on the links list, user links, stats `recent_links` and moderation answers.
- `backend/tests/conftest.py`: the safety fixture and the `api_client` override.

Root: `.gitignore` (add `backend/data/`).

Frontend: `frontend/src/lib/links.ts`, `frontend/src/components/dashboard/linkDisplay.tsx`, `LinkCard.tsx`, `LinkTable.tsx`, `frontend/src/app/privacy/page.tsx`.

Admin: `admin/src/lib/admin.ts`, `admin/src/lib/format.ts`, `admin/src/components/links/LinkList.tsx`.

Docs: `docs/DECISIONS.md` (ADR-016), `docs/ARCHITECTURE.md`, `docs/PROJECT_STATUS.md`, `docs/DEVELOPMENT_PLAN.md`, `README.md`, and two wording fixes in the spec.

---

### Task 1: Dependencies, setting and header parsing

**Files:**
- Modify: `backend/requirements.txt`, `backend/app/config.py`, `backend/.env.example`, `.gitignore`, `backend/app/models.py` (constants only)
- Create: `backend/app/tracking/__init__.py`, `backend/app/tracking/parsing.py`
- Test: `backend/tests/test_tracking_parsing.py`

**Interfaces:**
- Produces: `referrer_host(header: str | None) -> str | None`, `primary_language(header: str | None) -> str | None`, `describe_device(user_agent: str | None) -> DeviceInfo`, `DeviceInfo(device_type: DeviceType, os: str | None, browser: str | None, is_bot: bool)` (a `NamedTuple`), `DeviceType = Literal["mobile", "tablet", "desktop", "other"]`. Constants in `app.models`: `MAX_REFERRER_HOST_LENGTH = 255`, `MAX_CITY_LENGTH = 120`, `MAX_LANGUAGE_LENGTH = 35`, `MAX_FAMILY_LENGTH = 60`. Setting `settings.geoip_database_path: str | None`.

- [ ] **Step 1: Add the dependencies and install them**

Append to `backend/requirements.txt`:

```
ua-parser>=1.0,<2.0
maxminddb>=2.6,<4.0
```

Run: `.venv/Scripts/python.exe -mpip install -r requirements.txt`
Expected: `Successfully installed maxminddb-3.x ua-parser-1.0.x ua-parser-builtins-...`.

- [ ] **Step 2: Add the setting, document it, ignore the data folder**

In `backend/app/config.py`, after `enable_api_docs: bool = True`:

```python
    # Optional MaxMind-format city database (DB-IP Lite City or GeoLite2 City) for click locations.
    # A relative path is resolved from backend/. Unset: locations are recorded as unknown.
    geoip_database_path: str | None = None
```

Add to `backend/.env.example`, before the `TEST_DATABASE_URL` block:

```
# Optional: approximate click location (country and city). Download the free "IP to City Lite"
# database (.mmdb, updated monthly, CC BY 4.0) from https://db-ip.com/db/lite.php, save it as
# backend/data/dbip-city-lite.mmdb (git-ignored) and uncomment the line below. MaxMind GeoLite2
# City also works. Unset or missing file: locations are recorded as unknown.
# GEOIP_DATABASE_PATH=data/dbip-city-lite.mmdb
```

Append to the root `.gitignore`:

```
# Click-location database (downloaded, licensed separately; never committed)
backend/data/
```

- [ ] **Step 3: Add the column-length constants**

In `backend/app/models.py`, after `MAX_CONTACT_MESSAGE_LENGTH = 5000`:

```python
# Click columns (Phase 5). Parsed values longer than these are cut before saving.
MAX_REFERRER_HOST_LENGTH = 255
MAX_CITY_LENGTH = 120
MAX_LANGUAGE_LENGTH = 35
MAX_FAMILY_LENGTH = 60
```

- [ ] **Step 4: Write the failing tests**

Create `backend/tests/test_tracking_parsing.py`:

```python
"""Click details parsed from request headers (Phase 5): every header may be missing or junk."""

import pytest

from app.config import settings
from app.tracking.parsing import DeviceInfo, describe_device, primary_language, referrer_host

IPHONE = (
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 "
    "(KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
)
ANDROID_PHONE = (
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/126.0.0.0 Mobile Safari/537.36"
)
ANDROID_TABLET = (
    "Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/126.0.0.0 Safari/537.36"
)
IPAD = (
    "Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) "
    "Version/17.5 Mobile/15E148 Safari/604.1"
)
WINDOWS_CHROME = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/126.0.0.0 Safari/537.36"
)
MAC_SAFARI = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) "
    "Version/17.5 Safari/605.1.15"
)
LINUX_FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0"
CHROME_OS = (
    "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/126.0.0.0 Safari/537.36"
)
BOTS = [
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "WhatsApp/2.23.20.0",
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
    "Mozilla/5.0 (Windows NT 6.1; WOW64) SkypeUriPreview Preview/0.5",
    "TelegramBot (like TwitterBot)",
]


@pytest.mark.parametrize(
    ("header", "expected"),
    [
        (None, None),
        ("", None),
        ("https://www.Example.com/post?id=1", "example.com"),
        ("http://news.example.org:8080/a", "news.example.org"),
        ("https://t.co/abc", "t.co"),
        ("not a url", None),
        ("javascript:alert(1)", None),
        ("ftp://files.example.com/x", None),
        ("http://[::1", None),
        ("https://", None),
    ],
)
def test_referrer_host(header: str | None, expected: str | None) -> None:
    assert referrer_host(header) == expected


def test_referrer_from_our_own_short_host_counts_as_direct(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "short_base_url", "https://shrto9.example/")
    assert referrer_host("https://shrto9.example/abc123") is None
    assert referrer_host("https://www.shrto9.example/abc123") is None
    assert referrer_host("https://other.example/abc123") == "other.example"


@pytest.mark.parametrize(
    ("header", "expected"),
    [
        (None, None),
        ("", None),
        ("*", None),
        ("en-US,en;q=0.9", "en-US"),
        ("EN-us", "en-US"),
        ("fr", "fr"),
        ("de-DE;q=0.8, en;q=0.5", "de-DE"),
        ("zh-hant-tw", "zh-Hant-TW"),
        ("<script>", None),
        ("a" * 40, None),
    ],
)
def test_primary_language(header: str | None, expected: str | None) -> None:
    assert primary_language(header) == expected


@pytest.mark.parametrize(
    ("user_agent", "expected"),
    [
        (IPHONE, DeviceInfo("mobile", "iOS", "Mobile Safari", False)),
        (ANDROID_PHONE, DeviceInfo("mobile", "Android", "Chrome Mobile", False)),
        (ANDROID_TABLET, DeviceInfo("tablet", "Android", "Chrome", False)),
        (IPAD, DeviceInfo("tablet", "iOS", "Mobile Safari", False)),
        (WINDOWS_CHROME, DeviceInfo("desktop", "Windows", "Chrome", False)),
        (MAC_SAFARI, DeviceInfo("desktop", "Mac OS X", "Safari", False)),
        (LINUX_FIREFOX, DeviceInfo("desktop", "Linux", "Firefox", False)),
        (CHROME_OS, DeviceInfo("desktop", "Chrome OS", "Chrome", False)),
        (None, DeviceInfo("other", None, None, False)),
        ("", DeviceInfo("other", None, None, False)),
        ("python-httpx/0.28.1", DeviceInfo("other", None, None, False)),
        ("x" * 5000, DeviceInfo("other", None, None, False)),
    ],
)
def test_describe_device(user_agent: str | None, expected: DeviceInfo) -> None:
    assert describe_device(user_agent) == expected


@pytest.mark.parametrize("user_agent", BOTS)
def test_bots_and_link_previews_are_flagged(user_agent: str) -> None:
    assert describe_device(user_agent) == DeviceInfo("other", None, None, True)
```

(The browser, OS and device families above were checked against ua-parser 1.0.2 with its 2026-10 regex set.)

- [ ] **Step 5: Run the tests to see them fail**

Run: `.venv/Scripts/python.exe -mpytest tests/test_tracking_parsing.py -q`
Expected: collection error `ModuleNotFoundError: No module named 'app.tracking'`.

- [ ] **Step 6: Implement the parsers**

Create `backend/app/tracking/__init__.py`:

```python
"""Click tracking (Phase 5, ADR-016): parse a redirect request into an anonymous click row."""
```

Create `backend/app/tracking/parsing.py`:

```python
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
```

- [ ] **Step 7: Run the tests to see them pass**

Run: `.venv/Scripts/python.exe -mpytest tests/test_tracking_parsing.py -q`
Expected: `39 passed`.

Run: `.venv/Scripts/python.exe -mruff check app/tracking tests/test_tracking_parsing.py && .venv/Scripts/python.exe -mruff format --check app/tracking tests/test_tracking_parsing.py`
Expected: `All checks passed!` and nothing to reformat (run `-mruff format` on the listed files if it reports any).

- [ ] **Step 8: Checkpoint (owner commits)**

Files: `backend/requirements.txt`, `backend/app/config.py`, `backend/.env.example`, `.gitignore`, `backend/app/models.py`, `backend/app/tracking/__init__.py`, `backend/app/tracking/parsing.py`, `backend/tests/test_tracking_parsing.py`.
Suggested message: `feat(tracking): parse referrer, language and device from redirect headers`

---

### Task 2: Location lookup

**Files:**
- Create: `backend/app/tracking/geo.py`
- Test: `backend/tests/test_tracking_geo.py`

**Interfaces:**
- Consumes: `settings.geoip_database_path`, `MAX_CITY_LENGTH` (Task 1), `BACKEND_DIR` from `app.config`.
- Produces: `GeoLookup(database_path: str | Path | None, reader: GeoReader | None = None)` with `locate(ip: str | None) -> tuple[str | None, str | None]`; `GeoReader` protocol (`get(ip_address: str) -> object`); module-level `geo_lookup: GeoLookup` built from settings.

- [ ] **Step 1: Write the failing tests**

Create `backend/tests/test_tracking_geo.py`:

```python
"""Approximate click location from a MaxMind-format database (Phase 5).

A stand-in reader replaces the .mmdb file: GeoLookup accepts any object with maxminddb's
`get(ip)`, so no location database is needed to run the tests.
"""

import logging
from pathlib import Path

import pytest

from app.tracking.geo import GeoLookup

BERLIN = {"country": {"iso_code": "DE"}, "city": {"names": {"en": "Berlin", "de": "Berlin"}}}


class FakeReader:
    def __init__(self, records: dict[str, object]) -> None:
        self.records = records
        self.calls: list[str] = []

    def get(self, ip_address: str) -> object:
        self.calls.append(ip_address)
        return self.records.get(ip_address)


def test_no_database_configured_gives_unknown() -> None:
    assert GeoLookup(None).locate("8.8.8.8") == (None, None)


def test_missing_file_gives_unknown_and_warns_once(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    lookup = GeoLookup(tmp_path / "missing.mmdb")
    with caplog.at_level(logging.WARNING, logger="app.tracking.geo"):
        assert lookup.locate("8.8.8.8") == (None, None)
        assert lookup.locate("1.1.1.1") == (None, None)
    assert len(caplog.records) == 1
    assert "FileNotFoundError" in caplog.text


def test_corrupt_file_gives_unknown(tmp_path: Path) -> None:
    corrupt = tmp_path / "corrupt.mmdb"
    corrupt.write_bytes(b"this is not a location database")
    assert GeoLookup(corrupt).locate("8.8.8.8") == (None, None)


@pytest.mark.parametrize("ip", ["10.0.0.1", "192.168.1.5", "127.0.0.1", "::1", "unknown", "", None])
def test_private_loopback_and_invalid_addresses_are_not_looked_up(ip: str | None) -> None:
    reader = FakeReader({})
    assert GeoLookup(None, reader=reader).locate(ip) == (None, None)
    assert reader.calls == []


def test_public_address_gives_country_and_city() -> None:
    reader = FakeReader({"8.8.8.8": BERLIN})
    assert GeoLookup(None, reader=reader).locate("8.8.8.8") == ("DE", "Berlin")


def test_ipv6_public_address_is_looked_up() -> None:
    reader = FakeReader({"2001:4860:4860::8888": BERLIN})
    assert GeoLookup(None, reader=reader).locate("2001:4860:4860::8888") == ("DE", "Berlin")


def test_record_without_city_gives_country_only() -> None:
    reader = FakeReader({"1.1.1.1": {"country": {"iso_code": "au"}}})
    assert GeoLookup(None, reader=reader).locate("1.1.1.1") == ("AU", None)


def test_unknown_address_and_odd_records_give_unknown() -> None:
    reader = FakeReader({"9.9.9.9": {"country": "nope", "city": ["x"]}})
    lookup = GeoLookup(None, reader=reader)
    assert lookup.locate("8.8.4.4") == (None, None)
    assert lookup.locate("9.9.9.9") == (None, None)


def test_long_city_names_are_cut() -> None:
    reader = FakeReader({"8.8.8.8": {"city": {"names": {"en": "x" * 300}}}})
    country, city = GeoLookup(None, reader=reader).locate("8.8.8.8")
    assert country is None
    assert city == "x" * 120
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `.venv/Scripts/python.exe -mpytest tests/test_tracking_geo.py -q`
Expected: collection error `ModuleNotFoundError: No module named 'app.tracking.geo'`.

- [ ] **Step 3: Implement the lookup**

Create `backend/app/tracking/geo.py`:

```python
"""Approximate location (country and city) of a click from its IP address.

Reads a MaxMind-format city database (DB-IP Lite City, CC BY 4.0, or MaxMind GeoLite2 City).
The address is used for the lookup only and never stored. Without a usable database every
location is unknown; redirects are never affected.
"""

import ipaddress
import logging
from pathlib import Path
from typing import Protocol

import maxminddb

from app.config import BACKEND_DIR, settings
from app.models import MAX_CITY_LENGTH

logger = logging.getLogger(__name__)

Location = tuple[str | None, str | None]
UNKNOWN_LOCATION: Location = (None, None)


class GeoReader(Protocol):
    def get(self, ip_address: str) -> object: ...


def _dig(record: object, *keys: str) -> object:
    for key in keys:
        if not isinstance(record, dict):
            return None
        record = record.get(key)
    return record


def _country_code(record: object) -> str | None:
    code = _dig(record, "country", "iso_code")
    if isinstance(code, str) and len(code) == 2 and code.isalpha():
        return code.upper()
    return None


def _city(record: object) -> str | None:
    name = _dig(record, "city", "names", "en")
    if isinstance(name, str) and name:
        return name[:MAX_CITY_LENGTH]
    return None


def _public_address(ip: str | None) -> str | None:
    """The address in canonical form, or None for junk and private, loopback or reserved ones."""
    if not ip:
        return None
    try:
        address = ipaddress.ip_address(ip)
    except ValueError:
        return None
    return str(address) if address.is_global else None


class GeoLookup:
    """Opens the database on first use and keeps it open; gives up (once, logged) if it can't."""

    def __init__(self, database_path: str | Path | None, reader: GeoReader | None = None) -> None:
        self._path = Path(database_path) if database_path else None
        if self._path is not None and not self._path.is_absolute():
            self._path = BACKEND_DIR / self._path
        self._reader = reader
        self._unavailable = reader is None and self._path is None

    def _get_reader(self) -> GeoReader | None:
        if self._reader is None and not self._unavailable:
            try:
                self._reader = maxminddb.open_database(self._path)
            except (OSError, ValueError, maxminddb.InvalidDatabaseError) as exc:
                self._unavailable = True
                logger.warning(
                    "Location database unavailable (%s); click locations are recorded as unknown.",
                    type(exc).__name__,
                )
        return self._reader

    def locate(self, ip: str | None) -> Location:
        address = _public_address(ip)
        if address is None:
            return UNKNOWN_LOCATION
        reader = self._get_reader()
        if reader is None:
            return UNKNOWN_LOCATION
        try:
            record = reader.get(address)
        except (ValueError, maxminddb.InvalidDatabaseError) as exc:
            logger.warning("Location lookup failed: %s", type(exc).__name__)
            return UNKNOWN_LOCATION
        return _country_code(record), _city(record)


geo_lookup = GeoLookup(settings.geoip_database_path)
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `.venv/Scripts/python.exe -mpytest tests/test_tracking_geo.py -q`
Expected: `15 passed`.

Run: `.venv/Scripts/python.exe -mruff check app/tracking tests/test_tracking_geo.py && .venv/Scripts/python.exe -mruff format --check app/tracking tests/test_tracking_geo.py`
Expected: clean.

- [ ] **Step 5: Checkpoint (owner commits)**

Files: `backend/app/tracking/geo.py`, `backend/tests/test_tracking_geo.py`.
Suggested message: `feat(tracking): look up approximate click location from an optional mmdb file`

---

### Task 3: `clicks` table

**Files:**
- Modify: `backend/app/models.py`
- Create: `backend/alembic/versions/0007_clicks.py`
- Modify (wording only): `docs/superpowers/specs/2026-12-17-click-tracking-design.md`

**Interfaces:**
- Consumes: constants from Task 1.
- Produces: ORM model `app.models.Click` with `id`, `link_id`, `clicked_at`, `referrer_host`, `country_code`, `city`, `language`, `device_type`, `os`, `browser`; migration revision `0007_clicks`.

- [ ] **Step 1: Add the model**

In `backend/app/models.py`, add `CHAR` to the `from sqlalchemy import (...)` list (after `Boolean,`), and add after the `Link` class:

```python
class Click(Base):
    """One visit to a short link (Phase 5, ADR-016).

    Anonymous by design: no IP address, full referrer URL, full user agent or visitor id is
    stored, so the analytics never identify an individual visitor.
    """

    __tablename__ = "clicks"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    link_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("links.id", ondelete="CASCADE"), nullable=False
    )
    # UTC; Phase 6 derives popular days and hours from it in the viewer's time zone.
    clicked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    referrer_host: Mapped[str | None] = mapped_column(String(MAX_REFERRER_HOST_LENGTH))
    country_code: Mapped[str | None] = mapped_column(CHAR(2))
    city: Mapped[str | None] = mapped_column(String(MAX_CITY_LENGTH))
    language: Mapped[str | None] = mapped_column(String(MAX_LANGUAGE_LENGTH))
    device_type: Mapped[str] = mapped_column(String(10), nullable=False)
    os: Mapped[str | None] = mapped_column(String(MAX_FAMILY_LENGTH))
    browser: Mapped[str | None] = mapped_column(String(MAX_FAMILY_LENGTH))

    __table_args__ = (
        CheckConstraint(
            "device_type IN ('mobile', 'tablet', 'desktop', 'other')", name="device_type"
        ),
        # Counts per link now; date ranges per link in Phase 6.
        Index("ix_clicks_link_id_clicked_at", "link_id", "clicked_at"),
    )
```

- [ ] **Step 2: Write the migration**

Create `backend/alembic/versions/0007_clicks.py`:

```python
"""clicks: one anonymous row per successful redirect (Phase 5)

Revision ID: 0007_clicks
Revises: 0006_audit_log_hardening
Create Date: 2026-12-17 20:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0007_clicks"
down_revision: str | None = "0006_audit_log_hardening"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "clicks",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("link_id", sa.BigInteger(), nullable=False),
        sa.Column(
            "clicked_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("referrer_host", sa.String(length=255), nullable=True),
        sa.Column("country_code", sa.CHAR(length=2), nullable=True),
        sa.Column("city", sa.String(length=120), nullable=True),
        sa.Column("language", sa.String(length=35), nullable=True),
        sa.Column("device_type", sa.String(length=10), nullable=False),
        sa.Column("os", sa.String(length=60), nullable=True),
        sa.Column("browser", sa.String(length=60), nullable=True),
        sa.CheckConstraint(
            "device_type IN ('mobile', 'tablet', 'desktop', 'other')",
            name=op.f("ck_clicks_device_type"),
        ),
        sa.ForeignKeyConstraint(
            ["link_id"],
            ["links.id"],
            name=op.f("fk_clicks_link_id_links"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_clicks")),
    )
    op.create_index("ix_clicks_link_id_clicked_at", "clicks", ["link_id", "clicked_at"])


def downgrade() -> None:
    op.drop_index("ix_clicks_link_id_clicked_at", table_name="clicks")
    op.drop_table("clicks")
```

- [ ] **Step 3: Migrate the test database up, down and up**

Run:

```bash
TESTURL=$(.venv/Scripts/python.exe -c "from app.config import settings; print(settings.test_database_url)")
DATABASE_URL="$TESTURL" .venv/Scripts/python.exe -malembic upgrade head
DATABASE_URL="$TESTURL" .venv/Scripts/python.exe -malembic downgrade 0006_audit_log_hardening
DATABASE_URL="$TESTURL" .venv/Scripts/python.exe -malembic upgrade head
DATABASE_URL="$TESTURL" .venv/Scripts/python.exe -malembic current
```

Expected: `Running upgrade 0006_audit_log_hardening -> 0007_clicks`, then the downgrade line, then the upgrade again, and `0007_clicks (head)`.

- [ ] **Step 4: Check the model matches the migration**

Run: `DATABASE_URL="$TESTURL" .venv/Scripts/python.exe -malembic check`
Expected: `No new upgrade operations detected.` If it reports differences for `clicks`, fix the model or the migration until it is clean. If it reports differences in older tables only, note them in the task report and move on (not this task's scope).

- [ ] **Step 5: Migrate the dev database**

Run: `.venv/Scripts/python.exe -malembic upgrade head`
Expected: `Running upgrade 0006_audit_log_hardening -> 0007_clicks`. This only adds an empty table; the owner's data is untouched.

- [ ] **Step 6: Fix the spec wording to match**

In `docs/superpowers/specs/2026-12-17-click-tracking-design.md`:
- Replace `` | `id` | `BIGINT` identity, PK | | `` with `` | `id` | `BIGINT` auto-increment, PK | Same as the other tables. | ``.
- Replace the bullet starting `- Counts come from a grouped` with `- Counts come from one grouped `COUNT(*)` query over the ids of the page of links being returned (at most 100), using the index. A counter column is not added now; Phase 10 can add one if measurements show the need.`

- [ ] **Step 7: Checkpoint (owner commits)**

Run: `.venv/Scripts/python.exe -mpytest -q`
Expected: all existing tests still pass (no behaviour changed yet).

Files: `backend/app/models.py`, `backend/alembic/versions/0007_clicks.py`, the spec.
Suggested message: `feat(tracking): add clicks table (migration 0007)`

---

### Task 4: Record clicks on redirects

**Files:**
- Create: `backend/app/tracking/recorder.py`, `backend/tests/test_click_tracking.py`
- Modify: `backend/app/routes.py` (redirect only), `backend/tests/conftest.py`

**Interfaces:**
- Consumes: `describe_device`, `primary_language`, `referrer_host` (Task 1); `GeoLookup`, `geo_lookup` (Task 2); `Click` (Task 3); `get_client_ip` from `app.rate_limit`; `async_session_factory` from `app.database`.
- Produces: `ClickSessionFactory = Callable[[], AbstractAsyncContextManager[AsyncSession]]`; `get_click_session_factory() -> ClickSessionFactory` (FastAPI dependency); `build_click(link_id: int, request: Request, geo: GeoLookup | None = None) -> Click | None`; `async record_click(session_factory: ClickSessionFactory, click: Click) -> None`. Test helpers in `tests/test_click_tracking.py`: `_make_link(client, url) -> dict`, `_clicks(session, *link_ids) -> list[Click]`.

- [ ] **Step 1: Make tests unable to reach the dev database, and route `api_client` recording into the test transaction**

In `backend/tests/conftest.py`, change the imports to:

```python
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from typing import NoReturn

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

from app.config import settings
from app.database import get_db
from app.models import User
from app.routes import (
    anon_rate_limiter,
    contact_rate_limiter,
    login_rate_limiter,
    register_rate_limiter,
)
from app.tracking import recorder
from app.tracking.recorder import get_click_session_factory
from main import create_app
```

Add after `_reset_rate_limiters`:

```python
@pytest.fixture(autouse=True)
def _keep_clicks_out_of_the_dev_database(monkeypatch: pytest.MonkeyPatch) -> None:
    """No test may record a click through the app's real session factory (the dev database).

    `api_client` routes recording into the test transaction; every other test app gets this
    factory, whose error `record_click` logs and swallows like any recording failure.
    """

    def refuse() -> NoReturn:
        raise RuntimeError("Tests record clicks only through the api_client override.")

    monkeypatch.setattr(recorder, "async_session_factory", refuse)
```

In `api_client`, after `app.dependency_overrides[get_db] = override_get_db`:

```python
    @asynccontextmanager
    async def shared_session() -> AsyncIterator[AsyncSession]:
        yield pg_session

    # Background click recording writes into the same rolled-back test transaction.
    app.dependency_overrides[get_click_session_factory] = lambda: shared_session
```

- [ ] **Step 2: Write the failing tests**

Create `backend/tests/test_click_tracking.py`:

```python
"""Click recording on redirects (Phase 5, ADR-016).

PostgreSQL tests use `api_client`, which writes clicks into the rolled-back test transaction.
The unit tests at the top need no database.
"""

import logging
from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.requests import Request

from app.database import get_db
from app.models import Click, Link, User
from app.tracking import recorder
from app.tracking.geo import GeoLookup
from app.tracking.recorder import build_click, record_click
from main import create_app
from tests.conftest import ClientFactory, sign_up

IPHONE = (
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 "
    "(KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
)
WINDOWS_CHROME = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/126.0.0.0 Safari/537.36"
)
GOOGLEBOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"
WHATSAPP = "WhatsApp/2.23.20.0"


def _request(headers: dict[str, str], client_ip: str) -> Request:
    return Request(
        {
            "type": "http",
            "method": "GET",
            "path": "/abc1234",
            "headers": [(k.lower().encode(), v.encode()) for k, v in headers.items()],
            "client": (client_ip, 50000),
        }
    )


class _BerlinReader:
    def get(self, ip_address: str) -> object:
        return {"country": {"iso_code": "DE"}, "city": {"names": {"en": "Berlin"}}}


def test_build_click_fills_every_field() -> None:
    request = _request(
        {
            "User-Agent": WINDOWS_CHROME,
            "Referer": "https://news.example.org/story",
            "Accept-Language": "de-DE,de;q=0.9",
        },
        "8.8.8.8",
    )
    click = build_click(42, request, GeoLookup(None, reader=_BerlinReader()))
    assert click is not None
    assert (
        click.link_id,
        click.referrer_host,
        click.country_code,
        click.city,
        click.language,
        click.device_type,
        click.os,
        click.browser,
    ) == (42, "news.example.org", "DE", "Berlin", "de-DE", "desktop", "Windows", "Chrome")


def test_build_click_handles_a_request_with_no_headers() -> None:
    click = build_click(7, _request({}, "127.0.0.1"), GeoLookup(None))
    assert click is not None
    assert (click.referrer_host, click.country_code, click.language, click.device_type) == (
        None,
        None,
        None,
        "other",
    )


def test_build_click_skips_bots() -> None:
    assert build_click(1, _request({"User-Agent": GOOGLEBOT}, "8.8.8.8"), GeoLookup(None)) is None


async def test_record_click_logs_and_swallows_database_errors(
    caplog: pytest.LogCaptureFixture,
) -> None:
    class FailingSession:
        async def __aenter__(self) -> "FailingSession":
            return self

        async def __aexit__(self, *exc_info: object) -> None:
            return None

        def add(self, _click: Click) -> None:
            return None

        async def commit(self) -> None:
            raise OperationalError("INSERT", {}, Exception("connection refused"))

    await record_click(FailingSession, Click(link_id=1, device_type="other"))
    assert "Could not record a click: OperationalError" in caplog.text


# PostgreSQL ---------------------------------------------------------------------------------------


async def _make_link(client: AsyncClient, url: str = "https://example.com/a") -> dict:
    res = await client.post("/api/v1/links", json={"url": url})
    assert res.status_code == 201, res.text
    return res.json()


async def _clicks(session: AsyncSession, *link_ids: int) -> list[Click]:
    # populate_existing reloads server defaults (clicked_at) instead of lazy-loading them.
    result = await session.scalars(
        select(Click)
        .where(Click.link_id.in_(link_ids))
        .execution_options(populate_existing=True)
    )
    return list(result.all())


async def test_active_redirect_records_one_anonymous_click(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    uma, _ = await sign_up(api_client, "uma")
    link = await _make_link(uma)
    visitor = await api_client()

    res = await visitor.get(
        f"/{link['short_code']}",
        follow_redirects=False,
        headers={
            "User-Agent": IPHONE,
            "Referer": "https://www.Example.com/post?id=7",
            "Accept-Language": "en-US,en;q=0.9",
        },
    )

    assert res.status_code == 302
    assert res.headers["location"] == "https://example.com/a"
    assert res.headers["cache-control"] == "no-store"
    assert "set-cookie" not in res.headers
    [click] = await _clicks(pg_session, link["id"])
    assert (click.referrer_host, click.language) == ("example.com", "en-US")
    assert (click.device_type, click.os, click.browser) == ("mobile", "iOS", "Mobile Safari")
    # The test client connects from 127.0.0.1, which has no location.
    assert (click.country_code, click.city) == (None, None)
    assert click.clicked_at is not None
    assert set(Click.__table__.columns.keys()) == {
        "id",
        "link_id",
        "clicked_at",
        "referrer_host",
        "country_code",
        "city",
        "language",
        "device_type",
        "os",
        "browser",
    }


async def test_links_that_do_not_redirect_record_nothing(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    uma, _ = await sign_up(api_client, "uma")
    bob, bob_id = await sign_up(api_client, "bob")
    deleted = await _make_link(uma, "https://example.com/deleted")
    disabled = await _make_link(uma, "https://example.com/disabled")
    expired = await _make_link(uma, "https://example.com/expired")
    owner_blocked = await _make_link(bob, "https://example.com/blocked")
    past = datetime.now(UTC) - timedelta(days=1)
    for link_id, field in (
        (deleted["id"], "deleted_at"),
        (disabled["id"], "disabled_at"),
        (expired["id"], "expires_at"),
    ):
        setattr(await pg_session.get(Link, link_id), field, past)
    owner = await pg_session.get(User, bob_id)
    assert owner is not None
    owner.blocked_at = past
    await pg_session.commit()

    visitor = await api_client()
    for link in (deleted, disabled, expired, owner_blocked):
        res = await visitor.get(f"/{link['short_code']}", follow_redirects=False)
        assert res.status_code == 410
    assert (await visitor.get("/nosuch99", follow_redirects=False)).status_code == 404

    ids = [link["id"] for link in (deleted, disabled, expired, owner_blocked)]
    assert await _clicks(pg_session, *ids) == []


async def test_bots_and_link_previews_are_redirected_but_not_counted(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    uma, _ = await sign_up(api_client, "uma")
    link = await _make_link(uma)
    visitor = await api_client()
    for agent in (GOOGLEBOT, WHATSAPP):
        res = await visitor.get(
            f"/{link['short_code']}", follow_redirects=False, headers={"User-Agent": agent}
        )
        assert res.status_code == 302
    assert await _clicks(pg_session, link["id"]) == []


async def test_redirect_survives_a_failing_recorder(
    pg_session: AsyncSession, caplog: pytest.LogCaptureFixture
) -> None:
    """A test app without the api_client override gets conftest's refusing factory."""
    link = Link(short_code="recfail1", original_url="https://example.com/x")
    pg_session.add(link)
    await pg_session.flush()
    app = create_app()

    async def override_get_db() -> AsyncIterator[AsyncSession]:
        yield pg_session

    app.dependency_overrides[get_db] = override_get_db
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://localhost:8000"
    ) as client:
        with caplog.at_level(logging.ERROR, logger="app.tracking.recorder"):
            res = await client.get("/recfail1", follow_redirects=False)

    assert res.status_code == 302
    assert "Could not record a click: RuntimeError" in caplog.text
    assert await _clicks(pg_session, link.id) == []


async def test_redirect_survives_unreadable_click_details(
    api_client: ClientFactory, pg_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    def broken(_user_agent: str | None) -> None:
        raise ValueError("parser bug")

    monkeypatch.setattr(recorder, "describe_device", broken)
    uma, _ = await sign_up(api_client, "uma")
    link = await _make_link(uma)
    visitor = await api_client()
    res = await visitor.get(f"/{link['short_code']}", follow_redirects=False)
    assert res.status_code == 302
    assert await _clicks(pg_session, link["id"]) == []
```

- [ ] **Step 3: Run the tests to see them fail**

Run: `.venv/Scripts/python.exe -mpytest tests/test_click_tracking.py -q`
Expected: error `ModuleNotFoundError: No module named 'app.tracking.recorder'` (conftest imports it, so the whole suite errors until Step 4).

- [ ] **Step 4: Implement the recorder**

Create `backend/app/tracking/recorder.py`:

```python
"""Turn a redirect request into a click row and save it after the response (ADR-016).

The redirect handler calls `build_click` (cheap, no database) and schedules `record_click` as a
background task, so the visitor is redirected before anything is written and a failure here can
never change the redirect.
"""

import logging
from collections.abc import Callable
from contextlib import AbstractAsyncContextManager

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import async_session_factory
from app.models import Click
from app.rate_limit import get_client_ip
from app.tracking.geo import GeoLookup, geo_lookup
from app.tracking.parsing import describe_device, primary_language, referrer_host

logger = logging.getLogger(__name__)

ClickSessionFactory = Callable[[], AbstractAsyncContextManager[AsyncSession]]


def get_click_session_factory() -> ClickSessionFactory:
    """Sessions for recording clicks. A dependency, so tests can use their own transaction.

    Background tasks run after the request's own `get_db` session is closed, so recording
    needs a session of its own.
    """
    return async_session_factory


def build_click(link_id: int, request: Request, geo: GeoLookup | None = None) -> Click | None:
    """The click for this visit, or None for a bot or if the request can't be read.

    The client IP is used for the location lookup only and is not kept.
    """
    try:
        device = describe_device(request.headers.get("user-agent"))
        if device.is_bot:
            return None
        country_code, city = (geo or geo_lookup).locate(get_client_ip(request))
        return Click(
            link_id=link_id,
            referrer_host=referrer_host(request.headers.get("referer")),
            country_code=country_code,
            city=city,
            language=primary_language(request.headers.get("accept-language")),
            device_type=device.device_type,
            os=device.os,
            browser=device.browser,
        )
    except Exception as exc:  # a parsing bug must never block the redirect
        logger.error("Could not read click details: %s", type(exc).__name__)
        return None


async def record_click(session_factory: ClickSessionFactory, click: Click) -> None:
    """Insert one click in its own transaction; log (exception type only) and drop on failure."""
    try:
        async with session_factory() as session:
            session.add(click)
            await session.commit()
    except Exception as exc:  # the visitor was already redirected; nothing to report to them
        logger.error("Could not record a click: %s", type(exc).__name__)
```

- [ ] **Step 5: Schedule recording in the redirect**

In `backend/app/routes.py`:

Change the FastAPI import to:

```python
from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    Query,
    Request,
    Response,
    status,
)
```

Add with the other `app.` imports (`ruff check --fix` sorts them):

```python
from app.tracking.recorder import (
    ClickSessionFactory,
    build_click,
    get_click_session_factory,
    record_click,
)
```

Change the redirect's signature and docstring to:

```python
@router.get("/{short_code}", status_code=status.HTTP_302_FOUND, response_model=None)
async def redirect_to_original(
    short_code: str,
    request: Request,
    db: DbSession,
    background_tasks: BackgroundTasks,
    click_sessions: Annotated[ClickSessionFactory, Depends(get_click_session_factory)],
) -> RedirectResponse | HTMLResponse:
    """Redirect a short code to its original URL, recording the click after the response.

    Unknown codes answer 404. Deleted, disabled, owner-blocked or owner-deleted, and expired links
    answer 410, checked in that order (`effective_link_status`). Browsers get a readable HTML page
    and API clients get JSON. Only active links record a click (ADR-016).
    """
```

Replace the end of the function:

```python
    response = RedirectResponse(url=link.original_url, status_code=status.HTTP_302_FOUND)
    # Edits, expiry and deletion must take effect on the very next visit.
    response.headers["Cache-Control"] = "no-store"
    return response
```

with:

```python
    click = build_click(link.id, request)
    if click is not None:
        # Runs after the 302 is sent; FastAPI attaches the tasks to the returned response.
        background_tasks.add_task(record_click, click_sessions, click)

    response = RedirectResponse(url=link.original_url, status_code=status.HTTP_302_FOUND)
    # Edits, expiry and deletion must take effect on the very next visit, and every visit must
    # reach the server to be counted.
    response.headers["Cache-Control"] = "no-store"
    return response
```

- [ ] **Step 6: Run the new tests**

Run: `.venv/Scripts/python.exe -mpytest tests/test_click_tracking.py -v`
Expected: `9 passed` (`TEST_DATABASE_URL` is set in this project; if it reported skips, the PostgreSQL tests did not run and the task is not verified).

- [ ] **Step 7: Prove the failure tests really test something**

Temporarily change `record_click`'s `except Exception` to `except OSError`, run `.venv/Scripts/python.exe -mpytest tests/test_click_tracking.py -q`.
Expected: `test_record_click_logs_and_swallows_database_errors` and `test_redirect_survives_a_failing_recorder` fail. Restore `except Exception`; rerun: all pass.

Temporarily delete the `background_tasks.add_task(...)` line; rerun.
Expected: `test_active_redirect_records_one_anonymous_click` fails with `ValueError: not enough values to unpack (expected 1, got 0)`. Restore; rerun: all pass.

- [ ] **Step 8: Run the whole suite and confirm nothing reached the dev database**

Run: `.venv/Scripts/python.exe -mpytest -q`
Expected: all pass (the previous 100 plus the new ones).

Create `C:/Users/user/AppData/Local/Temp/claude/s/243327082375/scratchpad/count_dev_clicks.py` (scratchpad, not the project):

```python
import asyncio

from sqlalchemy import text

from app.database import engine


async def main() -> None:
    async with engine.connect() as connection:
        print((await connection.execute(text("select count(*) from clicks"))).scalar())
    await engine.dispose()


asyncio.run(main())
```

Run from `backend/`: `PYTHONPATH=. .venv/Scripts/python.exe C:/Users/user/AppData/Local/Temp/claude/s/243327082375/scratchpad/count_dev_clicks.py`
Expected: `0` (no clicks in the dev database after the test run).

Run: `.venv/Scripts/python.exe -mruff check . && .venv/Scripts/python.exe -mruff format --check .`
Expected: clean.

- [ ] **Step 9: Checkpoint (owner commits)**

Files: `backend/app/tracking/recorder.py`, `backend/app/routes.py`, `backend/tests/conftest.py`, `backend/tests/test_click_tracking.py`.
Suggested message: `feat(tracking): record a click after each successful redirect`

---

### Task 5: Click counts in the link APIs

**Files:**
- Create: `backend/app/tracking/counts.py`
- Modify: `backend/app/schemas.py`, `backend/app/routes.py`, `backend/app/admin/schemas.py`, `backend/app/admin/routes.py`
- Test: append to `backend/tests/test_click_tracking.py`

**Interfaces:**
- Consumes: `Click` (Task 3); `_make_link`, `_clicks`, `sign_up` test helpers (Task 4).
- Produces: `async click_counts(db: AsyncSession, link_ids: Collection[int]) -> dict[int, int]`; `async single_link_click_count(db: AsyncSession, link_id: int) -> int` in `app.routes` (503 on database error); `LinkResponse.click_count: int`; `AdminLinkItem.click_count: int`; `_to_link_response(link, now=None, click_count=0)`; `_to_link_item(link, owner, now, click_count=0)`.

- [ ] **Step 1: Write the failing test**

Append to `backend/tests/test_click_tracking.py`:

```python
async def _visit(client: AsyncClient, short_code: str, times: int) -> None:
    for _ in range(times):
        assert (await client.get(f"/{short_code}", follow_redirects=False)).status_code == 302


async def test_click_counts_in_owner_and_admin_apis(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    uma, uma_id = await sign_up(api_client, "uma")
    bob, _ = await sign_up(api_client, "bob")
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    popular = await _make_link(uma, "https://example.com/popular")
    quiet = await _make_link(uma, "https://example.com/quiet")
    bobs = await _make_link(bob, "https://example.com/bob")
    assert popular["click_count"] == 0  # a new link has no clicks

    visitor = await api_client()
    await _visit(visitor, popular["short_code"], 2)
    await _visit(visitor, bobs["short_code"], 3)

    # Owner: list, detail and edit answers; another user's clicks never appear.
    items = (await uma.get("/api/v1/links")).json()["items"]
    assert {item["id"]: item["click_count"] for item in items} == {
        popular["id"]: 2,
        quiet["id"]: 0,
    }
    assert (await uma.get(f"/api/v1/links/{popular['id']}")).json()["click_count"] == 2
    patched = await uma.patch(f"/api/v1/links/{popular['id']}", json={"tags": ["promo"]})
    assert patched.status_code == 200, patched.text
    assert patched.json()["click_count"] == 2
    bob_items = (await bob.get("/api/v1/links")).json()["items"]
    assert [(item["id"], item["click_count"]) for item in bob_items] == [(bobs["id"], 3)]

    # Admin: links list, one user's links, recent links on the overview, moderation answers.
    listed = (await admin.get("/api/v1/admin/links", params={"page_size": 100})).json()["items"]
    counts = {item["id"]: item["click_count"] for item in listed}
    assert (counts[popular["id"]], counts[quiet["id"]], counts[bobs["id"]]) == (2, 0, 3)
    user_links = (await admin.get(f"/api/v1/admin/users/{uma_id}/links")).json()["items"]
    assert {item["id"]: item["click_count"] for item in user_links} == {
        popular["id"]: 2,
        quiet["id"]: 0,
    }
    recent = (await admin.get("/api/v1/admin/stats")).json()["recent_links"]
    assert {item["id"]: item["click_count"] for item in recent}[bobs["id"]] == 3
    disabled = await admin.post(f"/api/v1/admin/links/{bobs['id']}/disable")
    assert disabled.status_code == 200, disabled.text
    assert disabled.json()["click_count"] == 3
```

- [ ] **Step 2: Run it to see it fail**

Run: `.venv/Scripts/python.exe -mpytest tests/test_click_tracking.py::test_click_counts_in_owner_and_admin_apis -q`
Expected: FAIL with `KeyError: 'click_count'`.

- [ ] **Step 3: Add the count query**

Create `backend/app/tracking/counts.py`:

```python
"""Total clicks per link, for the page of links an API answer returns."""

from collections.abc import Collection

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Click


async def click_counts(db: AsyncSession, link_ids: Collection[int]) -> dict[int, int]:
    """One grouped COUNT over at most a page of links (uses ix_clicks_link_id_clicked_at).

    Links without clicks are missing from the result; read it with `.get(link_id, 0)`.
    """
    if not link_ids:
        return {}
    rows = await db.execute(
        select(Click.link_id, func.count())
        .where(Click.link_id.in_(list(link_ids)))
        .group_by(Click.link_id)
    )
    return {link_id: count for link_id, count in rows.all()}
```

- [ ] **Step 4: Add the field to both response models**

In `backend/app/schemas.py`, in `class LinkResponse`, after `updated_at`:

```python
    # Total clicks (bots excluded). Always 0 in the answer that creates the link.
    click_count: int = 0
```

In `backend/app/admin/schemas.py`, in `class AdminLinkItem`, after `created_at`:

```python
    click_count: int = 0
```

- [ ] **Step 5: Fill the counts in the owner routes**

In `backend/app/routes.py`, add the import:

```python
from app.tracking.counts import click_counts
```

Replace `_to_link_response` with:

```python
def _to_link_response(
    link: Link, now: datetime | None = None, click_count: int = 0
) -> LinkResponse:
    return LinkResponse(
        id=link.id,
        short_code=link.short_code,
        short_url=build_short_url(link.short_code),
        url=link.original_url,
        user_id=link.user_id,
        tags=list(link.tags or []),
        expires_at=link.expires_at,
        status=link_status(link, now or datetime.now(UTC)),
        created_at=link.created_at,
        updated_at=link.updated_at,
        click_count=click_count,
    )
```

Add after `database_unavailable`:

```python
async def single_link_click_count(db: AsyncSession, link_id: int) -> int:
    """Total clicks of one link, for answers about a single link (owner and admin routes)."""
    try:
        return (await click_counts(db, [link_id])).get(link_id, 0)
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "counting clicks", "Unable to load the link right now."
        ) from exc
```

In `list_my_links`, inside the `try`, after `links = result.scalars().all()`:

```python
        counts = await click_counts(db, [link.id for link in links])
```

and change the items line to:

```python
        items=[_to_link_response(link, now, counts.get(link.id, 0)) for link in links],
```

In `get_my_link`, replace `return _to_link_response(link)` with:

```python
    return _to_link_response(link, click_count=await single_link_click_count(db, link.id))
```

In `update_link`, replace the final `return _to_link_response(link, now)` with:

```python
    return _to_link_response(link, now, await single_link_click_count(db, link.id))
```

`create_link` stays as it is (default 0).

- [ ] **Step 6: Fill the counts in the admin routes**

In `backend/app/admin/routes.py`, change the `app.routes` import and add one:

```python
from app.routes import DbSession, database_unavailable, single_link_click_count
from app.tracking.counts import click_counts
```

Replace `_to_link_item` with:

```python
def _to_link_item(
    link: Link, owner: User | None, now: datetime, click_count: int = 0
) -> AdminLinkItem:
    return AdminLinkItem(
        id=link.id,
        short_code=link.short_code,
        short_url=build_short_url(link.short_code),
        url=link.original_url,
        tags=list(link.tags or []),
        expires_at=link.expires_at,
        status=link_status(link, now),
        effective_status=effective_link_status(link, owner, now),
        disabled_at=link.disabled_at,
        deleted_at=link.deleted_at,
        created_at=link.created_at,
        click_count=click_count,
        owner=None
        if owner is None
        else LinkOwner(
            id=owner.id,
            name=owner.name,
            email=owner.email,
            blocked=owner.blocked_at is not None,
            deleted=owner.deleted_at is not None,
        ),
    )
```

In `_list_links`, inside the `try`, after the `rows = (...).all()` statement:

```python
        counts = await click_counts(db, [link.id for link, _ in rows])
```

and change the items line to:

```python
        items=[_to_link_item(link, owner, now, counts.get(link.id, 0)) for link, owner in rows],
```

In the stats route (`@router.get("/stats")`), inside the `try`, after the `recent_links = (...).all()` statement:

```python
        recent_counts = await click_counts(db, [link.id for link, _ in recent_links])
```

and change the `recent_links=` argument to:

```python
        recent_links=[
            _to_link_item(link, owner, now, recent_counts.get(link.id, 0))
            for link, owner in recent_links
        ],
```

In `_change_link`, replace the final `return _to_link_item(link, owner, now)` with:

```python
    return _to_link_item(link, owner, now, await single_link_click_count(db, link.id))
```

- [ ] **Step 7: Run the test to see it pass, then everything**

Run: `.venv/Scripts/python.exe -mpytest tests/test_click_tracking.py -q`
Expected: `10 passed`.

Run: `.venv/Scripts/python.exe -mpytest -q`
Expected: all pass. `tests/test_auth.py`'s in-memory session answers unknown queries with no rows, so the count query gives `{}` there. If an in-memory test does fail on the count query, make that fake return an empty result for `FROM clicks`; do not change the route.

Run: `.venv/Scripts/python.exe -mruff check . && .venv/Scripts/python.exe -mruff format --check .`
Expected: clean.

- [ ] **Step 8: Checkpoint (owner commits)**

Files: `backend/app/tracking/counts.py`, `backend/app/schemas.py`, `backend/app/routes.py`, `backend/app/admin/schemas.py`, `backend/app/admin/routes.py`, `backend/tests/test_click_tracking.py`.
Suggested message: `feat(tracking): return click counts in owner and admin link APIs`

---

### Task 6: Show counts on the dashboard and admin panel; privacy attribution

**Files:**
- Modify: `frontend/src/lib/links.ts`, `frontend/src/components/dashboard/linkDisplay.tsx`, `frontend/src/components/dashboard/LinkCard.tsx`, `frontend/src/components/dashboard/LinkTable.tsx`, `frontend/src/app/privacy/page.tsx`
- Modify: `admin/src/lib/admin.ts`, `admin/src/lib/format.ts`, `admin/src/components/links/LinkList.tsx`

**Interfaces:**
- Consumes: `click_count` in `LinkResponse` and `AdminLinkItem` (Task 5).
- Produces: `formatClicks(count: number): string` in `frontend/src/components/dashboard/linkDisplay.tsx` and in `admin/src/lib/format.ts` (`"1 click"`, `"0 clicks"`, `"1,204 clicks"`).

- [ ] **Step 1: Types**

In `frontend/src/lib/links.ts`, in `interface ShortenedLink`, after `updated_at: string | null;`:

```ts
  /** Total clicks, bots excluded. */
  click_count: number;
```

In `admin/src/lib/admin.ts`, in `interface AdminLink`, after `created_at: string;`:

```ts
  /** Total clicks, bots excluded. */
  click_count: number;
```

- [ ] **Step 2: Formatting helpers**

Append to `frontend/src/components/dashboard/linkDisplay.tsx` and to `admin/src/lib/format.ts`:

```ts
/** "1 click", "12 clicks", "1,204 clicks". */
export function formatClicks(count: number): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? "click" : "clicks"}`;
}
```

- [ ] **Step 3: Dashboard card and table**

In `frontend/src/components/dashboard/LinkCard.tsx`, change the import to `import { formatClicks, splitUrl, TagList } from "./linkDisplay";` and the Status tile to:

```tsx
        <InfoTile icon={ClockIcon} label="Status">
          <StatusPill tone={status.tone}>{status.label}</StatusPill>
          <span className="mt-1 block text-xs text-muted">{formatClicks(link.click_count)}</span>
        </InfoTile>
```

In `frontend/src/components/dashboard/LinkTable.tsx`, change the import to `import { formatClicks, splitUrl, TagList } from "./linkDisplay";` and the status cell to:

```tsx
      <td className={cellClass}>
        <StatusPill tone={status.tone}>{status.label}</StatusPill>
        <span className="mt-1 block whitespace-nowrap text-xs text-muted">
          {formatClicks(link.click_count)}
        </span>
      </td>
```

- [ ] **Step 4: Admin links list**

In `admin/src/components/links/LinkList.tsx`, change the import to `import { LINK_STATUSES, formatClicks, formatDate, ownerStopReason } from "@/lib/format";` and the dates column to:

```tsx
      <div className="text-xs text-muted lg:w-32">
        <p>Created {formatDate(link.created_at)}</p>
        <p>{link.expires_at ? `Ends ${formatDate(link.expires_at)}` : "No end date"}</p>
        <p className="font-semibold text-foreground">{formatClicks(link.click_count)}</p>
      </div>
```

- [ ] **Step 5: Privacy page attribution (DB-IP CC BY 4.0)**

In `frontend/src/app/privacy/page.tsx`, in the "Information collected when a link is opened" section, after the `<p>` that starts "We do not show IP addresses":

```tsx
        <p>
          Approximate location uses{" "}
          <a href="https://db-ip.com" rel="noopener noreferrer" target="_blank">
            IP Geolocation by DB-IP
          </a>
          .
        </p>
```

- [ ] **Step 6: Type check, lint, build both apps**

Run from `frontend/`: `npx tsc --noEmit && npm run lint && npm run build`
Run from `admin/`: `npx tsc --noEmit && npm run lint && npm run build`
Expected: no type errors, no lint errors, a successful build with its route list for each. If `tsc` reports an object literal missing `click_count` (a fixture or mock), add `click_count: 0` to it.

- [ ] **Step 7: Browser check**

With the owner's dev servers running (backend :8000, frontend :3000, admin :3001):
1. Register a throwaway account on :3000 (`wt-clicks@example.com`), create a link, open its short URL twice, reload `/dashboard/links`: the card (narrow viewport) and the table (wide viewport) both show "2 clicks".
2. On :3001, sign in as a temporary admin (created from the Super admin page or set directly in the dev database), open Links: the row shows "2 clicks".
3. `/privacy` shows the DB-IP line and the link opens db-ip.com.
4. Clean up: delete the throwaway account, its links and clicks, and the temporary admin from the dev database (never the owner's own super admin), and remove `.playwright-mcp/` if it was created.

- [ ] **Step 8: Checkpoint (owner commits)**

Files: the eight frontend and admin files above.
Suggested message: `feat(tracking): show click counts on the dashboard and admin links`

---

### Task 7: Documentation and final verification

**Files:**
- Modify: `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`, `docs/PROJECT_STATUS.md`, `docs/DEVELOPMENT_PLAN.md`, `README.md`

- [ ] **Step 1: ADR-016**

In `docs/DECISIONS.md`, add after ADR-015 (before `### Pending decisions`):

```markdown
### ADR-016: Click tracking: anonymous rows, recorded after the redirect

**Date:** 2026-12-17
**Status:** Accepted

**Context:** Phase 5 must record clicks (time, referrer, approximate location, language, device type, OS, browser) for the Phase 6 analytics, without slowing redirects and within what the privacy and cookie pages already promise: no cookie on redirects, IP addresses never shown, no visitor ever identified.

**Decision:**
- One row per successful redirect in `clicks` (migration `0007_clicks`). Only the referrer host, country and city, first language tag, device type, OS family and browser family are kept. The IP, full referrer URL and full user agent are never stored.
- The redirect builds the row in memory and inserts it in a FastAPI background task with its own session (`record_click`), after the 302 is sent. Any failure is logged by exception type and dropped; the redirect never changes.
- Location comes from an optional local MaxMind-format database (`GEOIP_DATABASE_PATH`): DB-IP Lite City (CC BY 4.0, attribution on the privacy page) or MaxMind GeoLite2 City. No third-party API is called. Without the file, location is unknown.
- Bots and link-preview fetchers (ua-parser's "Spider" plus a short list) are redirected but not counted.
- Total clicks only. Unique visitors would need a cookie or a stored IP, which the site promises not to use.
- Counts are one grouped `COUNT(*)` over the returned page of links (index `ix_clicks_link_id_clicked_at`). No counter column until measurements need one (Phase 10).

**Consequences:** Clicks that fail to save are lost (logged). Behind a reverse proxy every click has the proxy's address, so location is unknown until forwarded headers are trusted (Phase 10/11). Locally every visit is from 127.0.0.1, so location is always unknown in development. Click rows of soft-deleted links are kept; a 2-year retention job is Phase 10/11.
```

- [ ] **Step 2: ARCHITECTURE, PROJECT_STATUS, DEVELOPMENT_PLAN, README**

- `docs/ARCHITECTURE.md`: add the `clicks` table to the data model, the `app/tracking/` modules to the backend modules, and to the redirect data flow: "active link: build the click (parse headers, look up location, drop the IP), respond 302, then insert the click in a background task". Mention `click_count` on `LinkResponse` and `AdminLinkItem`.
- `docs/PROJECT_STATUS.md`: Current Phase "Phase 5 (Click tracking) complete; Phase 6 next". Add Phase 5 to Completed Work; replace the "No analytics panels ... click tracking is Phase 5" note with "Click counts only; charts are Phase 6". Known issues: proxy IP limitation, location always unknown locally, no retention job yet. Latest Verification: the real numbers from Step 3. Next task: Phase 6 analytics dashboard.
- `docs/DEVELOPMENT_PLAN.md`: `### Phase 5: Click tracking (completed)`, `### Phase 6: Analytics dashboard (next)`, and the milestones table if it lists Phase 5.
- `README.md`: features (click tracking and counts), the optional `GEOIP_DATABASE_PATH` setup step (download DB-IP Lite City into `backend/data/`), the `0007_clicks` migration, and the new dependencies installed by `pip install -r requirements.txt`.

- [ ] **Step 3: Final verification**

From `backend/`:
- `.venv/Scripts/python.exe -mpytest -q`: all pass; record the count.
- `.venv/Scripts/python.exe -mruff check . && .venv/Scripts/python.exe -mruff format --check .`: clean.
- `DATABASE_URL="$TESTURL" .venv/Scripts/python.exe -malembic current` and `.venv/Scripts/python.exe -malembic current`: both `0007_clicks (head)`.

From `frontend/` and `admin/`: `npx tsc --noEmit && npm run lint && npm run build`: clean.

`git status`: only the files in this plan changed (plus the owner's own `.claude/` logs); no `.mmdb` file, nothing under `backend/data/`.

Write the real results into PROJECT_STATUS "Latest Verification".

- [ ] **Step 4: Checkpoint (owner commits)**

Files: the five docs.
Suggested message: `docs: record Phase 5 click tracking (ADR-016, status, architecture, README)`

---

## Self-review notes

- Spec coverage: table and migration (Task 3); parsers, bots, device rules, truncation (Task 1); location lookup and its failure modes (Task 2); background recording, dependency override, error handling, no cookie, no-store (Task 4); counts on list, detail, PATCH, POST = 0, admin list, user links, stats (Task 5); dashboard, admin and privacy attribution (Task 6); setting, `.env.example`, git-ignored data folder, dependencies (Task 1); ADR-016 and docs (Task 7). Every test named in the spec's Testing section is in Tasks 1, 2, 4 and 5.
- Spec deviations, both written back into the spec in Task 3 Step 6: `id` is auto-increment like every other table (not `IDENTITY`), and counts use a separate grouped query instead of a joined subquery.
- Names used across tasks: `click_counts`, `single_link_click_count`, `build_click`, `record_click`, `get_click_session_factory`, `ClickSessionFactory`, `GeoLookup`, `geo_lookup`, `DeviceInfo`, `formatClicks`, `_make_link`, `_clicks`, `_visit` — each defined once, in the task listed in its Interfaces block.
