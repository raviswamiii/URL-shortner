"""Branded domain names, Host headers and the TXT ownership check, without a database (ADR-018)."""

import dns.exception
import dns.resolver
import pytest

from app.domains import dns_check
from app.domains.dns_check import (
    DnsLookupError,
    lookup_txt,
    txt_record_found,
    verification_name,
    verification_value,
)
from app.domains.hostnames import InvalidDomainError, host_from_header, normalize_domain

OWN = {"shrto9.com", "localhost", "127.0.0.1"}


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("go.brand.com", "go.brand.com"),
        ("  GO.Brand.COM  ", "go.brand.com"),
        ("https://go.brand.com/", "go.brand.com"),
        ("http://go.brand.com", "go.brand.com"),
        ("go.brand.com.", "go.brand.com"),
        ("brand.co.uk", "brand.co.uk"),
        ("a-b.my-brand.io", "a-b.my-brand.io"),
        ("münchen.de", "xn--mnchen-3ya.de"),
        ("notshrto9.com", "notshrto9.com"),
    ],
)
def test_normalize_domain_accepts_and_normalizes(raw: str, expected: str) -> None:
    assert normalize_domain(raw, OWN) == expected


@pytest.mark.parametrize(
    ("raw", "message"),
    [
        ("", "Enter a domain"),
        ("   ", "Enter a domain"),
        ("brand", "full domain"),
        ("go.brand.com/launch", "without a path or port"),
        ("go.brand.com:8443", "without a path or port"),
        ("user@go.brand.com", "without a path or port"),
        ("go brand.com", "without a path or port"),
        ("go.brand.com?x=1", "without a path or port"),
        ("192.168.1.10", "valid domain"),
        ("[::1]", "without a path or port"),
        ("-go.brand.com", "hyphen"),
        ("go-.brand.com", "hyphen"),
        ("go_x.brand.com", "hyphen"),
        ("go..brand.com", "valid domain"),
        ("a" * 64 + ".com", "valid domain"),
        (("abcdefghij." * 25) + "com", "too long"),
        ("x" * 301, "too long"),
        ("brand.c", "valid domain"),
        ("brand.123", "valid domain"),
        ("printer.local", "private networks"),
        ("app.localhost", "private networks"),
        ("go.brand.test", "private networks"),
        ("shrto9.com", "belongs to SHRTO9"),
        ("go.shrto9.com", "belongs to SHRTO9"),
        ("GO.SHRTO9.COM.", "belongs to SHRTO9"),
    ],
)
def test_normalize_domain_rejects_with_a_message(raw: str, message: str) -> None:
    with pytest.raises(InvalidDomainError, match=message):
        normalize_domain(raw, OWN)


def test_normalize_domain_refuses_the_configured_app_hosts_by_default() -> None:
    # SHORT_BASE_URL and FRONTEND_URL are localhost here; their subdomains are refused too.
    with pytest.raises(InvalidDomainError):
        normalize_domain("go.localhost")


@pytest.mark.parametrize(
    ("header", "expected"),
    [
        ("go.brand.com", "go.brand.com"),
        ("GO.Brand.com:443", "go.brand.com"),
        ("go.brand.com.", "go.brand.com"),
        ("go.brand.com.:8080", "go.brand.com"),
        ("localhost:8000", "localhost"),
        ("127.0.0.1:8000", "127.0.0.1"),
        ("[::1]:8000", "::1"),
        ("[0:0:0:0:0:0:0:1]", "::1"),
        (None, None),
        ("", None),
        ("go brand.com", None),
        ("go.brand.com:", None),
        ("go.brand.com:123456", None),
        ("go..brand.com", None),
        (".brand.com", None),
        ("évil.com", None),
        ("[not-an-ip]", None),
        ("user@go.brand.com", None),
        ("go.brand.com/x", None),
        ("a" * 301, None),
    ],
)
def test_host_from_header_normalizes_or_gives_none(
    header: str | None, expected: str | None
) -> None:
    assert host_from_header(header) == expected


def test_verification_record_has_its_own_name() -> None:
    assert verification_name("go.brand.com") == "_shrto9-verify.go.brand.com"
    assert verification_value("abc123") == "shrto9-verify=abc123"


def _lookup(values: list[str]):
    async def lookup(name: str) -> list[str]:
        assert name == "_shrto9-verify.go.brand.com"
        return values

    return lookup


async def test_txt_record_found_needs_this_domains_exact_token() -> None:
    assert await txt_record_found(_lookup(["shrto9-verify=tok"]), "go.brand.com", "tok")
    assert await txt_record_found(
        _lookup(["v=spf1 -all", "  shrto9-verify=tok  "]), "go.brand.com", "tok"
    )
    assert not await txt_record_found(_lookup([]), "go.brand.com", "tok")
    assert not await txt_record_found(_lookup(["shrto9-verify=other"]), "go.brand.com", "tok")
    assert not await txt_record_found(_lookup(["shrto9-verify=tok2"]), "go.brand.com", "tok")
    assert not await txt_record_found(_lookup(["tok"]), "go.brand.com", "tok")


class _FakeRecord:
    def __init__(self, *strings: bytes) -> None:
        self.strings = strings


def _fake_resolver(outcome):
    class FakeResolver:
        lifetime = None

        async def resolve(self, name: str, rdtype: str, search: bool = True):
            assert rdtype == "TXT" and search is False
            assert FakeResolver.lifetime == dns_check.LOOKUP_TIMEOUT_SECONDS
            if isinstance(outcome, Exception):
                raise outcome
            return outcome

        def __setattr__(self, key, value):
            setattr(FakeResolver, key, value)

    return FakeResolver


@pytest.mark.parametrize(
    "error", [dns.resolver.NXDOMAIN(), dns.resolver.NoAnswer()], ids=["nxdomain", "no-answer"]
)
async def test_lookup_txt_treats_a_missing_record_as_none(
    monkeypatch: pytest.MonkeyPatch, error: Exception
) -> None:
    monkeypatch.setattr(dns_check.dns.asyncresolver, "Resolver", _fake_resolver(error))
    assert await lookup_txt("_shrto9-verify.go.brand.com") == []


@pytest.mark.parametrize(
    "error",
    [dns.exception.Timeout(), dns.resolver.NoNameservers(), dns.resolver.NoResolverConfiguration()],
    ids=["timeout", "servfail", "no-config"],
)
async def test_lookup_txt_reports_unreachable_dns(
    monkeypatch: pytest.MonkeyPatch, error: Exception
) -> None:
    monkeypatch.setattr(dns_check.dns.asyncresolver, "Resolver", _fake_resolver(error))
    with pytest.raises(DnsLookupError, match="couldn't reach the DNS servers"):
        await lookup_txt("_shrto9-verify.go.brand.com")


async def test_lookup_txt_joins_each_records_strings(monkeypatch: pytest.MonkeyPatch) -> None:
    answer = [_FakeRecord(b"shrto9-verify=", b"tok"), _FakeRecord(b"v=spf1 -all")]
    monkeypatch.setattr(dns_check.dns.asyncresolver, "Resolver", _fake_resolver(answer))
    assert await lookup_txt("_shrto9-verify.go.brand.com") == ["shrto9-verify=tok", "v=spf1 -all"]
