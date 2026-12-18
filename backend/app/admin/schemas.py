"""Request and response models for the administration API.

Responses never include password hashes, tokens or anything else from the session.
"""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, field_validator

from app.api_keys.schemas import ApiKeyResponse
from app.domains.schemas import DomainStatus
from app.schemas import check_person_name, normalize_email
from app.shortener import EffectiveLinkStatus, LinkStatus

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


class AdminMeResponse(BaseModel):
    id: int
    name: str
    email: str
    role: str
    must_change_password: bool
    created_at: datetime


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
    """The temporary password appears here once. It is never stored or logged in plain text."""

    user: AdminUserItem
    temporary_password: str
