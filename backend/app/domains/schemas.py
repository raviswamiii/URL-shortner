"""Request and response bodies of the branded domain API (ADR-018)."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, field_validator

from app.domains.hostnames import normalize_domain
from app.shortener import validate_destination_url

DomainStatus = Literal["pending", "verified"]


class DnsRecord(BaseModel):
    """A record the customer adds at their DNS provider."""

    type: Literal["TXT", "CNAME"]
    name: str
    value: str


class DomainCreateRequest(BaseModel):
    hostname: str

    @field_validator("hostname")
    @classmethod
    def validate_hostname(cls, value: str) -> str:
        return normalize_domain(value)


class DomainRedirectsRequest(BaseModel):
    """Change a domain's redirects. Only the fields sent change; `null` or "" turns one off.

    Both URLs are checked like link destinations; the route also refuses addresses on the domain
    itself, which would send visitors round in a loop.
    """

    root_redirect_url: str | None = None
    not_found_redirect_url: str | None = None

    @field_validator("root_redirect_url", "not_found_redirect_url")
    @classmethod
    def validate_redirect_url(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        return validate_destination_url(value)


class DomainResponse(BaseModel):
    id: int
    hostname: str
    status: DomainStatus
    verified_at: datetime | None = None
    last_checked_at: datetime | None = None
    # Why the last ownership check failed, in words for the user.
    last_check_error: str | None = None
    created_at: datetime
    # Links on the domain that aren't deleted (they stop working if the domain is removed).
    link_count: int = 0
    # Where `https://<hostname>/` goes, and where unknown codes go; null answers 404.
    root_redirect_url: str | None = None
    not_found_redirect_url: str | None = None
    # TXT record proving ownership; CNAME record sending visits to the app.
    verification_record: DnsRecord
    routing_record: DnsRecord


class DomainListResponse(BaseModel):
    items: list[DomainResponse]
    # Most domains one account may have (pending ones included).
    limit: int
