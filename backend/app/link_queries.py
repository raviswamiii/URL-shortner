"""SQL building blocks for listing, searching and filtering a user's links."""

from datetime import datetime
from typing import Literal

from sqlalchemy import ColumnElement, Select, func, or_, select

from app.models import Link

LinkSort = Literal["newest", "oldest", "alias", "expiring"]
LinkStatusFilter = Literal["all", "active", "expired"]

LIKE_ESCAPE = "\\"


def _escape_like(value: str) -> str:
    """Escape LIKE wildcards so a search for "50%" matches the text "50%" literally."""
    return (
        value.replace(LIKE_ESCAPE, LIKE_ESCAPE * 2)
        .replace("%", LIKE_ESCAPE + "%")
        .replace("_", LIKE_ESCAPE + "_")
    )


def link_list_filters(
    user_id: int,
    now: datetime,
    *,
    search: str | None,
    tag: str | None,
    status: LinkStatusFilter,
) -> list[ColumnElement[bool]]:
    """WHERE conditions for one user's non-deleted links, narrowed by search, tag and status."""
    conditions: list[ColumnElement[bool]] = [
        Link.user_id == user_id,
        Link.deleted_at.is_(None),
    ]

    search_text = (search or "").strip()
    if search_text:
        pattern = f"%{_escape_like(search_text)}%"
        conditions.append(
            or_(
                Link.short_code.ilike(pattern, escape=LIKE_ESCAPE),
                Link.original_url.ilike(pattern, escape=LIKE_ESCAPE),
            )
        )

    tag_text = " ".join((tag or "").split()).lower()
    if tag_text:
        # "tags @> ARRAY[tag]" can use the GIN index on links.tags.
        conditions.append(Link.tags.contains([tag_text]))

    if status == "active":
        conditions.append(or_(Link.expires_at.is_(None), Link.expires_at > now))
    elif status == "expired":
        conditions.append(Link.expires_at <= now)

    return conditions


def link_list_order(sort: LinkSort) -> list[ColumnElement]:
    """ORDER BY clauses; the id tiebreaker keeps paging stable."""
    if sort == "oldest":
        return [Link.created_at.asc(), Link.id.asc()]
    if sort == "alias":
        return [Link.short_code.asc(), Link.id.asc()]
    if sort == "expiring":
        return [Link.expires_at.asc().nulls_last(), Link.id.asc()]
    return [Link.created_at.desc(), Link.id.desc()]


def user_tags_query(user_id: int) -> Select[tuple[str]]:
    """Distinct tags across one user's non-deleted links, alphabetically."""
    tag_rows = (
        select(func.unnest(Link.tags).label("tag"))
        .where(Link.user_id == user_id, Link.deleted_at.is_(None))
        .subquery()
    )
    return select(tag_rows.c.tag).distinct().order_by(tag_rows.c.tag)
