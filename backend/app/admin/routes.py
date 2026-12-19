"""Administration API (ADR-014).

`/api/v1/admin/...` is open to admins and super admins; `/api/v1/admin/super/...` to super admins
only. Every route checks the role from the database through `app.authorization`, and every change
writes one entry to the append-only activity log in the same transaction.

Nothing here can assign, remove, block or delete the `super_admin` role: only the owner's CLI
(`python -m app.cli`) can.
"""

import logging
import secrets
from datetime import UTC, datetime
from typing import Annotated, NoReturn, TypeVar, cast

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import CursorResult, and_, func, select, update
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.admin import queries
from app.admin.audit import AuditAction, record_action
from app.admin.schemas import (
    AccountState,
    ActivityItem,
    ActivityListResponse,
    AdminApiKeyListResponse,
    AdminDomainItem,
    AdminDomainListResponse,
    AdminLinkItem,
    AdminLinkListResponse,
    AdminLinkSort,
    AdminLinkStatusFilter,
    AdminMeResponse,
    AdminMessageItem,
    AdminMessageListResponse,
    AdminUserDetail,
    AdminUserItem,
    AdminUserListResponse,
    CreateAdminRequest,
    CreateAdminResponse,
    DeleteUserRequest,
    LinkOwner,
    LinkStats,
    MessageHandler,
    MessageStateFilter,
    MessageStats,
    RoleChangeRequest,
    SetupCodeResponse,
    StatsResponse,
    UserLinkCounts,
    UserSort,
    UserStateFilter,
    UserStats,
)
from app.api_keys.keys import revoke_all_api_keys
from app.api_keys.schemas import ApiKeyResponse
from app.authorization import (
    AdminUser,
    AdminWriter,
    PendingAdmin,
    PendingAdminWriter,
    SuperAdminUser,
    SuperAdminWriter,
    require_two_factor_enabled,
)
from app.config import settings
from app.models import (
    ADMIN_ROLES,
    AdminActivityLog,
    ApiKey,
    ContactMessage,
    Domain,
    Link,
    User,
)
from app.rate_limit import RateLimits
from app.routes import (
    DbSession,
    database_unavailable,
    password_change_rate_limiter,
    single_link_click_count,
)
from app.schemas import PasswordChangeRequest
from app.security import (
    create_access_token,
    hash_password,
    set_access_cookie,
    verify_password,
)
from app.shortener import effective_link_status, link_short_url, link_status
from app.tracking.counts import click_counts
from app.two_factor import issue_setup_code, reset_two_factor, two_factor_state

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])
super_router = APIRouter(prefix="/api/v1/admin/super", tags=["super admin"])

Page = Annotated[int, Query(ge=1, le=10_000)]
PageSize = Annotated[int, Query(ge=1, le=100)]
Search = Annotated[str | None, Query(max_length=200)]

ModelT = TypeVar("ModelT", User, ContactMessage, Domain, ApiKey)

RECENT_ITEMS = 5
# 15 random bytes give a 20-character URL-safe password (120 bits).
TEMPORARY_PASSWORD_BYTES = 15
SUPER_ADMIN_PROTECTED = "Super admin accounts can only be changed with the owner's server command."
ADMIN_TARGET_NEEDS_SUPER = "Only a super admin can manage admin accounts."


# Helpers -----------------------------------------------------------------------------------------


def _conflict(detail: str) -> NoReturn:
    raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


def _forbidden(detail: str) -> NoReturn:
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=detail)


def _account_state(user: User) -> AccountState:
    if user.deleted_at is not None:
        return "deleted"
    if user.blocked_at is not None:
        return "blocked"
    return "active"


def _to_user_item(user: User, link_count: int = 0) -> AdminUserItem:
    return AdminUserItem(
        id=user.id,
        name=user.name,
        email=user.email,
        role=user.role,
        state=_account_state(user),
        blocked_at=user.blocked_at,
        deleted_at=user.deleted_at,
        created_at=user.created_at,
        link_count=link_count,
    )


