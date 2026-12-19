"""Blocked destination domains, managed by admins (Phase 10, ADR-023).

A blocked domain, and every subdomain of it, is refused as the destination of new links and of
destination changes (`app/abuse.py`). Existing links to it keep working: admins disable those
one by one. Admins and super admins may add and remove blocks; each change writes one entry to
the activity log in the same transaction.
"""

from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app.admin import queries
from app.admin.audit import record_action
from app.admin.schemas import (
    BlockedBy,
    BlockedDomainItem,
    BlockedDomainListResponse,
    BlockedDomainRequest,
)
from app.authorization import AdminUser, AdminWriter
from app.models import BlockedDomain, User
from app.routes import DbSession, database_unavailable

router = APIRouter(prefix="/api/v1/admin/blocked-domains", tags=["admin"])

ALREADY_BLOCKED = "That domain is already blocked."
NOT_FOUND = "Blocked domain not found."


def _to_item(blocked: BlockedDomain, admin: User | None) -> BlockedDomainItem:
    return BlockedDomainItem(
        id=blocked.id,
        hostname=blocked.hostname,
        reason=blocked.reason,
        created_at=blocked.created_at,
        created_by=None if admin is None else BlockedBy(id=admin.id, name=admin.name),
    )


@router.get("", response_model=BlockedDomainListResponse)
async def list_blocked_domains(
    _: AdminUser,
    db: DbSession,
    q: Annotated[str | None, Query(max_length=200)] = None,
    page: Annotated[int, Query(ge=1, le=10_000)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> BlockedDomainListResponse:
    """Blocked domains, newest first; `q` searches the domain and the reason."""
    conditions = queries.blocked_domain_filters(search=q)
    try:
        total = await db.scalar(select(func.count()).select_from(BlockedDomain).where(*conditions))
        rows = (
            await db.execute(
                select(BlockedDomain, User)
                .outerjoin(User, User.id == BlockedDomain.created_by)
                .where(*conditions)
                .order_by(BlockedDomain.created_at.desc(), BlockedDomain.id.desc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            )
        ).all()
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "listing blocked domains", "Unable to load blocked domains."
        ) from exc
    return BlockedDomainListResponse(
        items=[_to_item(blocked, admin) for blocked, admin in rows],
        total=total or 0,
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=BlockedDomainItem, status_code=status.HTTP_201_CREATED)
async def block_domain(
    payload: BlockedDomainRequest, admin: AdminWriter, db: DbSession
) -> BlockedDomainItem:
    """Block a domain for new links. 409 when it is already blocked."""
    blocked = BlockedDomain(hostname=payload.hostname, reason=payload.reason, created_by=admin.id)
    db.add(blocked)
    try:
        await db.flush()
        record_action(
            db,
            admin,
            "blocked_domain.add",
            target_type="blocked_domain",
            target_id=blocked.id,
            target_label=blocked.hostname,
            details={"reason": blocked.reason},
        )
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=ALREADY_BLOCKED) from exc
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        raise database_unavailable(
            exc, "blocking domain", "Unable to block the domain right now."
        ) from exc
    await db.refresh(blocked)
    return _to_item(blocked, admin)


@router.delete("/{blocked_id}", status_code=status.HTTP_204_NO_CONTENT)
async def unblock_domain(blocked_id: int, admin: AdminWriter, db: DbSession) -> Response:
    """Remove a block: new links to the domain are allowed again."""
    try:
        blocked = await db.get(BlockedDomain, blocked_id, with_for_update=True)
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "unblocking domain", "Unable to unblock the domain right now."
        ) from exc
    if blocked is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=NOT_FOUND)
    record_action(
        db,
        admin,
        "blocked_domain.remove",
        target_type="blocked_domain",
        target_id=blocked.id,
        target_label=blocked.hostname,
        details={"reason": blocked.reason},
    )
    await db.delete(blocked)
    try:
        await db.commit()
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        raise database_unavailable(
            exc, "unblocking domain", "Unable to unblock the domain right now."
        ) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
