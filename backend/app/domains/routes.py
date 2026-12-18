"""Branded domain API (Phase 7, ADR-018): list, add, verify and remove, and the certificate check.

Hosting-agnostic: ownership is proven with a TXT record, links are routed by the `Host` header,
and the certificate check only answers whether a hostname is a verified domain, in the shape any
TLS server's on-demand check can call. No hosting provider's API is used.
"""

import secrets
from datetime import UTC, datetime
from typing import Annotated
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import and_, func, select, update
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api_keys.auth import ApiReader
from app.config import settings
from app.domains.dns_check import (
    DnsLookupError,
    TxtLookup,
    get_txt_lookup,
    txt_record_found,
    verification_name,
    verification_value,
)
from app.domains.hostnames import host_from_header
from app.domains.queries import verified_domain_id
from app.domains.schemas import (
    DnsRecord,
    DomainCreateRequest,
    DomainListResponse,
    DomainRedirectsRequest,
    DomainResponse,
)
from app.models import MAX_DOMAIN_CHECK_ERROR_LENGTH, Domain, Link, User
from app.rate_limit import SlidingWindowRateLimiter, get_client_ip
from app.routes import DbSession, WriteUser, database_unavailable

# Same for every account until subscription plans exist (pending domains included).
MAX_DOMAINS_PER_ACCOUNT = 5
DOMAIN_NOT_FOUND = "Domain not found."
ALREADY_YOURS = "This domain is already in your account."
TAKEN_ELSEWHERE = "This domain is already connected to another account."
RECORD_NOT_FOUND = (
    "We couldn't find the TXT record yet. Check its name and value; new DNS records can take "
    "up to 48 hours to appear."
)
REDIRECT_LOOP = "Choose an address outside {hostname}, or visitors would be sent round in a loop."

# Per account: each check asks DNS servers, so it can't be used to flood anyone's DNS.
domain_verify_rate_limiter = SlidingWindowRateLimiter(
    max_requests=settings.domain_verify_rate_limit_per_minute, window_seconds=60
)
# Per IP: the certificate check is public, so it is cheap and limited.
domain_check_rate_limiter = SlidingWindowRateLimiter(
    max_requests=settings.domain_check_rate_limit_per_minute, window_seconds=60
)

router = APIRouter(tags=["domains"])


def _enforce(limiter: SlidingWindowRateLimiter, key: str, message: str) -> None:
    retry_after = limiter.check(key)
    if retry_after is not None:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=message.format(retry_after=retry_after),
            headers={"Retry-After": str(retry_after)},
        )


def _to_response(domain: Domain, link_count: int = 0) -> DomainResponse:
    return DomainResponse(
        id=domain.id,
        hostname=domain.hostname,
        status="verified" if domain.verified_at is not None else "pending",
        verified_at=domain.verified_at,
        last_checked_at=domain.last_checked_at,
        last_check_error=domain.last_check_error,
        created_at=domain.created_at,
        link_count=link_count,
        root_redirect_url=domain.root_redirect_url,
        not_found_redirect_url=domain.not_found_redirect_url,
        verification_record=DnsRecord(
            type="TXT",
            name=verification_name(domain.hostname),
            value=verification_value(domain.verification_token),
        ),
        routing_record=DnsRecord(
            type="CNAME", name=domain.hostname, value=settings.normalized_branded_domain_target
        ),
    )


def _points_at(url: str, hostname: str) -> bool:
    """True when the URL's host is this domain (international names compared in xn-- form)."""
    host = (urlsplit(url).hostname or "").removesuffix(".")
    try:
        return host.encode("idna").decode("ascii").lower() == hostname
    except UnicodeError:
        return False


def _conflict(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


async def _get_owned_domain(
    db: AsyncSession, domain_id: int, user: User, *, lock: bool = False
) -> Domain:
    """The user's domain, unless removed; anything else answers 404, revealing nothing."""
    query = select(Domain).where(
        Domain.id == domain_id, Domain.user_id == user.id, Domain.deleted_at.is_(None)
    )
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    try:
        domain = await db.scalar(query)
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "fetching domain", "Unable to load that domain right now."
        ) from exc
    if domain is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=DOMAIN_NOT_FOUND)
    return domain


