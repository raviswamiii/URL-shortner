"""Request and response bodies of the branded domain API (ADR-018)."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, field_validator

from app.domains.hostnames import normalize_domain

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
    # TXT record proving ownership; CNAME record sending visits to the app.
    verification_record: DnsRecord
    routing_record: DnsRecord


class DomainListResponse(BaseModel):
    items: list[DomainResponse]
    # Most domains one account may have (pending ones included).
    limit: int
