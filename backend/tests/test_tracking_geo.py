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