async def _link_count(db: AsyncSession, domain_id: int) -> int:
    try:
        count = await db.scalar(
            select(func.count())
            .select_from(Link)
            .where(Link.domain_id == domain_id, Link.deleted_at.is_(None))
        )
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "counting domain links", "Unable to load that domain right now."
        ) from exc
    return count or 0


async def _verified_elsewhere(db: AsyncSession, hostname: str) -> bool:
    try:
        return await verified_domain_id(db, hostname) is not None
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "checking domain", "Unable to check that domain right now."
        ) from exc


@router.get("/api/v1/domains", response_model=DomainListResponse)
async def list_domains(current_user: ApiReader, db: DbSession) -> DomainListResponse:
    """The user's domains (removed ones excluded), newest first, with their link counts.

    Also open to API keys (read), so a program can find the `domain_id` for new links.
    """
    link_count = func.count(Link.id)
    try:
        rows = (
            await db.execute(
                select(Domain, link_count)
                .outerjoin(Link, and_(Link.domain_id == Domain.id, Link.deleted_at.is_(None)))
                .where(Domain.user_id == current_user.id, Domain.deleted_at.is_(None))
                .group_by(Domain.id)
                .order_by(Domain.created_at.desc(), Domain.id.desc())
            )
        ).all()
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "listing domains", "Unable to load your domains right now."
        ) from exc
    return DomainListResponse(
        items=[_to_response(domain, count) for domain, count in rows],
        limit=MAX_DOMAINS_PER_ACCOUNT,
    )


@router.post("/api/v1/domains", response_model=DomainResponse, status_code=status.HTTP_201_CREATED)
async def add_domain(
    payload: DomainCreateRequest, current_user: WriteUser, db: DbSession
) -> DomainResponse:
    """Add a domain as pending. It serves nothing until its TXT record is verified.

    Several accounts may have the same domain pending; the first to verify it owns it.
    """
    hostname = payload.hostname
    try:
        # Locks the account row, so two adds at once can't both slip under the limit.
        await db.execute(select(User.id).where(User.id == current_user.id).with_for_update())
        domain_count = await db.scalar(
            select(func.count())
            .select_from(Domain)
            .where(Domain.user_id == current_user.id, Domain.deleted_at.is_(None))
        )
        duplicate = await db.scalar(
            select(Domain.id).where(
                Domain.user_id == current_user.id,
                Domain.hostname == hostname,
                Domain.deleted_at.is_(None),
            )
        )
        taken = await verified_domain_id(db, hostname)
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "checking domain", "Unable to add that domain right now."
        ) from exc

    if duplicate is not None:
        raise _conflict(ALREADY_YOURS)
    if taken is not None:
        raise _conflict(TAKEN_ELSEWHERE)
    if (domain_count or 0) >= MAX_DOMAINS_PER_ACCOUNT:
        raise _conflict(
            f"You can connect up to {MAX_DOMAINS_PER_ACCOUNT} domains. Remove one to add another."
        )

    domain = Domain(
        user_id=current_user.id,
        hostname=hostname,
        verification_token=secrets.token_hex(16),
    )
    db.add(domain)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise _conflict(ALREADY_YOURS) from exc
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        raise database_unavailable(
            exc, "adding domain", "Unable to add that domain right now."
        ) from exc
    await db.refresh(domain)
    return _to_response(domain)


