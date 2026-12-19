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
        if self._reader is None and not self._unavailable and self._path is not None:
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