def _to_link_item(
    link: Link, owner: User | None, now: datetime, click_count: int = 0
) -> AdminLinkItem:
    return AdminLinkItem(
        id=link.id,
        short_code=link.short_code,
        short_url=link_short_url(link),
        url=link.original_url,
        tags=list(link.tags or []),
        expires_at=link.expires_at,
        status=link_status(link, now),
        effective_status=effective_link_status(link, owner, now),
        disabled_at=link.disabled_at,
        deleted_at=link.deleted_at,
        created_at=link.created_at,
        click_count=click_count,
        owner=None
        if owner is None
        else LinkOwner(
            id=owner.id,
            name=owner.name,
            email=owner.email,
            blocked=owner.blocked_at is not None,
            deleted=owner.deleted_at is not None,
        ),
    )


def _to_message_item(message: ContactMessage, handler: User | None) -> AdminMessageItem:
    return AdminMessageItem(
        id=message.id,
        name=message.name,
        email=message.email,
        topic=message.topic,
        message=message.message,
        created_at=message.created_at,
        handled_at=message.handled_at,
        handled_by=None if handler is None else MessageHandler(id=handler.id, name=handler.name),
    )


async def _commit(db: AsyncSession, action: str, detail: str) -> None:
    try:
        await db.commit()
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        raise database_unavailable(exc, action, detail) from exc


async def _get_or_404(
    db: AsyncSession, model: type[ModelT], item_id: int, label: str, *, lock: bool = False
) -> ModelT:
    """Load a row by id or answer 404.

    `lock=True` takes a row lock (SELECT ... FOR UPDATE) held until commit, and re-reads the row,
    so two admins changing the same row at once are applied one after the other, each seeing
    the other's result (no double block, no blocking an account that was just promoted).
    """
    try:
        item = await db.get(
            model,
            item_id,
            with_for_update=True if lock else None,
            populate_existing=lock,
        )
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(exc, f"loading {label}", f"Unable to load the {label}.") from exc
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"{label.capitalize()} not found."
        )
    return item


def _ensure_can_moderate(actor: User, target: User, verb: str) -> None:
    """Who may block, unblock or delete whom.

    Nobody acts on their own account or on a super admin through the API; only super admins act on
    admins; everyone with admin access can act on regular users.
    """
    if target.id == actor.id:
        _forbidden(f"You can't {verb} your own account.")
    if target.role == "super_admin":
        _forbidden(SUPER_ADMIN_PROTECTED)
    if target.role == "admin" and actor.role != "super_admin":
        _forbidden(ADMIN_TARGET_NEEDS_SUPER)


async def _list_links(
    db: AsyncSession,
    *,
    search: str | None,
    status_filter: AdminLinkStatusFilter,
    owner_id: int | None,
    sort: AdminLinkSort,
    page: int,
    page_size: int,
) -> AdminLinkListResponse:
    now = datetime.now(UTC)
    conditions = queries.link_filters(now, search=search, status=status_filter, owner_id=owner_id)
    try:
        total = await db.scalar(queries.link_count_with_owner().where(*conditions))
        rows = (
            await db.execute(
                queries.links_with_owner()
                .where(*conditions)
                .order_by(*queries.link_order(sort))
                .offset((page - 1) * page_size)
                .limit(page_size)
            )
        ).all()
        counts = await click_counts(db, [link.id for link, _ in rows])
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(exc, "listing links", "Unable to load links right now.") from exc
    return AdminLinkListResponse(
        items=[_to_link_item(link, owner, now, counts.get(link.id, 0)) for link, owner in rows],
        total=total or 0,
        page=page,
        page_size=page_size,
    )


async def _link_with_owner(
    db: AsyncSession, link_id: int, *, lock: bool = False
) -> tuple[Link, User | None]:
    query = queries.links_with_owner().where(Link.id == link_id)
    if lock:
        # Lock the link row only (see _get_or_404).
        query = query.with_for_update(of=Link).execution_options(populate_existing=True)
    try:
        row = (await db.execute(query)).one_or_none()
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(exc, "loading link", "Unable to load the link.") from exc
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Link not found.")
    return row[0], row[1]


async def _change_link(
    db: AsyncSession, actor: User, link_id: int, action: AuditAction
) -> AdminLinkItem:
    link, owner = await _link_with_owner(db, link_id, lock=True)
    if link.deleted_at is not None:
        _conflict("This link was already deleted.")
    now = datetime.now(UTC)
    if action == "link.disable":
        if link.disabled_at is not None:
            _conflict("This link is already disabled.")
        link.disabled_at = now
    elif action == "link.enable":
        if link.disabled_at is None:
            _conflict("This link isn't disabled.")
        link.disabled_at = None
    else:
        link.deleted_at = now
    # `updated_at` is left alone: it is the owner's last edit, which the dashboard shows as
    # "Edited". Moderation times live in disabled_at and deleted_at and in the activity log.
    record_action(
        db,
        actor,
        action,
        target_type="link",
        target_id=link.id,
        target_label=link.short_code,
        details={"url": link.original_url[:300], "owner_id": link.user_id},
    )
    await _commit(db, "changing link", "Unable to update the link right now.")
    return _to_link_item(link, owner, now, await single_link_click_count(db, link.id))


