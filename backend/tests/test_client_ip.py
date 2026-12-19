"""Visitor IP behind trusted proxies (Phase 10, app/client_ip.py and TRUSTED_PROXY_IPS).

A forged X-Forwarded-For must never change the address used for rate limits and click
locations, and a mistyped setting must stop the app from starting.
"""

import pytest
from pydantic import ValidationError
from starlette.requests import Request

from app import serve
from app.client_ip import get_client_ip, rate_limit_address, resolve_client_ip
from app.config import Settings, parse_trusted_proxies, settings
from app.routes import anon_rate_limiter
from app.tracking.geo import GeoLookup
from app.tracking.recorder import build_click
from tests.conftest import ClientFactory

PROXIES = parse_trusted_proxies("10.0.0.0/8, 2001:db8::/32")


@pytest.mark.parametrize(
    ("peer", "forwarded_for", "expected"),
    [
        # Not from a trusted proxy: the header is ignored, whatever it says.
        ("198.51.100.7", ["6.6.6.6"], "198.51.100.7"),
        ("127.0.0.1", ["6.6.6.6"], "127.0.0.1"),
        # From our proxy: the address it appended is the visitor.
        ("10.0.0.2", ["198.51.100.9"], "198.51.100.9"),
        # The client sent its own header; our proxy appended the real address after it.
        ("10.0.0.2", ["6.6.6.6, 198.51.100.9"], "198.51.100.9"),
        ("10.0.0.2", ["10.9.9.9, 198.51.100.9"], "198.51.100.9"),
        # Two of our proxies in a row are skipped.
        ("10.0.0.2", ["6.6.6.6, 198.51.100.9, 10.0.0.1"], "198.51.100.9"),
        # Several header lines are one list, in order.
        ("10.0.0.2", ["6.6.6.6", "198.51.100.9"], "198.51.100.9"),
        # Every entry trusted, none, or malformed: our nearest proxy, never a client value.
        ("10.0.0.2", ["10.0.0.5, 10.0.0.1"], "10.0.0.2"),
        ("10.0.0.2", [], "10.0.0.2"),
        ("10.0.0.2", ["6.6.6.6, not-an-ip"], "10.0.0.2"),
        ("10.0.0.2", ["6.6.6.6, 198.51.100.9:443"], "10.0.0.2"),
        ("10.0.0.2", [""], "10.0.0.2"),
        # IPv6, and IPv4 seen through an IPv6 socket.
        ("2001:db8::1", ["2a00:1450:4001::5"], "2a00:1450:4001::5"),
        ("::ffff:10.0.0.2", ["198.51.100.9"], "198.51.100.9"),
        ("::ffff:198.51.100.7", ["6.6.6.6"], "198.51.100.7"),
        ("10.0.0.2", ["::ffff:198.51.100.9"], "198.51.100.9"),
        # No usable peer address.
        (None, ["6.6.6.6"], "unknown"),
    ],
)
def test_resolve_client_ip(peer: str | None, forwarded_for: list[str], expected: str) -> None:
    assert resolve_client_ip(peer, forwarded_for, PROXIES) == expected


def test_no_trusted_proxies_means_the_header_is_never_read() -> None:
    assert resolve_client_ip("10.0.0.2", ["198.51.100.9"], ()) == "10.0.0.2"


@pytest.mark.parametrize(
    "value", ["*", "0.0.0.0/0", "::/0", "10.0.0.300", "10.0.0.1/8", "localhost", "10.0.0.0/8,x"]
)
def test_a_bad_trusted_proxy_setting_stops_the_app(value: str) -> None:
    with pytest.raises(ValueError, match="TRUSTED_PROXY_IPS"):
        parse_trusted_proxies(value)
    with pytest.raises(ValidationError):
        Settings(
            database_url="postgresql+asyncpg://x/y", jwt_secret_key="k", trusted_proxy_ips=value
        )


def test_valid_trusted_proxy_settings() -> None:
    assert parse_trusted_proxies("") == ()
    assert [str(n) for n in parse_trusted_proxies(" 10.0.0.0/8 , 192.168.1.5,::1 ")] == [
        "10.0.0.0/8",
        "192.168.1.5/32",
        "::1/128",
    ]


