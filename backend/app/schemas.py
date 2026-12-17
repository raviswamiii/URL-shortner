import re
from datetime import UTC, datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.models import (
    MAX_CONTACT_MESSAGE_LENGTH,
    MAX_DEFAULT_EXPIRY_DAYS,
    MIN_CONTACT_MESSAGE_LENGTH,
)
from app.shortener import (
    LinkStatus,
    normalize_tags,
    validate_alias,
    validate_destination_url,
)

EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_LENGTH = 128

# Keep in step with `topics` in frontend/src/components/contact/ContactForm.tsx.
ContactTopic = Literal[
    "General question",
    "Plans and billing",
    "Branded domains",
    "API and developers",
    "Report a problem",
    "Report a harmful link",
]


def normalize_email(raw_email: str) -> str:
    email = raw_email.strip().lower()
    if not email or len(email) > 255 or not EMAIL_PATTERN.match(email):
        raise ValueError("Enter a valid email address like name@example.com.")
    return email


def check_new_password(value: str) -> str:
    """Length rules for a password someone chooses (sign-up and password changes)."""
    if len(value) < MIN_PASSWORD_LENGTH:
        raise ValueError(f"Use at least {MIN_PASSWORD_LENGTH} characters.")
    if len(value) > MAX_PASSWORD_LENGTH:
        raise ValueError(f"Use {MAX_PASSWORD_LENGTH} characters or fewer.")
    return value


def check_person_name(raw_name: str) -> str:
    name = raw_name.strip()
    if not name or len(name) > 120:
        raise ValueError("Enter a name (up to 120 characters).")
    return name


def _future_expiry(value: datetime | None) -> datetime | None:
    """Require expiry dates to be in the future; dates without a timezone are read as UTC."""
    if value is None:
        return None
    expires_at = value if value.tzinfo else value.replace(tzinfo=UTC)
    if expires_at <= datetime.now(UTC):
        raise ValueError("Choose an expiration date in the future.")
    return expires_at


class HealthResponse(BaseModel):
    """Response payload for the health-check endpoint."""

    status: str
    database: str