async def _set_blocked(db: AsyncSession, actor: User, user_id: int, block: bool) -> AdminUserItem:
    target = await _get_or_404(db, User, user_id, "account", lock=True)
    _ensure_can_moderate(actor, target, "block" if block else "unblock")
    if target.deleted_at is not None:
        _conflict("This account was deleted.")
    if block and target.blocked_at is not None:
        _conflict("This account is already blocked.")
    if not block and target.blocked_at is None:
        _conflict("This account isn't blocked.")
    target.blocked_at = datetime.now(UTC) if block else None
    record_action(
        db,
        actor,
        "user.block" if block else "user.unblock",
        target_type="user",
        target_id=target.id,
        target_label=target.email,
        details={"role": target.role},
    )
    await _commit(db, "blocking account", "Unable to update the account right now.")
    return _to_user_item(target)


# Admin: own account ------------------------------------------------------------------------------


def admin_me_response(admin: User, mfa: str | None) -> AdminMeResponse:
    """The signed-in admin, with the 2FA step of a session carrying the `mfa` stamp."""
    return AdminMeResponse(
        id=admin.id,
        name=admin.name,
        email=admin.email,
        role=admin.role,
        must_change_password=admin.must_change_password,
        two_factor=two_factor_state(admin, mfa),
        two_factor_enabled=settings.admin_two_factor_enabled,
        created_at=admin.created_at,
    )


@router.get("/me", response_model=AdminMeResponse)
async def admin_me(session: PendingAdmin) -> AdminMeResponse:
    """The signed-in admin. Works before a password change or 2FA, so the app can ask for them."""
    return admin_me_response(session.user, session.claims.mfa)


@router.post("/password", response_model=AdminMeResponse)
async def change_own_password(
    payload: PasswordChangeRequest,
    session: PendingAdminWriter,
    db: DbSession,
    limits: RateLimits,
    response: Response,
) -> AdminMeResponse:
    """Replace the admin's password (required after a temporary one). 400 when it doesn't match.

    Every session issued before the change stops working (see `credential_fingerprint`),
    including any opened with a leaked temporary password; this one gets a new session cookie,
    which keeps its 2FA check. `revoke_api_keys` also revokes the account's API keys in the same
    transaction (ADR-020).
    """
    admin = session.user
    # Shares its per-account budget with the site's own password change.
    await password_change_rate_limiter.enforce(
        limits, str(admin.id), message="Too many attempts. Try again in {retry_after}s."
    )
    if not verify_password(payload.current_password, admin.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect."
        )
    if payload.new_password == payload.current_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Choose a new password that differs from the current one.",
        )
    admin.password_hash = hash_password(payload.new_password)
    admin.must_change_password = False
    revoked_keys = 0
    if payload.revoke_api_keys:
        revoked_keys = await revoke_all_api_keys(db, admin.id, datetime.now(UTC))
    record_action(
        db,
        admin,
        "admin.password_change",
        target_type="user",
        target_id=admin.id,
        target_label=admin.email,
        details={"revoked_api_keys": revoked_keys} if revoked_keys else None,
    )
    await _commit(db, "changing password", "Unable to change your password right now.")
    # The new session keeps this one's 2FA claim; it is checked on every request, so a stale one
    # (from before a 2FA reset) still grants nothing.
    mfa = session.claims.mfa
    set_access_cookie(response, create_access_token(admin, mfa=mfa))
    return admin_me_response(admin, mfa)


# Admin: overview ---------------------------------------------------------------------------------


