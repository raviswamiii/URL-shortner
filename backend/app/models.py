from datetime import datetime
from typing import Any, Literal, get_args

from sqlalchemy import (
    CHAR,
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

# Longest custom alias plus headroom; generated codes are 7 characters.
SHORT_CODE_MAX_LENGTH = 64
MAX_DEFAULT_EXPIRY_DAYS = 3650
MIN_CONTACT_MESSAGE_LENGTH = 10
MAX_CONTACT_MESSAGE_LENGTH = 5000

# Click columns (Phase 5). Parsed values longer than these are cut before saving.
MAX_REFERRER_HOST_LENGTH = 255
MAX_CITY_LENGTH = 120
MAX_LANGUAGE_LENGTH = 35
MAX_FAMILY_LENGTH = 60

# Branded domains (Phase 7): the longest DNS name, and the stored check message.
MAX_HOSTNAME_LENGTH = 253
MAX_DOMAIN_CHECK_ERROR_LENGTH = 255

# Account roles (ADR-014). Subscription plans, when they exist, are separate from roles.
Role = Literal["user", "admin", "super_admin"]
ROLES: tuple[str, ...] = get_args(Role)
ADMIN_ROLES = frozenset({"admin", "super_admin"})
# `admin_role` of activity entries written by the owner's server command (`app.cli`).
CLI_ACTOR_ROLE = "cli"


class User(Base):
    """Registered user account stored in PostgreSQL."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    # Days until new links expire; NULL means new links never expire.
    default_expiry_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Only the owner's CLI grants super_admin; only super admins grant admin (ADR-014).
    role: Mapped[str] = mapped_column(
        String(16), server_default=text("'user'"), default="user", nullable=False
    )
    # Blocked accounts can't sign in and their links stop redirecting until unblocked.
    blocked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Soft delete: the row stays so links, messages and audit history keep their owner.
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Set for admin accounts created with a temporary password.
    must_change_password: Mapped[bool] = mapped_column(
        Boolean, server_default=text("false"), default=False, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    __table_args__ = (
        CheckConstraint(
            f"default_expiry_days BETWEEN 1 AND {MAX_DEFAULT_EXPIRY_DAYS}",
            name="default_expiry_days_range",
        ),
        CheckConstraint(
            "role IN (" + ", ".join(f"'{role}'" for role in ROLES) + ")",
            name="role_allowed",
        ),
    )

    @property
    def is_admin(self) -> bool:
        return self.role in ADMIN_ROLES


class Domain(Base):
    """A branded domain a user connects for their short links (Phase 7, ADR-018).

    It serves the user's links once the TXT record holding `verification_token` is found.
    Removing it is a soft delete: its links are deleted with it, and adding the hostname again
    creates a new row with a new token, so the old links never come back.
    """

    __tablename__ = "domains"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    # Lowercase ASCII (international names in their xn-- form), no trailing dot.
    hostname: Mapped[str] = mapped_column(String(MAX_HOSTNAME_LENGTH), nullable=False)
    verification_token: Mapped[str] = mapped_column(String(64), nullable=False)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_check_error: Mapped[str | None] = mapped_column(
        String(MAX_DOMAIN_CHECK_ERROR_LENGTH), nullable=True
    )
    # Owner-chosen redirects (checked like link destinations), used only once verified:
    # where `https://<hostname>/` goes, and where codes that don't exist on the domain go.
    # NULL keeps the default answer, 404.
    root_redirect_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    not_found_redirect_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        Index("ix_domains_user_id", "user_id"),
        # One live owner per hostname, but only once verified: an unverified claim never
        # blocks the real owner. Also the lookup index for redirects and certificate checks.
        Index(
            "uq_domains_hostname_verified",
            "hostname",
            unique=True,
            postgresql_where=text("verified_at IS NOT NULL AND deleted_at IS NULL"),
        ),
        Index(
            "uq_domains_user_id_hostname",
            "user_id",
            "hostname",
            unique=True,
            postgresql_where=text("deleted_at IS NULL"),
        ),
        CheckConstraint("hostname = lower(hostname)", name="hostname_lowercase"),
    )


# API keys (Phase 9, ADR-020).
MAX_API_KEY_NAME_LENGTH = 60
# Characters of the key kept in clear for the list ("shrto9_" and 5 more).
API_KEY_PREFIX_LENGTH = 12
ApiKeyAccess = Literal["read", "full"]
API_KEY_ACCESS_LEVELS: tuple[str, ...] = get_args(ApiKeyAccess)


class ApiKey(Base):
    """A key that lets a program use the API as its owner (Phase 9, ADR-020).

    Only a SHA-256 digest of the key is stored; the key itself is shown once, when created.
    Revoking sets `revoked_at`, which every request checks, so a revoked key fails at once.
    `read` keys can only read; `full` keys can also create, change and delete links.
    """

    __tablename__ = "api_keys"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(MAX_API_KEY_NAME_LENGTH), nullable=False)
    prefix: Mapped[str] = mapped_column(String(API_KEY_PREFIX_LENGTH), nullable=False)
    key_hash: Mapped[str] = mapped_column(CHAR(64), nullable=False)
    access: Mapped[str] = mapped_column(String(8), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    # Written at most once a minute per key, so API calls don't each cause a write.
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        Index("ix_api_keys_user_id", "user_id"),
        Index("uq_api_keys_key_hash", "key_hash", unique=True),
        CheckConstraint(
            "access IN (" + ", ".join(f"'{level}'" for level in API_KEY_ACCESS_LEVELS) + ")",
            name="access_allowed",
        ),
    )


class Link(Base):
    """Shortened URL record stored in PostgreSQL."""

    __tablename__ = "links"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    # Unique per domain (`uq_links_short_code_domain_id`), not across domains.
    short_code: Mapped[str] = mapped_column(String(SHORT_CODE_MAX_LENGTH), nullable=False)
    original_url: Mapped[str] = mapped_column(Text, nullable=False)
    user_id: Mapped[int | None] = mapped_column(
        BigInteger,
        ForeignKey("users.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    tags: Mapped[list[str]] = mapped_column(
        ARRAY(String(32)),
        server_default=text("'{}'"),
        default=list,
        nullable=False,
    )
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Soft delete: the row (and its short code) is kept so the code can never be reused.
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Moderation: set by an admin; the owner can't edit or re-enable a disabled link.
    disabled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Branded domain (Phase 7, ADR-018); NULL means the default short domain.
    domain_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("domains.id", ondelete="CASCADE"), nullable=True
    )
    # Loaded with every link (one extra query only when a page has branded links), because
    # the short URL is built from it.
    domain: Mapped[Domain | None] = relationship(lazy="selectin")

    __table_args__ = (
        Index("ix_links_tags", "tags", postgresql_using="gin"),
        Index("ix_links_domain_id", "domain_id"),
        # NULLS NOT DISTINCT (PostgreSQL 15+): default-domain codes stay unique among
        # themselves, and each branded domain has its own set of codes.
        UniqueConstraint(
            "short_code",
            "domain_id",
            name="uq_links_short_code_domain_id",
            postgresql_nulls_not_distinct=True,
        ),
    )


class Click(Base):
    """One visit to a short link (Phase 5, ADR-016).

    Anonymous by design: no IP address, full referrer URL, full user agent or visitor id is
    stored, so the analytics never identify an individual visitor.
    """

    __tablename__ = "clicks"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    link_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("links.id", ondelete="CASCADE"), nullable=False
    )
    # UTC; Phase 6 derives popular days and hours from it in the viewer's time zone.
    clicked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    referrer_host: Mapped[str | None] = mapped_column(String(MAX_REFERRER_HOST_LENGTH))
    country_code: Mapped[str | None] = mapped_column(CHAR(2))
    city: Mapped[str | None] = mapped_column(String(MAX_CITY_LENGTH))
    language: Mapped[str | None] = mapped_column(String(MAX_LANGUAGE_LENGTH))
    device_type: Mapped[str] = mapped_column(String(10), nullable=False)
    os: Mapped[str | None] = mapped_column(String(MAX_FAMILY_LENGTH))
    browser: Mapped[str | None] = mapped_column(String(MAX_FAMILY_LENGTH))

    __table_args__ = (
        CheckConstraint(
            "device_type IN ('mobile', 'tablet', 'desktop', 'other')", name="device_type"
        ),
        # Counts per link now; date ranges per link in Phase 6.
        Index("ix_clicks_link_id_clicked_at", "link_id", "clicked_at"),
        # The retention purge deletes by age alone (app/tracking/retention.py).
        Index("ix_clicks_clicked_at", "clicked_at"),
    )


class ContactMessage(Base):
    """Message sent from the public Contact page, kept until the team replies by email."""

    __tablename__ = "contact_messages"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    topic: Mapped[str] = mapped_column(String(40), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    handled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    handled_by: Mapped[int | None] = mapped_column(
        BigInteger,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    __table_args__ = (
        CheckConstraint(
            f"char_length(message) BETWEEN {MIN_CONTACT_MESSAGE_LENGTH} "
            f"AND {MAX_CONTACT_MESSAGE_LENGTH}",
            name="message_length",
        ),
    )


class AdminActivityLog(Base):
    """One administrative action. Append-only: a database trigger rejects UPDATE and DELETE.

    The admin's email and role, and a label for the target, are copied at the time of the action
    so the entry still reads correctly after later changes. The admin foreign key is RESTRICT,
    not SET NULL, because SET NULL would update log rows (users are soft-deleted anyway).
    Entries written by the owner's server command (`python -m app.cli`) have no admin account:
    `admin_id` is NULL and `admin_role` is "cli", and only those may have a NULL `admin_id`.
    TRUNCATE is rejected too (migration 0006).
    """

    __tablename__ = "admin_activity_logs"
    __table_args__ = (
        CheckConstraint(
            f"admin_id IS NOT NULL OR admin_role = '{CLI_ACTOR_ROLE}'",
            name="actor_present",
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    admin_id: Mapped[int | None] = mapped_column(
        BigInteger,
        ForeignKey("users.id", ondelete="RESTRICT"),
        index=True,
        nullable=True,
    )
    admin_email: Mapped[str] = mapped_column(String(255), nullable=False)
    admin_role: Mapped[str] = mapped_column(String(16), nullable=False)
    action: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    target_type: Mapped[str] = mapped_column(String(20), nullable=False)
    target_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    target_label: Mapped[str] = mapped_column(String(255), nullable=False)
    # Non-sensitive context such as {"from": "user", "to": "admin"}. Never passwords or tokens.
    details: Mapped[dict[str, Any]] = mapped_column(
        JSONB, server_default=text("'{}'::jsonb"), default=dict, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        index=True,
        nullable=False,
    )
