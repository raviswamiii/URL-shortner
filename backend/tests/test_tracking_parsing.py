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
