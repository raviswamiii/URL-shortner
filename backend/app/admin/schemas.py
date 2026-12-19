"""Request and response models for the administration API.

Responses never include password hashes, tokens or anything else from the session.
"""

from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import AfterValidator, BaseModel, field_validator

from app.api_keys.schemas import ApiKeyResponse
from app.domains.hostnames import normalize_domain
from app.domains.schemas import DomainStatus
from app.models import MAX_BLOCK_REASON_LENGTH
from app.schemas import MAX_PASSWORD_LENGTH, check_person_name, normalize_email
from app.shortener import EffectiveLinkStatus, LinkStatus
from app.two_factor import TwoFactorState

AccountState = Literal["active", "blocked", "deleted"]
UserStateFilter = Literal["all", "active", "blocked", "deleted"]
UserSort = Literal["newest", "oldest", "name", "email"]
AdminLinkStatusFilter = Literal[
    "all", "active", "expired", "disabled", "deleted", "owner_unavailable"
]
AdminLinkSort = Literal["newest", "oldest", "alias"]
MessageStateFilter = Literal["all", "open", "handled"]
# Roles an API request may assign. super_admin is granted only by the owner's CLI.
AssignableRole = Literal["user", "admin"]


# Longest code accepted in 2FA requests (setup codes are 22 characters, TOTP codes 6).
MAX_TWO_FACTOR_CODE_LENGTH = 64


class AdminMeResponse(BaseModel):
    id: int
    name: str
    email: str
    role: str
    must_change_password: bool
    two_factor: TwoFactorState
    # Whether admin 2FA is switched on (`ADMIN_TWO_FACTOR_ENABLED`); the admin app hides its
    # 2FA pages and buttons while it is off.
    two_factor_enabled: bool
    created_at: datetime


def _check_code(value: str) -> str:
    if not value.strip() or len(value) > MAX_TWO_FACTOR_CODE_LENGTH:
        raise ValueError("Enter the code.")
    return value


def _check_password(value: str) -> str:
    if not value or len(value) > MAX_PASSWORD_LENGTH:
        raise ValueError("Enter your password.")
    return value


TwoFactorCode = Annotated[str, AfterValidator(_check_code)]
AccountPassword = Annotated[str, AfterValidator(_check_password)]


class TwoFactorSetupRequest(BaseModel):
    """Start 2FA setup: the account password and the one-time setup code (ADR-023)."""

    password: AccountPassword
    setup_code: TwoFactorCode


class TwoFactorSetupResponse(BaseModel):
    """The new authenticator key, shown once while setting up: as text and for the QR code."""

    secret: str
    otpauth_uri: str


class TwoFactorConfirmRequest(BaseModel):
    """Finish 2FA setup with the same setup code and a code from the authenticator app."""

    setup_code: TwoFactorCode
    code: TwoFactorCode


class TwoFactorVerifyRequest(BaseModel):
    """A code from the authenticator app, or one of the recovery codes."""

    code: TwoFactorCode


class RecoveryCodesRequest(BaseModel):
    """Replace the recovery codes; the account password is asked again."""

    password: AccountPassword


class RecoveryCodesResponse(BaseModel):
    """Recovery codes, shown once. Only their hashes are stored."""

    recovery_codes: list[str]


class SetupCodeResponse(BaseModel):
    """A one-time 2FA setup code, shown once. Only its hash is stored."""

    setup_code: str
    expires_at: datetime


class AdminUserItem(BaseModel):
    id: int
    name: str
    email: str
    role: str
    state: AccountState
    blocked_at: datetime | None
    deleted_at: datetime | None
    created_at: datetime
    link_count: int = 0


class AdminUserListResponse(BaseModel):
    items: list[AdminUserItem]
    total: int
    page: int
    page_size: int


class UserLinkCounts(BaseModel):
    total: int
    active: int
    expired: int
    disabled: int
    deleted: int


class AdminUserDetail(AdminUserItem):
    must_change_password: bool
    default_expiry_days: int | None
    links: UserLinkCounts


class DeleteUserRequest(BaseModel):
    """The admin retypes the account's email to confirm a deletion."""

    confirm_email: str

    @field_validator("confirm_email")
    @classmethod
    def validate_confirm_email(cls, value: str) -> str:
        return value.strip().lower()


class LinkOwner(BaseModel):
    id: int
    name: str
    email: str
    blocked: bool
    deleted: bool