@router.post("/api/v1/domains/{domain_id}/verify", response_model=DomainResponse)
async def verify_domain(
    domain_id: int,
    current_user: WriteUser,
    db: DbSession,
    lookup: Annotated[TxtLookup, Depends(get_txt_lookup)],
) -> DomainResponse:
    """Look for the domain's TXT record and mark it verified when the token matches.

    A failed check keeps the domain pending and stores why, for the dashboard. If another account
    verified the same hostname first, this answers 409 and the domain stays pending.
    """
    _enforce(
        domain_verify_rate_limiter,
        f"user:{current_user.id}",
        "Too many checks. Try again in {retry_after}s.",
    )
    domain = await _get_owned_domain(db, domain_id, current_user)
    if domain.verified_at is not None:
        return _to_response(domain, await _link_count(db, domain.id))
    hostname, token = domain.hostname, domain.verification_token
    if await _verified_elsewhere(db, hostname):
        raise _conflict(TAKEN_ELSEWHERE)

    error: str | None = None
    try:
        found = await txt_record_found(lookup, hostname, token)
    except DnsLookupError as exc:
        found, error = False, str(exc)
    if not found and error is None:
        error = RECORD_NOT_FOUND

    # Read again under a lock: the domain may have been removed while DNS was asked.
    domain = await _get_owned_domain(db, domain_id, current_user, lock=True)
    now = datetime.now(UTC)
    domain.last_checked_at = now
    if found:
        domain.verified_at = domain.verified_at or now
        domain.last_check_error = None
    elif domain.verified_at is None and error is not None:
        domain.last_check_error = error[:MAX_DOMAIN_CHECK_ERROR_LENGTH]
    try:
        await db.commit()
    except IntegrityError as exc:
        # The unique index on verified hostnames: another account verified it a moment ago.
        await db.rollback()
        raise _conflict(TAKEN_ELSEWHERE) from exc
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        raise database_unavailable(
            exc, "verifying domain", "Unable to save the check right now."
        ) from exc
    return _to_response(domain, await _link_count(db, domain.id))


@router.patch("/api/v1/domains/{domain_id}", response_model=DomainResponse)
async def update_domain_redirects(
    domain_id: int, payload: DomainRedirectsRequest, current_user: WriteUser, db: DbSession
) -> DomainResponse:
    """Set or clear the domain's root and not-found redirects (only the fields sent change).

    Allowed on pending domains too; they take effect once the domain is verified. An address on
    the domain itself is refused (422): it would redirect back to the same domain forever.
    """
    changes = payload.model_dump(exclude_unset=True)
    domain = await _get_owned_domain(db, domain_id, current_user, lock=True)
    for field, url in changes.items():
        if url is not None and _points_at(url, domain.hostname):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=REDIRECT_LOOP.format(hostname=domain.hostname),
            )
        setattr(domain, field, url)
    try:
        await db.commit()
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        raise database_unavailable(
            exc, "updating domain redirects", "Unable to save the redirects right now."
        ) from exc
    await db.refresh(domain)
    return _to_response(domain, await _link_count(db, domain.id))


@router.delete("/api/v1/domains/{domain_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_domain(domain_id: int, current_user: WriteUser, db: DbSession) -> Response:
    """Remove a domain and soft-delete its links in one transaction; clicks are kept.

    Its short URLs stop working (its host then answers 404). Adding the hostname again creates a
    new domain, so these links never come back.
    """
    domain = await _get_owned_domain(db, domain_id, current_user, lock=True)
    now = datetime.now(UTC)
    domain.deleted_at = now
    try:
        await db.execute(
            update(Link)
            .where(Link.domain_id == domain.id, Link.deleted_at.is_(None))
            .values(deleted_at=now, updated_at=now)
        )
        await db.commit()
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        raise database_unavailable(
            exc, "removing domain", "Unable to remove that domain right now."
        ) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/internal/domain-check", include_in_schema=False)
async def certificate_check(
    request: Request,
    db: DbSession,
    domain: Annotated[str, Query(max_length=300)] = "",
) -> Response:
    """200 when `domain` is a verified branded domain, so a TLS server may get it a certificate.

    404 for anything else. The answer has no body and says nothing about the owner.
    """
    _enforce(domain_check_rate_limiter, get_client_ip(request), "Too many requests.")
    hostname = host_from_header(domain)
    try:
        found = await verified_domain_id(db, hostname) if hostname else None
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "checking certificate domain", "Unable to check that domain right now."
        ) from exc
    if found is None:
        return Response(status_code=status.HTTP_404_NOT_FOUND)
    return Response(status_code=status.HTTP_200_OK)
