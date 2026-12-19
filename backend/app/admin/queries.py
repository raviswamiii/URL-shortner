"""SQL building blocks for the administration API: filters, ordering and counts.

Link queries outer-join the owner (`User`), because whether a link redirects also depends on its
owner's account (see `effective_link_status`). The conditions here mirror that function.
"""

from datetime import datetime

from sqlalchemy import ColumnElement, Select, and_, func, or_, select

from app.admin.schemas import (
    AdminLinkSort,
    AdminLinkStatusFilter,
    MessageStateFilter,
    UserSort,
    UserStateFilter,
)
from app.link_queries import LIKE_ESCAPE, escape_like
from app.models import (
    ADMIN_ROLES,
    ROLES,
    AdminActivityLog,
    BlockedDomain,
    ContactMessage,
    Link,
    User,
)


def _contains(text: str | None) -> str | None:
    """ILIKE pattern for a free-text search, or None when the search is empty."""
    cleaned = (text or "").strip()
    return f"%{escape_like(cleaned)}%" if cleaned else None


# Users -------------------------------------------------------------------------------------------


def user_filters(
    *, search: str | None, role: str | None, state: UserStateFilter
) -> list[ColumnElement[bool]]:
    conditions: list[ColumnElement[bool]] = []
    pattern = _contains(search)
    if pattern:
        conditions.append(
            or_(
                User.name.ilike(pattern, escape=LIKE_ESCAPE),
                User.email.ilike(pattern, escape=LIKE_ESCAPE),
            )
        )
    if role in ROLES:
        conditions.append(User.role == role)
    if state == "active":
        conditions += [User.deleted_at.is_(None), User.blocked_at.is_(None)]
    elif state == "blocked":
        conditions += [User.deleted_at.is_(None), User.blocked_at.is_not(None)]
    elif state == "deleted":
        conditions.append(User.deleted_at.is_not(None))
    return conditions


def user_order(sort: UserSort) -> list[ColumnElement]:
    if sort == "oldest":
        return [User.created_at.asc(), User.id.asc()]
    if sort == "name":
        return [func.lower(User.name).asc(), User.id.asc()]
    if sort == "email":
        return [User.email.asc(), User.id.asc()]
    return [User.created_at.desc(), User.id.desc()]


def link_counts_by_user():
    """Subquery: number of non-deleted links per owner."""
    return (
        select(Link.user_id.label("user_id"), func.count().label("link_count"))
        .where(Link.user_id.is_not(None), Link.deleted_at.is_(None))
        .group_by(Link.user_id)
        .subquery()
    )


def user_stats_query() -> Select:
    """Total, active, blocked, deleted and admin account counts in one pass."""
    not_deleted = User.deleted_at.is_(None)
    return select(
        func.count(),
        func.count().filter(not_deleted, User.blocked_at.is_(None)),
        func.count().filter(not_deleted, User.blocked_at.is_not(None)),
        func.count().filter(User.deleted_at.is_not(None)),
        func.count().filter(not_deleted, User.role.in_(ADMIN_ROLES)),
    ).select_from(User)


def user_link_counts_query(user_id: int, now: datetime) -> Select:
    """One user's links by their own status: total, active, expired, disabled, deleted."""
    live = and_(Link.deleted_at.is_(None), Link.disabled_at.is_(None))
    return (
        select(
            func.count(),
            func.count().filter(live, or_(Link.expires_at.is_(None), Link.expires_at > now)),
            func.count().filter(live, Link.expires_at <= now),
            func.count().filter(Link.deleted_at.is_(None), Link.disabled_at.is_not(None)),
            func.count().filter(Link.deleted_at.is_not(None)),
        )
        .select_from(Link)
        .where(Link.user_id == user_id)
    )


# Links -------------------------------------------------------------------------------------------


def owner_unavailable() -> ColumnElement[bool]:
    """The joined owner exists and is blocked or deleted. Anonymous links never match."""
    return and_(
        User.id.is_not(None),
        or_(User.blocked_at.is_not(None), User.deleted_at.is_not(None)),
    )


def _not_expired(now: datetime) -> ColumnElement[bool]:
    return or_(Link.expires_at.is_(None), Link.expires_at > now)