@router.get("/stats", response_model=StatsResponse)
async def platform_stats(_: AdminUser, db: DbSession) -> StatsResponse:
    """Counts of accounts, links and messages, plus the newest accounts and links."""
    now = datetime.now(UTC)
    counts = queries.link_counts_by_user()
    try:
        user_row = (await db.execute(queries.user_stats_query())).one()
        link_row = (await db.execute(queries.link_stats_query(now))).one()
        message_row = (await db.execute(queries.message_stats_query())).one()
        recent_users = (
            await db.execute(
                select(User, func.coalesce(counts.c.link_count, 0))
                .outerjoin(counts, counts.c.user_id == User.id)
                .order_by(*queries.user_order("newest"))
                .limit(RECENT_ITEMS)
            )
        ).all()
        recent_links = (
            await db.execute(
                queries.links_with_owner()
                .order_by(*queries.link_order("newest"))
                .limit(RECENT_ITEMS)
            )
        ).all()
        recent_counts = await click_counts(db, [link.id for link, _ in recent_links])
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(exc, "loading stats", "Unable to load statistics.") from exc

    users_total, users_active, users_blocked, users_deleted, admins = user_row
    links_total, active, expired, disabled, deleted, owner_unavailable = link_row
    messages_total, messages_open = message_row
    return StatsResponse(
        users=UserStats(
            total=users_total,
            active=users_active,
            blocked=users_blocked,
            deleted=users_deleted,
            admins=admins,
        ),
        links=LinkStats(
            total=links_total,
            active=active,
            expired=expired,
            disabled=disabled,
            deleted=deleted,
            owner_unavailable=owner_unavailable,
        ),
        messages=MessageStats(total=messages_total, open=messages_open),
        recent_users=[_to_user_item(user, link_count) for user, link_count in recent_users],
        recent_links=[
            _to_link_item(link, owner, now, recent_counts.get(link.id, 0))
            for link, owner in recent_links
        ],
    )


# Admin: accounts ---------------------------------------------------------------------------------


@router.get("/users", response_model=AdminUserListResponse)
async def list_users(
    _: AdminUser,
    db: DbSession,
    q: Search = None,
    role: Annotated[str | None, Query(max_length=16)] = None,
    state: UserStateFilter = "all",
    sort: UserSort = "newest",
    page: Page = 1,
    page_size: PageSize = 20,
) -> AdminUserListResponse:
    """Accounts, searchable by name or email, filterable by role and state."""
    conditions = queries.user_filters(search=q, role=role, state=state)
    counts = queries.link_counts_by_user()
    try:
        total = await db.scalar(select(func.count()).select_from(User).where(*conditions))
        rows = (
            await db.execute(
                select(User, func.coalesce(counts.c.link_count, 0))
                .outerjoin(counts, counts.c.user_id == User.id)
                .where(*conditions)
                .order_by(*queries.user_order(sort))
                .offset((page - 1) * page_size)
                .limit(page_size)
            )
        ).all()
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(exc, "listing users", "Unable to load accounts.") from exc
    return AdminUserListResponse(
        items=[_to_user_item(user, link_count) for user, link_count in rows],
        total=total or 0,
        page=page,
        page_size=page_size,
    )


@router.get("/users/{user_id}", response_model=AdminUserDetail)
async def get_user(user_id: int, _: AdminUser, db: DbSession) -> AdminUserDetail:
    """One account with its link counts by status."""
    user = await _get_or_404(db, User, user_id, "account")
    try:
        total, active, expired, disabled, deleted = (
            await db.execute(queries.user_link_counts_query(user.id, datetime.now(UTC)))
        ).one()
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(exc, "counting links", "Unable to load the account.") from exc
    return AdminUserDetail(
        **_to_user_item(user, total - deleted).model_dump(),
        must_change_password=user.must_change_password,
        default_expiry_days=user.default_expiry_days,
        links=UserLinkCounts(
            total=total, active=active, expired=expired, disabled=disabled, deleted=deleted
        ),
    )


@router.get("/users/{user_id}/links", response_model=AdminLinkListResponse)
async def list_user_links(
    user_id: int,
    _: AdminUser,
    db: DbSession,
    status_filter: Annotated[AdminLinkStatusFilter, Query(alias="status")] = "all",
    sort: AdminLinkSort = "newest",
    page: Page = 1,
    page_size: PageSize = 20,
) -> AdminLinkListResponse:
    """All of one account's links, including disabled and deleted ones."""
    await _get_or_404(db, User, user_id, "account")
    return await _list_links(
        db,
        search=None,
        status_filter=status_filter,
        owner_id=user_id,
        sort=sort,
        page=page,
        page_size=page_size,
    )


