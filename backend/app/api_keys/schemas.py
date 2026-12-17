"""Request and response models for managing API keys (ADR-020).

The key itself appears in exactly one response, `ApiKeyCreatedResponse.secret`, when it is created.
Every other response shows only its prefix.
"""

from datetime import datetime

from pydantic import BaseModel, field_validator

from app.models import MAX_API_KEY_NAME_LENGTH, ApiKeyAccess
from app.schemas import MAX_PASSWORD_LENGTH


class ApiKeyCreateRequest(BaseModel):
    """A new key: a name to recognize it, its access level, and the account password."""

    name: str
    access: ApiKeyAccess
    password: str

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        name = " ".join(value.split())
        if not name:
            raise ValueError("Give the key a name, such as the app that will use it.")
        if len(name) > MAX_API_KEY_NAME_LENGTH:
            raise ValueError(f"Use {MAX_API_KEY_NAME_LENGTH} characters or fewer.")
        return name

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        if not value or len(value) > MAX_PASSWORD_LENGTH:
            raise ValueError("Enter your password.")
        return value


class ApiKeyResponse(BaseModel):
    """A key as listed: never the key itself, only its first characters."""

    id: int
    name: str
    prefix: str
    access: ApiKeyAccess
    created_at: datetime
    last_used_at: datetime | None


class ApiKeyCreatedResponse(BaseModel):
    """The one response that holds the full key. It can't be shown again."""

    api_key: ApiKeyResponse
    secret: str


class ApiKeyListResponse(BaseModel):
    """The account's live keys, newest first, and how many it may have."""

    items: list[ApiKeyResponse]
    limit: int
