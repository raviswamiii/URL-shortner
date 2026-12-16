from datetime import datetime

from pydantic import BaseModel, field_validator

from app.shortener import validate_destination_url


class HealthResponse(BaseModel):
    """Response payload for the health-check endpoint."""

    status: str
    database: str


class LinkCreateRequest(BaseModel):
    """Request payload for creating a shortened link."""

    url: str

    @field_validator("url")
    @classmethod
    def validate_url(cls, value: str) -> str:
        return validate_destination_url(value)


class LinkResponse(BaseModel):
    """Response payload representing a created shortened link."""

    id: int
    short_code: str
    short_url: str
    url: str
    created_at: datetime