@router.post("/users/{user_id}/block", response_model=AdminUserItem)
async def block_user(user_id: int, admin: AdminWriter, db: DbSession) -> AdminUserItem:
    """Block an account: it can't sign in, its sessions stop working and its links stop."""
    return await _set_blocked(db, admin, user_id, block=True)


@router.post("/users/{user_id}/unblock", response_model=AdminUserItem)
async def unblock_user(user_id: int, admin: AdminWriter, db: DbSession) -> AdminUserItem:
    return await _set_blocked(db, admin, user_id, block=False)


@router.delete("/users/{user_id}", response_model=AdminUserItem)
async def delete_user(
    user_id: int, payload: DeleteUserRequest, admin: AdminWriter, db: DbSession
) -> AdminUserItem:
    """Soft-delete an account after the admin retypes its email.

    The row stays (links, messages and the activity log keep their references); the account can't
    sign in, its sessions stop working and its links stop redirecting.
    """
    target = await _get_or_404(db, User, user_id, "account", lock=True)
    _ensure_can_moderate(admin, target, "delete")
    if target.deleted_at is not None:
        _conflict("This account was already deleted.")
    if payload.confirm_email != target.email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Type the account's email address exactly to confirm.",
        )
    target.deleted_at = datetime.now(UTC)
    # Release the account's branded domains, so their real owners can connect them again.
    await db.execute(
        update(Domain)
        .where(Domain.user_id == target.id, Domain.deleted_at.is_(None))
        .values(deleted_at=target.deleted_at)
    )
    record_action(
        db,
        admin,
        "user.delete",
        target_type="user",
        target_id=target.id,
        target_label=target.email,
        details={"role": target.role},
    )
    await _commit(db, "deleting account", "Unable to delete the account right now.")
    return _to_user_item(target)


# Admin: an account's branded domains and API keys ------------------------------------------------


@router.get("/users/{user_id}/domains", response_model=AdminDomainListResponse)
async def list_user_domains(user_id: int, _: AdminUser, db: DbSession) -> AdminDomainListResponse:
    """One account's branded domains (removed ones excluded), newest first, with link counts."""
    await _get_or_404(db, User, user_id, "account")
    link_count = func.count(Link.id)
    try:
        rows = (
            await db.execute(
                select(Domain, link_count)
                .outerjoin(Link, and_(Link.domain_id == Domain.id, Link.deleted_at.is_(None)))
                .where(Domain.user_id == user_id, Domain.deleted_at.is_(None))
                .group_by(Domain.id)
                .order_by(Domain.created_at.desc(), Domain.id.desc())
            )
        ).all()
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "listing domains", "Unable to load this account's domains."
        ) from exc
    return AdminDomainListResponse(
        items=[
            AdminDomainItem(
                id=domain.id,
                hostname=domain.hostname,
                status="verified" if domain.verified_at is not None else "pending",
                verified_at=domain.verified_at,
                last_checked_at=domain.last_checked_at,
                last_check_error=domain.last_check_error,
                created_at=domain.created_at,
                link_count=count,
                root_redirect_url=domain.root_redirect_url,
                not_found_redirect_url=domain.not_found_redirect_url,
            )
            for domain, count in rows
        ]
    )


@router.delete("/users/{user_id}/domains/{domain_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_user_domain(
    user_id: int, domain_id: int, admin: AdminWriter, db: DbSession
) -> Response:
    """Remove an account's domain and soft-delete its links, as the owner would; clicks are kept.

    Same rules as blocking: not on your own account or a super admin's, and admins' accounts
    only by a super admin. The owner can add the domain again (with a new token).
    """
    owner = await _get_or_404(db, User, user_id, "account")
    _ensure_can_moderate(admin, owner, "moderate")
    domain = await _get_or_404(db, Domain, domain_id, "domain", lock=True)
    if domain.user_id != owner.id or domain.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Domain not found.")
    now = datetime.now(UTC)
    domain.deleted_at = now
    # `updated_at` stays the owner's last edit (see _change_link).
    removed = cast(
        CursorResult,
        await db.execute(
            update(Link)
            .where(Link.domain_id == domain.id, Link.deleted_at.is_(None))
            .values(deleted_at=now)
        ),
    )
    record_action(
        db,
        admin,
        "domain.remove",
        target_type="domain",
        target_id=domain.id,
        target_label=domain.hostname,
        details={
            "owner_id": owner.id,
            "owner_email": owner.email,
            "links_removed": removed.rowcount,
            "verified": domain.verified_at is not None,
        },
    )
    await _commit(db, "removing domain", "Unable to remove the domain right now.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/users/{user_id}/api-keys", response_model=AdminApiKeyListResponse)