class AdminLinkItem(BaseModel):
    id: int
    short_code: str
    short_url: str
    url: str
    tags: list[str]
    expires_at: datetime | None
    status: LinkStatus
    """The link's own state."""
    effective_status: EffectiveLinkStatus
    """What visitors get, including links stopped because the owner is blocked or deleted."""
    disabled_at: datetime | None
    deleted_at: datetime | None
    created_at: datetime
    click_count: int = 0
    owner: LinkOwner | None


class AdminLinkListResponse(BaseModel):
    items: list[AdminLinkItem]
    total: int
    page: int
    page_size: int


class MessageHandler(BaseModel):
    id: int
    name: str


class AdminMessageItem(BaseModel):
    id: int
    name: str
    email: str
    topic: str
    message: str
    created_at: datetime
    handled_at: datetime | None
    handled_by: MessageHandler | None


class AdminMessageListResponse(BaseModel):
    items: list[AdminMessageItem]
    total: int
    page: int
    page_size: int


class AdminDomainItem(BaseModel):
    """A branded domain as an admin sees it: no verification token or DNS records."""

    id: int
    hostname: str
    status: DomainStatus
    verified_at: datetime | None
    last_checked_at: datetime | None
    last_check_error: str | None
    created_at: datetime
    # Links on the domain that aren't deleted; removing the domain deletes them.
    link_count: int
    # The owner's redirects for the domain's root and unknown codes (null: 404).
    root_redirect_url: str | None
    not_found_redirect_url: str | None


class AdminDomainListResponse(BaseModel):
    items: list[AdminDomainItem]


class AdminApiKeyListResponse(BaseModel):
    # The same fields the owner sees: never the key itself.
    items: list[ApiKeyResponse]


class ActivityItem(BaseModel):
    id: int
    admin_id: int | None
    admin_email: str
    admin_role: str
    action: str
    target_type: str
    target_id: int
    target_label: str
    details: dict[str, Any]
    created_at: datetime


class ActivityListResponse(BaseModel):
    items: list[ActivityItem]
    total: int
    page: int
    page_size: int


class UserStats(BaseModel):
    total: int
    active: int
    blocked: int
    deleted: int
    admins: int


class LinkStats(BaseModel):
    total: int
    active: int
    """Links that redirect right now."""
    expired: int
    disabled: int
    deleted: int
    owner_unavailable: int


class MessageStats(BaseModel):
    total: int
    open: int


class StatsResponse(BaseModel):
    users: UserStats
    links: LinkStats
    messages: MessageStats
    recent_users: list[AdminUserItem]
    recent_links: list[AdminLinkItem]


class RoleChangeRequest(BaseModel):
    role: AssignableRole


class CreateAdminRequest(BaseModel):
    name: str
    email: str

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return check_person_name(value)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        return normalize_email(value)


class CreateAdminResponse(BaseModel):
    """The temporary password and the 2FA setup code appear here once.

    Neither is stored or logged in plain text; give them to the new admin separately. The setup
    code is null while `ADMIN_TWO_FACTOR_ENABLED` is off.
    """

    user: AdminUserItem
    temporary_password: str
    setup_code: str | None
    setup_code_expires_at: datetime | None


class BlockedDomainRequest(BaseModel):
    """Block a destination domain (and its subdomains) for new links (ADR-023)."""

    hostname: str
    reason: str

    @field_validator("hostname")
    @classmethod
    def validate_hostname(cls, value: str) -> str:
        # The branded-domain rules for what a domain looks like; any domain may be blocked.
        return normalize_domain(value, reserved_hosts=())

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, value: str) -> str:
        reason = " ".join(value.split())
        if not reason:
            raise ValueError("Say why the domain is blocked, for the other admins.")
        if len(reason) > MAX_BLOCK_REASON_LENGTH:
            raise ValueError(f"Keep the reason to {MAX_BLOCK_REASON_LENGTH} characters.")
        return reason


class BlockedBy(BaseModel):
    id: int
    name: str


class BlockedDomainItem(BaseModel):
    id: int
    hostname: str
    reason: str
    created_at: datetime
    # The admin who added it; null once that account is gone.
    created_by: BlockedBy | None


class BlockedDomainListResponse(BaseModel):
    items: list[BlockedDomainItem]
    total: int
    page: int
    page_size: int