class RegisterRequest(BaseModel):
    """Request payload for creating a user account."""

    name: str
    email: str
    password: str
    terms_accepted: bool

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        name = value.strip()
        if not name or len(name) > 120:
            raise ValueError("Enter your name (up to 120 characters).")
        return name

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        return normalize_email(value)

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        return check_new_password(value)

    @field_validator("terms_accepted")
    @classmethod
    def validate_terms(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Agree to the terms to create an account.")
        return value


class LoginRequest(BaseModel):
    """Request payload for logging in."""

    email: str
    password: str

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        return normalize_email(value)

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        if not value or len(value) > MAX_PASSWORD_LENGTH:
            raise ValueError("Enter your password.")
        return value


class UserResponse(BaseModel):
    """Public user profile returned to authenticated sessions."""

    id: int
    name: str
    email: str
    default_expiry_days: int | None = None
    created_at: datetime


class AuthSessionResponse(BaseModel):
    """Authenticated user payload alongside the active CSRF token."""

    user: UserResponse
    csrf_token: str


class LinkCreateRequest(BaseModel):
    """Request payload for creating a shortened link.

    `alias`, `tags`, `expires_at` and `domain_id` need a signed-in account. Leaving `expires_at`
    out applies the account's default expiration; sending `null` means the link never expires.
    `domain_id` must be one of the account's verified branded domains; leaving it out uses the
    default domain.
    """

    url: str
    alias: str | None = None
    tags: list[str] | None = None
    expires_at: datetime | None = None
    domain_id: int | None = Field(default=None, ge=1)

    @field_validator("url")
    @classmethod
    def validate_url(cls, value: str) -> str:
        return validate_destination_url(value)

    @field_validator("alias")
    @classmethod
    def validate_alias_field(cls, value: str | None) -> str | None:
        # An empty alias field means "generate a code for me".
        if value is None or not value.strip():
            return None
        return validate_alias(value)

    @field_validator("tags")
    @classmethod
    def validate_tags(cls, value: list[str] | None) -> list[str] | None:
        return None if value is None else normalize_tags(value)

    @field_validator("expires_at")
    @classmethod
    def validate_expires_at(cls, value: datetime | None) -> datetime | None:
        return _future_expiry(value)


class LinkUpdateRequest(BaseModel):
    """Partial update of an owned link. Only the fields sent are changed.

    `expires_at: null` removes the expiration; `url`, `alias` and `tags` cannot be null.
    """

    url: str | None = None
    alias: str | None = None
    tags: list[str] | None = None
    expires_at: datetime | None = None

    @field_validator("url")
    @classmethod
    def validate_url(cls, value: str | None) -> str:
        if value is None:
            raise ValueError("Enter a destination URL.")
        return validate_destination_url(value)

    @field_validator("alias")
    @classmethod
    def validate_alias_field(cls, value: str | None) -> str:
        if value is None:
            raise ValueError("Enter an alias.")
        return validate_alias(value)

    @field_validator("tags")
    @classmethod
    def validate_tags(cls, value: list[str] | None) -> list[str]:
        return normalize_tags(value or [])

    @field_validator("expires_at")
    @classmethod
    def validate_expires_at(cls, value: datetime | None) -> datetime | None:
        return _future_expiry(value)


class LinkResponse(BaseModel):
    """Response payload representing a shortened link."""

    id: int
    short_code: str
    short_url: str
    url: str
    user_id: int | None = None
    # Branded domain of the link; null for the default domain.
    domain_id: int | None = None
    tags: list[str] = []
    expires_at: datetime | None = None
    status: LinkStatus = "active"
    created_at: datetime
    updated_at: datetime | None = None
    # Total clicks (bots excluded). Always 0 in the answer that creates the link.
    click_count: int = 0


class LinkListResponse(BaseModel):
    """One page of the signed-in user's links."""

    items: list[LinkResponse]
    total: int
    page: int
    page_size: int


class LinkSummaryResponse(BaseModel):
    """Counts of the signed-in user's non-deleted links, for the dashboard overview."""

    total: int
    active: int
    expired: int
    expiring_soon: int
    """Active links that stop working within the next 7 days."""
    disabled: int = 0
    """Links a moderator disabled; counted in `total` but not in `active`."""


class AliasAvailabilityResponse(BaseModel):
    """Whether a custom alias can be used, with the reason when it can't."""

    alias: str
    available: bool
    reason: str | None = None


class ContactMessageRequest(BaseModel):
    """Message from the public Contact page. Topics match the form's Topic menu."""

    name: str
    email: str
    topic: ContactTopic
    message: str

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        name = value.strip()
        if not name or len(name) > 120:
            raise ValueError("Enter your name (up to 120 characters).")
        return name

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        return normalize_email(value)

    @field_validator("message")
    @classmethod
    def validate_message(cls, value: str) -> str:
        message = value.strip()
        if not MIN_CONTACT_MESSAGE_LENGTH <= len(message) <= MAX_CONTACT_MESSAGE_LENGTH:
            raise ValueError(
                f"Write a message of {MIN_CONTACT_MESSAGE_LENGTH} to "
                f"{MAX_CONTACT_MESSAGE_LENGTH} characters."
            )
        return message


class ContactMessageResponse(BaseModel):
    """Confirms a contact message was stored."""

    status: Literal["received"] = "received"


class PreferencesUpdateRequest(BaseModel):
    """Account preferences. `default_expiry_days: null` means new links never expire."""

    default_expiry_days: int | None

    @field_validator("default_expiry_days")
    @classmethod
    def validate_default_expiry_days(cls, value: int | None) -> int | None:
        if value is not None and not 1 <= value <= MAX_DEFAULT_EXPIRY_DAYS:
            raise ValueError(f"Choose between 1 and {MAX_DEFAULT_EXPIRY_DAYS} days.")
        return value


class PasswordChangeRequest(BaseModel):
    """A password change by the signed-in account (dashboard settings and the admin panel).

    `revoke_api_keys` also revokes every API key of the account in the same transaction.
    Keys otherwise survive a password change, so routine changes don't break integrations.
    """

    current_password: str
    new_password: str
    revoke_api_keys: bool = False

    @field_validator("current_password")
    @classmethod
    def validate_current(cls, value: str) -> str:
        if not value or len(value) > MAX_PASSWORD_LENGTH:
            raise ValueError("Enter your current password.")
        return value

    @field_validator("new_password")
    @classmethod
    def validate_new(cls, value: str) -> str:
        return check_new_password(value)


class PasswordChangeResponse(BaseModel):
    """A password change succeeded: other sessions ended; says how many API keys were revoked."""

    revoked_api_keys: int