async def list_user_api_keys(user_id: int, _: AdminUser, db: DbSession) -> AdminApiKeyListResponse:
    """One account's live API keys: name, first characters and use, never the key itself."""
    await _get_or_404(db, User, user_id, "account")
    try:
        keys = (
            await db.scalars(
                select(ApiKey)
                .where(ApiKey.user_id == user_id, ApiKey.revoked_at.is_(None))
                .order_by(ApiKey.created_at.desc(), ApiKey.id.desc())
            )
        ).all()
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "listing API keys", "Unable to load this account's API keys."
        ) from exc
    return AdminApiKeyListResponse(
        items=[
            ApiKeyResponse(
                id=key.id,
                name=key.name,
                prefix=key.prefix,
                access=key.access,
                created_at=key.created_at,
                last_used_at=key.last_used_at,
            )
            for key in keys
        ]
    )


@router.delete("/users/{user_id}/api-keys/{key_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_user_api_key(
    user_id: int, key_id: int, admin: AdminWriter, db: DbSession
) -> Response:
    """Revoke one of an account's API keys; it stops working on its next request.

    Same rules as blocking (see remove_user_domain).
    """
    owner = await _get_or_404(db, User, user_id, "account")
    _ensure_can_moderate(admin, owner, "moderate")
    api_key = await _get_or_404(db, ApiKey, key_id, "API key", lock=True)
    if api_key.user_id != owner.id or api_key.revoked_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="API key not found.")
    api_key.revoked_at = datetime.now(UTC)
    record_action(
        db,
        admin,
        "api_key.revoke",
        target_type="api_key",
        target_id=api_key.id,
        target_label=f"{api_key.name} ({api_key.prefix}…)",
        details={"owner_id": owner.id, "owner_email": owner.email, "access": api_key.access},
    )
    await _commit(db, "revoking API key", "Unable to revoke the API key right now.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# Admin: links ------------------------------------------------------------------------------------


@router.get("/links", response_model=AdminLinkListResponse)
async def list_links(
    _: AdminUser,
    db: DbSession,
    q: Search = None,
    status_filter: Annotated[AdminLinkStatusFilter, Query(alias="status")] = "all",
    owner_id: Annotated[int | None, Query(ge=1)] = None,
    sort: AdminLinkSort = "newest",
    page: Page = 1,
    page_size: PageSize = 20,
) -> AdminLinkListResponse:
    """Every short link, searchable by short code or destination, with its owner."""
    return await _list_links(
        db,
        search=q,
        status_filter=status_filter,
        owner_id=owner_id,
        sort=sort,
        page=page,
        page_size=page_size,
    )


@router.post("/links/{link_id}/disable", response_model=AdminLinkItem)
async def disable_link(link_id: int, admin: AdminWriter, db: DbSession) -> AdminLinkItem:
    """Stop a link from redirecting. Its owner can see it but can't edit or re-enable it."""
    return await _change_link(db, admin, link_id, "link.disable")


@router.post("/links/{link_id}/enable", response_model=AdminLinkItem)
async def enable_link(link_id: int, admin: AdminWriter, db: DbSession) -> AdminLinkItem:
    return await _change_link(db, admin, link_id, "link.enable")


@router.delete("/links/{link_id}", response_model=AdminLinkItem)
async def delete_link(link_id: int, admin: AdminWriter, db: DbSession) -> AdminLinkItem:
    """Soft-delete a link, as its owner would. The short code is never reused."""
    return await _change_link(db, admin, link_id, "link.delete")


# Admin: contact messages -------------------------------------------------------------------------


@router.get("/messages", response_model=AdminMessageListResponse)
async def list_messages(
    _: AdminUser,
    db: DbSession,
    q: Search = None,
    state: MessageStateFilter = "open",
    page: Page = 1,
    page_size: PageSize = 20,
) -> AdminMessageListResponse:
    """Contact page messages, newest first; open (not yet handled) by default."""
    conditions = queries.message_filters(state=state, search=q)
    try:
        total = await db.scalar(select(func.count()).select_from(ContactMessage).where(*conditions))
        rows = (
            await db.execute(
                select(ContactMessage, User)
                .outerjoin(User, User.id == ContactMessage.handled_by)
                .where(*conditions)
                .order_by(ContactMessage.created_at.desc(), ContactMessage.id.desc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            )
        ).all()
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(exc, "listing messages", "Unable to load messages.") from exc
    return AdminMessageListResponse(
        items=[_to_message_item(message, handler) for message, handler in rows],
        total=total or 0,
        page=page,
        page_size=page_size,
    )


async def _set_handled(
    db: AsyncSession, admin: User, message_id: int, handled: bool
) -> AdminMessageItem:
    message = await _get_or_404(db, ContactMessage, message_id, "message", lock=True)
    if handled and message.handled_at is not None:
        _conflict("This message is already marked as handled.")
    if not handled and message.handled_at is None:
        _conflict("This message is already open.")
    message.handled_at = datetime.now(UTC) if handled else None
    message.handled_by = admin.id if handled else None
    record_action(
        db,
        admin,
        "message.handle" if handled else "message.reopen",
        target_type="message",
        target_id=message.id,
        target_label=message.topic,
    )
    await _commit(db, "updating message", "Unable to update the message right now.")
    return _to_message_item(message, admin if handled else None)


@router.post("/messages/{message_id}/handled", response_model=AdminMessageItem)
async def mark_message_handled(
    message_id: int, admin: AdminWriter, db: DbSession
) -> AdminMessageItem:
    return await _set_handled(db, admin, message_id, handled=True)


@router.post("/messages/{message_id}/reopen", response_model=AdminMessageItem)
async def reopen_message(message_id: int, admin: AdminWriter, db: DbSession) -> AdminMessageItem:
    return await _set_handled(db, admin, message_id, handled=False)


@router.delete("/messages/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_message(message_id: int, admin: AdminWriter, db: DbSession) -> Response:
    """Delete a message permanently. The log keeps its id and topic, not the sender's details."""
    message = await _get_or_404(db, ContactMessage, message_id, "message", lock=True)
    record_action(
        db,
        admin,
        "message.delete",
        target_type="message",
        target_id=message.id,
        target_label=message.topic,
        details={"received_at": message.created_at.isoformat()},
    )
    await db.delete(message)
    await _commit(db, "deleting message", "Unable to delete the message right now.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# Admin: activity log -----------------------------------------------------------------------------


@router.get("/activity", response_model=ActivityListResponse)
async def list_activity(
    _: AdminUser,
    db: DbSession,
    q: Search = None,
    action: Annotated[str | None, Query(max_length=40)] = None,
    page: Page = 1,
    page_size: PageSize = 20,
) -> ActivityListResponse:
    """The administrative activity log, newest first. Read-only: no endpoint changes it."""
    conditions = queries.activity_filters(search=q, action=action)
    try:
        total = await db.scalar(
            select(func.count()).select_from(AdminActivityLog).where(*conditions)
        )
        entries = (
            await db.execute(
                select(AdminActivityLog)
                .where(*conditions)
                .order_by(AdminActivityLog.created_at.desc(), AdminActivityLog.id.desc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            )
        ).scalars()
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "listing activity", "Unable to load the activity log."
        ) from exc
    return ActivityListResponse(
        items=[ActivityItem.model_validate(entry, from_attributes=True) for entry in entries],
        total=total or 0,
        page=page,
        page_size=page_size,
    )


# Super admin -------------------------------------------------------------------------------------


@super_router.get("/admins", response_model=list[AdminUserItem])
async def list_admins(_: SuperAdminUser, db: DbSession) -> list[AdminUserItem]:
    """Every admin and super admin account, including blocked and deleted ones."""
    try:
        admins = (
            await db.execute(
                select(User)
                .where(User.role.in_(ADMIN_ROLES))
                .order_by(User.role.desc(), User.created_at.asc(), User.id.asc())
            )
        ).scalars()
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(exc, "listing admins", "Unable to load admins.") from exc
    return [_to_user_item(user) for user in admins]


@super_router.post("/users/{user_id}/role", response_model=AdminUserItem)
async def change_role(
    user_id: int, payload: RoleChangeRequest, super_admin: SuperAdminWriter, db: DbSession
) -> AdminUserItem:
    """Promote a user to admin or demote an admin to user. Takes effect on their next request."""
    target = await _get_or_404(db, User, user_id, "account", lock=True)
    if target.id == super_admin.id:
        _forbidden("You can't change your own role.")
    if target.role == "super_admin":
        _forbidden(SUPER_ADMIN_PROTECTED)
    if target.deleted_at is not None:
        _conflict("This account was deleted.")
    if target.blocked_at is not None:
        _conflict("Unblock this account before changing its role.")
    if target.role == payload.role:
        _conflict(f"This account already has the {payload.role} role.")
    previous = target.role
    target.role = payload.role
    record_action(
        db,
        super_admin,
        "user.role",
        target_type="user",
        target_id=target.id,
        target_label=target.email,
        details={"from": previous, "to": payload.role},
    )
    await _commit(db, "changing role", "Unable to change the role right now.")
    return _to_user_item(target)


@super_router.post(
    "/admins", response_model=CreateAdminResponse, status_code=status.HTTP_201_CREATED
)
async def create_admin(
    payload: CreateAdminRequest, super_admin: SuperAdminWriter, db: DbSession
) -> CreateAdminResponse:
    """Create an admin account with a temporary password and, while 2FA is on, a setup code.

    Both are returned in this response only; only their hashes are stored and neither is logged.
    The admin replaces the password on first sign-in, then sets up 2FA with the setup code
    (ADR-023). With `ADMIN_TWO_FACTOR_ENABLED` off no setup code is issued.
    """
    try:
        existing = await db.scalar(select(User.id).where(User.email == payload.email))
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(exc, "checking email", "Unable to create the admin.") from exc
    if existing is not None:
        _conflict("An account with this email already exists. Promote it instead.")

    temporary_password = secrets.token_urlsafe(TEMPORARY_PASSWORD_BYTES)
    new_admin = User(
        name=payload.name,
        email=payload.email,
        password_hash=hash_password(temporary_password),
        role="admin",
        must_change_password=True,
    )
    two_factor_on = settings.admin_two_factor_enabled
    setup_code = issue_setup_code(new_admin, datetime.now(UTC)) if two_factor_on else None
    actions: tuple[AuditAction, ...] = (
        ("admin.create", "admin.2fa_code_issued") if two_factor_on else ("admin.create",)
    )
    db.add(new_admin)
    try:
        await db.flush()
        for action in actions:
            record_action(
                db,
                super_admin,
                action,
                target_type="user",
                target_id=new_admin.id,
                target_label=new_admin.email,
            )
        await db.commit()
    except IntegrityError as exc:
        # Another request created the same email between the check above and this insert.
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists. Promote it instead.",
        ) from exc
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        raise database_unavailable(exc, "creating admin", "Unable to create the admin.") from exc
    await db.refresh(new_admin)
    return CreateAdminResponse(
        user=_to_user_item(new_admin),
        temporary_password=temporary_password,
        setup_code=setup_code.code if setup_code else None,
        setup_code_expires_at=setup_code.expires_at if setup_code else None,
    )


@super_router.post(
    "/users/{user_id}/two-factor/reset",
    response_model=SetupCodeResponse,
    dependencies=[Depends(require_two_factor_enabled)],
)
async def reset_admin_two_factor(
    user_id: int, super_admin: SuperAdminWriter, db: DbSession
) -> SetupCodeResponse:
    """Turn off an admin's 2FA and issue a new one-time setup code, returned once (ADR-023).

    For an admin who lost their authenticator and recovery codes, or was promoted from a user
    and has no 2FA yet. Their sessions lose admin access at once. Super admins' 2FA is reset
    only with the owner's server command (`python -m app.cli issue-2fa-code`).
    """
    target = await _get_or_404(db, User, user_id, "account", lock=True)
    if target.id == super_admin.id:
        _forbidden("You can't reset your own two-factor authentication.")
    if target.role == "super_admin":
        _forbidden(SUPER_ADMIN_PROTECTED)
    if target.role != "admin":
        _conflict("Only admin accounts use two-factor authentication.")
    if target.deleted_at is not None:
        _conflict("This account was deleted.")
    was_enabled = target.totp_enabled_at is not None
    setup_code = await reset_two_factor(db, target, datetime.now(UTC))
    record_action(
        db,
        super_admin,
        "admin.2fa_reset",
        target_type="user",
        target_id=target.id,
        target_label=target.email,
        details={"was_enabled": was_enabled},
    )
    await _commit(db, "resetting 2FA", "Unable to reset two-factor authentication right now.")
    return SetupCodeResponse(setup_code=setup_code.code, expires_at=setup_code.expires_at)