def link_status_condition(
    status: AdminLinkStatusFilter, now: datetime
) -> ColumnElement[bool] | None:
    """Rows whose status matches the filter, in the precedence order of effective_link_status.

    `active` means "redirects right now"; `expired` is the link's own state (a link that is both
    expired and owned by a blocked account appears under `expired` and `owner_unavailable`).
    """
    live = and_(Link.deleted_at.is_(None), Link.disabled_at.is_(None))
    if status == "active":
        return and_(live, ~owner_unavailable(), _not_expired(now))
    if status == "expired":
        return and_(live, Link.expires_at <= now)
    if status == "disabled":
        return and_(Link.deleted_at.is_(None), Link.disabled_at.is_not(None))
    if status == "deleted":
        return Link.deleted_at.is_not(None)
    if status == "owner_unavailable":
        return and_(live, owner_unavailable())
    return None


def link_filters(
    now: datetime,
    *,
    search: str | None,
    status: AdminLinkStatusFilter,
    owner_id: int | None,
) -> list[ColumnElement[bool]]:
    conditions: list[ColumnElement[bool]] = []
    pattern = _contains(search)
    if pattern:
        conditions.append(
            or_(
                Link.short_code.ilike(pattern, escape=LIKE_ESCAPE),
                Link.original_url.ilike(pattern, escape=LIKE_ESCAPE),
            )
        )
    if owner_id is not None:
        conditions.append(Link.user_id == owner_id)
    status_condition = link_status_condition(status, now)
    if status_condition is not None:
        conditions.append(status_condition)
    return conditions


def link_order(sort: AdminLinkSort) -> list[ColumnElement]:
    if sort == "oldest":
        return [Link.created_at.asc(), Link.id.asc()]
    if sort == "alias":
        return [Link.short_code.asc(), Link.id.asc()]
    return [Link.created_at.desc(), Link.id.desc()]


def links_with_owner() -> Select:
    return select(Link, User).outerjoin(User, User.id == Link.user_id)


def link_count_with_owner() -> Select:
    return select(func.count()).select_from(Link).outerjoin(User, User.id == Link.user_id)


def link_stats_query(now: datetime) -> Select:
    """Total, active, expired, disabled, deleted and owner-unavailable link counts."""
    statuses: list[AdminLinkStatusFilter] = [
        "active",
        "expired",
        "disabled",
        "deleted",
        "owner_unavailable",
    ]
    counts = []
    for status in statuses:
        condition = link_status_condition(status, now)
        assert condition is not None  # only "all" has no condition
        counts.append(func.count().filter(condition))
    return link_count_with_owner().with_only_columns(
        func.count(), *counts, maintain_column_froms=True
    )


# Contact messages --------------------------------------------------------------------------------


def message_filters(*, state: MessageStateFilter, search: str | None) -> list[ColumnElement[bool]]:
    conditions: list[ColumnElement[bool]] = []
    if state == "open":
        conditions.append(ContactMessage.handled_at.is_(None))
    elif state == "handled":
        conditions.append(ContactMessage.handled_at.is_not(None))
    pattern = _contains(search)
    if pattern:
        conditions.append(
            or_(
                ContactMessage.name.ilike(pattern, escape=LIKE_ESCAPE),
                ContactMessage.email.ilike(pattern, escape=LIKE_ESCAPE),
            )
        )
    return conditions


def message_stats_query() -> Select:
    return select(
        func.count(),
        func.count().filter(ContactMessage.handled_at.is_(None)),
    ).select_from(ContactMessage)


# Activity log ------------------------------------------------------------------------------------


def activity_filters(*, search: str | None, action: str | None) -> list[ColumnElement[bool]]:
    """`search` matches the admin's email or the target label; `action` is an exact action."""
    conditions: list[ColumnElement[bool]] = []
    pattern = _contains(search)
    if pattern:
        conditions.append(
            or_(
                AdminActivityLog.admin_email.ilike(pattern, escape=LIKE_ESCAPE),
                AdminActivityLog.target_label.ilike(pattern, escape=LIKE_ESCAPE),
            )
        )
    if action:
        conditions.append(AdminActivityLog.action == action)
    return conditions


# Blocked domains ---------------------------------------------------------------------------------


def blocked_domain_filters(*, search: str | None) -> list[ColumnElement[bool]]:
    """`search` matches the domain or the reason."""
    pattern = _contains(search)
    if not pattern:
        return []
    return [
        or_(
            BlockedDomain.hostname.ilike(pattern, escape=LIKE_ESCAPE),
            BlockedDomain.reason.ilike(pattern, escape=LIKE_ESCAPE),
        )
    ]
