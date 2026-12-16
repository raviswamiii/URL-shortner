import re
from datetime import datetime

from pydantic import BaseModel, field_validator

from app.shortener import validate_destination_url

EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_LENGTH = 128


def _normalize_email(raw_email: str) -> str:
    email = raw_email.strip().lower()
    if not email or len(email) > 255 or not EMAIL_PATTERN.match(email):
        raise ValueError("Enter a valid email address like name@example.com.")
    return email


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
        return _normalize_email(value)

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        if len(value) < MIN_PASSWORD_LENGTH:
            raise ValueError(f"Use at least {MIN_PASSWORD_LENGTH} characters.")
        if len(value) > MAX_PASSWORD_LENGTH:
            raise ValueError(f"Use {MAX_PASSWORD_LENGTH} characters or fewer.")
        return value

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
        return _normalize_email(value)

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
    created_at: datetime


class AuthSessionResponse(BaseModel):
    """Authenticated user payload alongside the active CSRF token."""

    user: UserResponse
    csrf_token: str


class LinkCreateRequest(BaseModel):
    """Request payload for creating a shortened link."""

    url: str

    @field_validator("url")
    @classmethod
    def validate_url(cls, value: str) -> str:
        return validate_destination_url(value)


class LinkResponse(BaseModel):
    """Response payload representing a shortened link."""

    id: int
    short_code: str
    short_url: str
    url: str
    user_id: int | None = None
    created_at: datetime
