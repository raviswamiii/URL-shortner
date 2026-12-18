"""Branded domain lookups shared by the link routes and the domain routes (ADR-018).

Every check reads the database: a domain serves links, gets a certificate or takes new links
only while it is verified and not removed.
"""

from typing import NamedTuple

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Domain

LIVE_VERIFIED = (Domain.verified_at.is_not(None), Domain.deleted_at.is_(None))


class UnusableDomainError(ValueError):
    """The domain isn't one of the user's verified domains; the message is shown to the user."""


class DomainRouting(NamedTuple):
    """What a visit to a branded host needs: the domain and its owner-chosen redirects."""

    id: int
    root_redirect_url: str | None
    not_found_redirect_url: str | None


async def verified_domain_id(db: AsyncSession, hostname: str) -> int | None:
    """The id of the verified, not removed domain with this hostname (any owner), if any."""
    return await db.scalar(select(Domain.id).where(Domain.hostname == hostname, *LIVE_VERIFIED))


async def routing_for_host(db: AsyncSession, hostname: str) -> DomainRouting | None:
    """The verified, not removed domain with this hostname and its redirects, if any."""
    row = (
        await db.execute(
            select(Domain.id, Domain.root_redirect_url, Domain.not_found_redirect_url).where(
                Domain.hostname == hostname, *LIVE_VERIFIED
            )
        )
    ).one_or_none()
    return DomainRouting(*row) if row is not None else None


async def usable_domain_id(
    db: AsyncSession, domain_id: int, user_id: int, *, lock: bool = False
) -> int:
    """`domain_id` if the user may put links on it, else UnusableDomainError.

    `lock=True` share-locks the domain row until commit, so removing it waits for the new link.
    """
    query = select(Domain.id).where(
        Domain.id == domain_id, Domain.user_id == user_id, *LIVE_VERIFIED
    )
    if lock:
        query = query.with_for_update(read=True)
    found = await db.scalar(query)
    if found is None:
        raise UnusableDomainError("Choose one of your verified domains.")
    return found