def _request(peer: str, forwarded_for: list[str]) -> Request:
    headers = [(b"x-forwarded-for", value.encode()) for value in forwarded_for]
    return Request({"type": "http", "headers": headers, "client": (peer, 50000)})


def test_get_client_ip_uses_the_setting(monkeypatch: pytest.MonkeyPatch) -> None:
    request = _request("127.0.0.1", ["6.6.6.6, 8.8.8.8"])
    monkeypatch.setattr(settings, "trusted_proxy_ips", "")
    assert get_client_ip(request) == "127.0.0.1"
    monkeypatch.setattr(settings, "trusted_proxy_ips", "127.0.0.1")
    assert get_client_ip(request) == "8.8.8.8"


def test_rate_limits_count_an_ipv6_visitor_by_its_64_network() -> None:
    first = rate_limit_address("2001:db8:1:2:aaaa::1")
    assert first == "2001:db8:1:2::/64"
    assert rate_limit_address("2001:db8:1:2:ffff:ffff:ffff:ffff") == first
    assert rate_limit_address("2001:db8:1:3::1") != first
    assert rate_limit_address("203.0.113.5") == "203.0.113.5"
    assert rate_limit_address("unknown") == "unknown"


class _CapturingReader:
    def __init__(self) -> None:
        self.looked_up: list[str] = []

    def get(self, ip_address: str) -> object:
        self.looked_up.append(ip_address)
        return {"country": {"iso_code": "US"}}


def test_click_location_uses_the_resolved_address(monkeypatch: pytest.MonkeyPatch) -> None:
    reader = _CapturingReader()
    geo = GeoLookup(None, reader=reader)
    request = _request("127.0.0.1", ["1.1.1.1, 8.8.8.8"])

    monkeypatch.setattr(settings, "trusted_proxy_ips", "")
    build_click(1, request, geo)  # 127.0.0.1 is private: nothing to look up
    monkeypatch.setattr(settings, "trusted_proxy_ips", "127.0.0.1")
    click = build_click(1, request, geo)

    assert reader.looked_up == ["8.8.8.8"]
    assert click is not None and click.country_code == "US"


async def test_rate_limits_key_on_the_resolved_address(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The test client connects from 127.0.0.1, standing in for our proxy."""
    monkeypatch.setattr(anon_rate_limiter, "max_requests", 1)
    client = await api_client()

    async def shorten(forwarded_for: str) -> int:
        res = await client.post(
            "/api/v1/links",
            json={"url": "https://example.com/limit"},
            headers={"X-Forwarded-For": forwarded_for},
        )
        return res.status_code

    # Behind a trusted proxy each visitor has their own limit, and forging doesn't help.
    monkeypatch.setattr(settings, "trusted_proxy_ips", "127.0.0.1")
    assert await shorten("198.51.100.1") == 201
    assert await shorten("198.51.100.2") == 201
    assert await shorten("6.6.6.6, 198.51.100.1") == 429

    # Without trusted proxies the header is ignored: everyone here is 127.0.0.1.
    monkeypatch.setattr(settings, "trusted_proxy_ips", "")
    assert await shorten("198.51.100.3") == 201
    assert await shorten("198.51.100.4") == 429


def test_serve_turns_off_uvicorn_proxy_headers(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[dict] = []
    monkeypatch.setattr(serve.uvicorn, "run", lambda app, **options: calls.append(options))
    # Keep pytest's own log capture in place.
    monkeypatch.setattr(serve.logging.config, "dictConfig", lambda config: None)
    monkeypatch.setattr(settings, "log_format", "json")

    serve.main(["--port", "8123", "--workers", "4"])
    serve.main(["--reload"])

    # Uvicorn's access log (client IPs, query strings) stays off; every process logs as the app.
    assert [call["access_log"] for call in calls] == [False, False]
    formatter = calls[0]["log_config"]["formatters"]["default"]["()"]
    assert formatter == "app.logging_config.JsonFormatter"
    assert [call["proxy_headers"] for call in calls] == [False, False]
    assert [call["server_header"] for call in calls] == [False, False]
    assert (calls[0]["port"], calls[0]["workers"], calls[0]["reload"]) == (8123, 4, False)
    assert (calls[1]["workers"], calls[1]["reload"]) == (None, True)
    assert calls[0]["host"] == "127.0.0.1"
