from datetime import date, datetime
from typing import Any, Literal, get_args

from sqlalchemy import (
    CHAR,
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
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
# Blocked destination domains (Phase 10): why an admin blocked one.
MAX_BLOCK_REASON_LENGTH = 255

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
    # Admin two-factor authentication (ADR-023, `app/two_factor.py`). The authenticator secret is
    # Fernet-encrypted with TOTP_ENCRYPTION_KEY; until `totp_enabled_at` is set it is only a
    # pending secret from a setup that hasn't been confirmed yet.
    totp_secret: Mapped[str | None] = mapped_column(Text, nullable=True)
    # When 2FA was set up. Sessions raised to 2FA carry this time, so a reset ends them.
    totp_enabled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # The last accepted 30-second step: a code is never accepted twice.
    totp_last_step: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    # SHA-256 of the one-time setup code an admin needs to set 2FA up, and when it expires.
    totp_setup_code_hash: Mapped[str | None] = mapped_column(CHAR(64), nullable=True)
    totp_setup_code_expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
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
        CheckConstraint(
            "(totp_setup_code_hash IS NULL) = (totp_setup_code_expires_at IS NULL)",
            name="totp_setup_code_complete",
        ),
        CheckConstraint(
            "totp_enabled_at IS NULL OR totp_secret IS NOT NULL",
            name="totp_enabled_has_secret",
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
    access: Mapped[ApiKeyAccess] = mapped_column(String(8), nullable=False)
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
        # The link lists' order, newest first (migration 0017): the owner's live links, and all
        # links for the admin lists. A page then reads only its own rows instead of sorting all.
        Index(
            "ix_links_owner_newest",
            "user_id",
            text("created_at DESC"),
            text("id DESC"),
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index("ix_links_newest", text("created_at DESC"), text("id DESC")),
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


# The click columns counted per value in `account_click_values`, one dimension each; a city is
# counted together with its country.
CLICK_VALUE_DIMENSIONS = (
    "referrer_host",
    "country_code",
    "city",
    "language",
    "device_type",
    "os",
    "browser",
)


class AccountClickTime(Base):
    """An account's clicks per quarter of an hour (UTC), for the analytics overview (ADR-023).

    Every time zone's offset is a whole number of quarter hours, so these buckets add up to
    exact local days and hours anywhere. Counts every link the account has, deleted ones
    included; the overview subtracts deleted links' clicks when it reads them.
    Kept up to date by `app/tracking/rollups.py`.
    """

    __tablename__ = "account_click_times"

    user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    bucket_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), primary_key=True)
    clicks: Mapped[int] = mapped_column(Integer, nullable=False)


class AccountClickValue(Base):
    """An account's clicks per UTC day and value (one referrer, country, city with its country,
    language, device type, OS or browser), for the analytics overview (ADR-023).

    Local days don't line up with UTC days, so the overview reads whole UTC days here and the
    partial days at each end of a range from `clicks`. Like `account_click_times`, it counts
    deleted links too. Kept up to date by `app/tracking/rollups.py`.
    """

    __tablename__ = "account_click_values"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    day: Mapped[date] = mapped_column(Date, nullable=False)
    dimension: Mapped[str] = mapped_column(String(20), nullable=False)
    # NULL is a value too ("Direct", "Unknown"), so the key treats NULLs as equal.
    value: Mapped[str | None] = mapped_column(String(MAX_REFERRER_HOST_LENGTH))
    # Only for cities: the same city name in two countries is two places.
    country_code: Mapped[str | None] = mapped_column(CHAR(2))
    clicks: Mapped[int] = mapped_column(Integer, nullable=False)

    __table_args__ = (
        CheckConstraint(
            "dimension IN ({})".format(", ".join(f"'{name}'" for name in CLICK_VALUE_DIMENSIONS)),
            name="dimension",
        ),
        UniqueConstraint(
            "user_id",
            "day",
            "dimension",
            "value",
            "country_code",
            name="uq_account_click_values_key",
            postgresql_nulls_not_distinct=True,
        ),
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


class BlockedDomain(Base):
    """A domain admins refuse as a link destination, with all its subdomains (`app/abuse.py`).

    Only checked when a destination is new: existing links are never re-checked or disabled.
    Removing a row unblocks the domain; both changes are in the activity log.
    """

    __tablename__ = "blocked_domains"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    # Stored form of `normalize_blocked_domain`: lowercase ASCII, no trailing dot.
    hostname: Mapped[str] = mapped_column(String(MAX_HOSTNAME_LENGTH), unique=True, nullable=False)
    reason: Mapped[str] = mapped_column(String(MAX_BLOCK_REASON_LENGTH), nullable=False)
    created_by: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class RateLimitCount(Base):
    """One rate limit's count in one fixed window (`app/rate_limit.py`, ADR-023).

    UNLOGGED: faster to write, and PostgreSQL empties it after a crash, which only resets the
    counts. `bucket` is the limit's name plus keyed hashes of its key (no IPs or emails).
    """

    __tablename__ = "rate_limit_counters"
    __table_args__ = (
        CheckConstraint("count > 0", name="count_positive"),
        {"prefixes": ["UNLOGGED"]},
    )

    bucket: Mapped[str] = mapped_column(String(160), primary_key=True)
    window_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), primary_key=True)
    count: Mapped[int] = mapped_column(Integer, nullable=False)
    # When the window ends; rows past it are deleted during normal requests.
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), index=True, nullable=False
    )


class TotpRecoveryCode(Base):
    """One unused 2FA recovery code of an admin (ADR-023), stored as a SHA-256 hash.

    Each code works once: using it deletes the row. Setting 2FA up again, or asking for new
    codes, replaces all of them; resetting 2FA deletes them.
    """

    __tablename__ = "totp_recovery_codes"
    __table_args__ = (UniqueConstraint("user_id", "code_hash"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    code_hash: Mapped[str] = mapped_column(CHAR(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


# Session token ids (`jti`): 22 URL-safe characters today, with room to change the format.
MAX_SESSION_ID_LENGTH = 64


class RevokedSession(Base):
    """A session token ended at logout (ADR-023), refused until it would have expired anyway.

    Deliberately not UNLOGGED: losing these rows after a crash would bring ended sessions back.
    Rows past `expires_at` are deleted at each logout.
    """

    __tablename__ = "revoked_sessions"

    jti: Mapped[str] = mapped_column(String(MAX_SESSION_ID_LENGTH), primary_key=True)
    # The token's own expiry: after it the token is refused anyway, so the row can go.
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), index=True, nullable=False
    )
