import logging
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    Query,
    Request,
    Response,
    status,
)
from fastapi.responses import HTMLResponse, RedirectResponse
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import raiseload

from app.abuse import check_destination
from app.api_keys.auth import ApiReader, ApiWriter, OptionalLinkCreator
from app.api_keys.keys import revoke_all_api_keys
from app.authorization import check_admin_two_factor
from app.client_ip import get_rate_limit_ip
from app.config import settings
from app.database import get_db
from app.domains.hostnames import host_from_header
from app.domains.queries import (
    DomainRouting,
    UnusableDomainError,
    routing_for_host,
    usable_domain_id,
)
from app.link_queries import (
    LinkSort,
    LinkStatusFilter,
    link_list_filters,
    link_list_order,
    link_summary_query,
    user_tags_query,
)
from app.models import ContactMessage, Link, User
from app.pages import short_link_status_page
from app.rate_limit import RateLimit, RateLimits, too_many_requests
from app.schemas import (
    AliasAvailabilityResponse,
    AuthSessionResponse,
    ContactMessageRequest,
    ContactMessageResponse,
    HealthResponse,
    LinkCreateRequest,
    LinkListResponse,
    LinkResponse,
    LinkSummaryResponse,
    LinkUpdateRequest,
    LoginRequest,
    PasswordChangeRequest,
    PasswordChangeResponse,
    PreferencesUpdateRequest,
    RegisterRequest,
    UserResponse,
)
from app.security import (
    ACCOUNT_BLOCKED_MESSAGE,
    CSRF_COOKIE_NAME,
    DUMMY_PASSWORD_HASH,
    CurrentSession,
    clear_auth_cookies,
    create_access_token,
    end_session,
    generate_csrf_token,
    get_current_session_for_write,
    get_current_user,
    get_current_user_for_write,
    hash_password,
    is_known_device,
    set_access_cookie,
    set_auth_cookies,
    set_device_cookie,
    verify_csrf,
    verify_password,
)
from app.shortener import (
    AliasTakenError,
    ShortCodeGenerationError,
    create_short_link,
    effective_link_status,
    link_short_url,
    link_status,
    validate_alias,
)
from app.tracking.counts import click_counts
from app.tracking.recorder import ClickRecorder, build_click, get_click_recorder

logger = logging.getLogger(__name__)
DbSession = Annotated[AsyncSession, Depends(get_db)]
# Redirects close their session when the handler returns (scope="function"). With the default
# scope FastAPI closes it only after the background tasks, so the click insert would wait for a
# second pooled connection while this one is still held: under load every connection ends up
# held by a sent redirect waiting for its click, and the pool deadlocks (found in Phase 10).
RedirectDbSession = Annotated[AsyncSession, Depends(get_db, scope="function")]
CurrentUser = Annotated[User, Depends(get_current_user)]
WriteUser = Annotated[User, Depends(get_current_user_for_write)]

FIFTEEN_MINUTES = 15 * 60

# Anonymous links per IP: a short burst limit and a daily one.
anon_rate_limiter = RateLimit("anon-links-minute", settings.anon_rate_limit_per_minute, 60)
anon_daily_rate_limiter = RateLimit(
    "anon-links-day", settings.anon_links_per_ip_per_day, 24 * 60 * 60
)
# Links per account, from the site or an API key.
account_links_rate_limiter = RateLimit(
    "account-links-hour", settings.links_per_account_per_hour, 60 * 60
)
# Separate buckets so failed logins do not use up a visitor's sign-up attempts, and vice versa.
# Every login attempt counts toward the per-IP limit.
login_rate_limiter = RateLimit("login-ip", settings.auth_rate_limit_per_minute, 60)
# Only failed logins count toward these two (ADR-023). Per account and IP, a wrong guess can
# hold back only the guesser's own address. Account-wide, it could hold back the owner too,
# so browsers that signed in to the account before skip it (`is_known_device`).
login_account_ip_rate_limiter = RateLimit(
    "login-account-ip", settings.login_failures_per_account_ip_per_15_min, FIFTEEN_MINUTES
)
login_account_rate_limiter = RateLimit(
    "login-account", settings.login_failures_per_account_per_15_min, FIFTEEN_MINUTES
)
register_rate_limiter = RateLimit("register-ip", settings.auth_rate_limit_per_minute, 60)
# Hourly, not per minute: a real visitor rarely sends more than one or two messages.
contact_rate_limiter = RateLimit("contact-ip", settings.contact_rate_limit_per_hour, 60 * 60)
# Per account: each attempt checks the current password, like a login.
password_change_rate_limiter = RateLimit("password-change", settings.auth_rate_limit_per_minute, 60)
LOGIN_LIMIT_MESSAGE = "Too many login attempts. Try again in {retry_after}s."
LOGOUT_INCOMPLETE_MESSAGE = (
    "You're signed out on this browser, but the session couldn't be ended on the server. "
    "It will expire on its own."
)

router = APIRouter()


# What visitors see when a short link can't redirect: (title, message).
NOT_FOUND_PAGE = (
    "This short link doesn't exist",
    "Check the address for typos, or create a new short link on SHRTO9.",
)
UNAVAILABLE_PAGES = {
    "expired": (
        "This short link has expired",
        "Its owner set it to stop working after a certain date. "
        "Ask whoever shared it for an updated link.",
    ),
    "deleted": (
        "This short link was deleted",
        "Its owner removed it. Ask whoever shared it for an updated link.",
    ),
    "disabled": (
        "This short link has been disabled",
        "Our team disabled it because it broke the SHRTO9 acceptable use policy.",
    ),
    "owner_unavailable": (
        "This short link is unavailable",
        "The account that created it is no longer active. "
        "Ask whoever shared it for an updated link.",
    ),
}


def _wants_html(request: Request) -> bool:
    return "text/html" in request.headers.get("accept", "")


def _to_user_response(user: User) -> UserResponse:
    return UserResponse(
        id=user.id,
        name=user.name,
        email=user.email,
        default_expiry_days=user.default_expiry_days,
        created_at=user.created_at,
    )


def _to_link_response(
    link: Link, now: datetime | None = None, click_count: int = 0
) -> LinkResponse:
    return LinkResponse(
        id=link.id,
        short_code=link.short_code,
        short_url=link_short_url(link),
        url=link.original_url,
        user_id=link.user_id,
        domain_id=link.domain_id,
        tags=list(link.tags or []),
        expires_at=link.expires_at,
        status=link_status(link, now or datetime.now(UTC)),
        created_at=link.created_at,
        updated_at=link.updated_at,
        click_count=click_count,
    )


def database_unavailable(exc: Exception, action: str, detail: str) -> HTTPException:
    """Log a database failure and return the 503 to raise, without leaking internals."""
    logger.exception("Database error while %s: %s", action, type(exc).__name__)
    return HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=detail)


async def single_link_click_count(db: AsyncSession, link_id: int) -> int:
    """Total clicks of one link, for answers about a single link (owner and admin routes)."""
    try:
        return (await click_counts(db, [link_id])).get(link_id, 0)
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "counting clicks", "Unable to load the link right now."
        ) from exc


async def get_owned_link(db: AsyncSession, link_id: int, user: User, *, lock: bool = False) -> Link:
    """Load a non-deleted link owned by `user`; anything else answers 404, revealing nothing.

    `lock=True` (for edits and deletes) holds a row lock until commit, so a moderator disabling
    the link at the same moment can't be overtaken by an edit that read the link just before.
    """
    query = select(Link).where(Link.id == link_id)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    try:
        result = await db.execute(query)
        link = result.scalar_one_or_none()
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "fetching link", "Unable to load short link right now."
        ) from exc

    if link is None or link.user_id != user.id or link.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Short link not found.",
        )
    return link


async def _require_usable_domain(
    db: AsyncSession, domain_id: int, user_id: int, *, lock: bool = False
) -> None:
    """422 unless `domain_id` is one of the user's verified, not removed, branded domains."""
    try:
        await usable_domain_id(db, domain_id, user_id, lock=lock)
    except UnusableDomainError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "checking domain", "Unable to check that domain right now."
        ) from exc


def _short_link_not_found(request: Request) -> HTMLResponse:
    if _wants_html(request):
        return short_link_status_page(*NOT_FOUND_PAGE, status.HTTP_404_NOT_FOUND)
    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Short link not found.",
    )


def _issue_session_response(response: Response, user: User) -> AuthSessionResponse:
    access_token = create_access_token(user)
    csrf_token = generate_csrf_token()
    set_auth_cookies(response, access_token, csrf_token)
    set_device_cookie(response, user.id)
    return AuthSessionResponse(user=_to_user_response(user), csrf_token=csrf_token)


@router.get("/health", response_model=HealthResponse)
async def health_check(db: DbSession) -> HealthResponse:
    """Verify PostgreSQL connectivity using SELECT 1."""
    try:
        await db.execute(text("SELECT 1"))
    except (SQLAlchemyError, OSError) as exc:
        logger.exception("Database health check failed: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection failed.",
        ) from exc

    return HealthResponse(status="ok", database="connected")


@router.post(
    "/api/v1/auth/register",
    response_model=AuthSessionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def register_user(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: DbSession,
    limits: RateLimits,
) -> AuthSessionResponse:
    """Register a new user account and start an HttpOnly cookie session."""
    await register_rate_limiter.enforce(
        limits,
        get_rate_limit_ip(request),
        message="Too many sign-up attempts. Try again in {retry_after}s.",
    )
    try:
        existing = await db.execute(select(User).where(User.email == payload.email))
        if existing.scalar_one_or_none() is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists.",
            )

        user = User(
            name=payload.name,
            email=payload.email,
            password_hash=hash_password(payload.password),
        )
        db.add(user)
        try:
            await db.commit()
            await db.refresh(user)
        except IntegrityError as exc:
            await db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists.",
            ) from exc
    except HTTPException:
        raise
    except (SQLAlchemyError, OSError) as exc:
        logger.exception("Database error during registration: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to create account right now.",
        ) from exc

    return _issue_session_response(response, user)


@router.post("/api/v1/auth/login", response_model=AuthSessionResponse)
async def login_user(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: DbSession,
    limits: RateLimits,
) -> AuthSessionResponse:
    """Authenticate an existing user and issue HttpOnly session cookies.

    Limits, in order: every attempt per IP; then failed attempts per account and IP; then failed
    attempts per account from any IP, unless this browser signed in to the account before. The
    account limits are keyed on the email as typed (normalized), so unknown emails are limited
    exactly like real ones and a 429 reveals nothing.
    """
    client_ip = get_rate_limit_ip(request)
    await login_rate_limiter.enforce(limits, client_ip, message=LOGIN_LIMIT_MESSAGE)
    retry_after = await login_account_ip_rate_limiter.retry_after_if_full(
        limits, payload.email, client_ip
    )
    if retry_after is not None:
        raise too_many_requests(LOGIN_LIMIT_MESSAGE, retry_after)
    try:
        result = await db.execute(select(User).where(User.email == payload.email))
        user = result.scalar_one_or_none()
    except (SQLAlchemyError, OSError) as exc:
        logger.exception("Database error during login: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to log in right now.",
        ) from exc

    if user is None or not is_known_device(request, user.id):
        retry_after = await login_account_rate_limiter.retry_after_if_full(limits, payload.email)
        if retry_after is not None:
            raise too_many_requests(LOGIN_LIMIT_MESSAGE, retry_after)

    # Always run one Argon2 verification so unknown emails fail as slowly as wrong passwords.
    password_hash = user.password_hash if user is not None else DUMMY_PASSWORD_HASH
    password_matches = verify_password(payload.password, password_hash)
    # Deleted accounts fail exactly like unknown emails.
    if user is None or user.deleted_at is not None or not password_matches:
        # Counted from every browser, known or not: the known-device cookie only skips the check.
        await login_account_ip_rate_limiter.record(limits, payload.email, client_ip)
        await login_account_rate_limiter.record(limits, payload.email)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    # Only revealed to someone who knows the password.
    if user.blocked_at is not None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=ACCOUNT_BLOCKED_MESSAGE)

    return _issue_session_response(response, user)


@router.post("/api/v1/auth/logout")
async def logout_user(request: Request, response: Response, db: DbSession) -> dict[str, str]:
    """End the session on the server (ADR-023) and clear the authentication cookies.

    The cookies are cleared even if the database fails, so this browser is signed out either
    way; the 503 then says the session itself could not be ended (it expires on its own).
    """
    verify_csrf(request)
    clear_auth_cookies(response)
    try:
        await end_session(request, db)
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        logger.exception("Database error during logout: %s", type(exc).__name__)
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return {"detail": LOGOUT_INCOMPLETE_MESSAGE}
    return {"status": "ok"}


@router.get("/api/v1/auth/me", response_model=AuthSessionResponse)
async def get_me(
    request: Request,
    response: Response,
    current_user: CurrentUser,
) -> AuthSessionResponse:
    """Return the authenticated user and ensure a valid CSRF cookie is active."""
    csrf_token = request.cookies.get(CSRF_COOKIE_NAME)
    if not csrf_token:
        csrf_token = generate_csrf_token()
        response.set_cookie(
            key=CSRF_COOKIE_NAME,
            value=csrf_token,
            httponly=False,
            samesite="lax",
            secure=settings.cookie_secure,
            max_age=settings.access_token_expire_minutes * 60,
            path="/",
        )
    return AuthSessionResponse(user=_to_user_response(current_user), csrf_token=csrf_token)


@router.post(
    "/api/v1/contact",
    response_model=ContactMessageResponse,
    status_code=status.HTTP_201_CREATED,
)
async def send_contact_message(
    payload: ContactMessageRequest,
    request: Request,
    db: DbSession,
    limits: RateLimits,
) -> ContactMessageResponse:
    """Store a message from the public Contact page (no account needed; rate-limited per IP)."""
    await contact_rate_limiter.enforce(
        limits,
        get_rate_limit_ip(request),
        message="You've sent several messages recently. Try again in {retry_after}s.",
    )
    db.add(
        ContactMessage(
            name=payload.name,
            email=payload.email,
            topic=payload.topic,
            message=payload.message,
        )
    )
    try:
        await db.commit()
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        raise database_unavailable(
            exc, "saving contact message", "Unable to send your message right now."
        ) from exc

    return ContactMessageResponse()


@router.post("/api/v1/links", response_model=LinkResponse, status_code=status.HTTP_201_CREATED)
async def create_link(
    payload: LinkCreateRequest,
    request: Request,
    db: DbSession,
    auth: OptionalLinkCreator,
    limits: RateLimits,
    require_auth: bool = False,
) -> LinkResponse:
    """Create a short link for a signed-in user or API key (owned), or anonymously (rate-limited).

    Signed-in screens such as the dashboard pass `require_auth=true`: if their session has
    expired, the request fails with 401 instead of silently creating a link with no owner. An API
    key must have full access; a bad key answers 401 and never creates an anonymous link.
    """
    user, needs_csrf = auth
    uses_account_features = (
        payload.alias is not None
        or bool(payload.tags)
        or "expires_at" in payload.model_fields_set
        or payload.domain_id is not None
    )
    if user is not None:
        if needs_csrf:
            verify_csrf(request)
        await account_links_rate_limiter.enforce(
            limits,
            str(user.id),
            message="You've created many links in the last hour. Try again in {retry_after}s.",
        )
        user_id: int | None = user.id
    elif require_auth:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please log in again.",
        )
    elif uses_account_features:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Log in to use custom aliases, tags, expiration dates and branded domains.",
        )
    else:
        client_ip = get_rate_limit_ip(request)
        for limiter in (anon_rate_limiter, anon_daily_rate_limiter):
            await limiter.enforce(
                limits,
                client_ip,
                message="Rate limit reached for anonymous shortening. "
                "Try again in {retry_after}s or log in.",
            )
        user_id = None

    # After the rate limits, so refused attempts count too.
    await check_destination(db, payload.url)

    now = datetime.now(UTC)
    expires_at = payload.expires_at
    # Not sent at all means "use my account default"; an explicit null means "never".
    if user is not None and "expires_at" not in payload.model_fields_set:
        if user.default_expiry_days is not None:
            expires_at = now + timedelta(days=user.default_expiry_days)

    if payload.domain_id is not None and user is not None:
        # Checked in the database and share-locked until the link is saved, so the domain
        # can't be removed in between.
        await _require_usable_domain(db, payload.domain_id, user.id, lock=True)

    try:
        link = await create_short_link(
            db,
            payload.url,
            user_id=user_id,
            alias=payload.alias,
            tags=payload.tags,
            expires_at=expires_at,
            domain_id=payload.domain_id,
        )
    except AliasTakenError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except ShortCodeGenerationError as exc:
        logger.error("Short code generation failed after retries.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "creating link", "Unable to save short link right now."
        ) from exc

    return _to_link_response(link, now)


@router.get("/api/v1/links", response_model=LinkListResponse)
async def list_my_links(
    current_user: ApiReader,
    db: DbSession,
    q: Annotated[str | None, Query(max_length=200)] = None,
    tag: Annotated[str | None, Query(max_length=64)] = None,
    status_filter: Annotated[LinkStatusFilter, Query(alias="status")] = "all",
    sort: LinkSort = "newest",
    page: Annotated[int, Query(ge=1, le=10_000)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> LinkListResponse:
    """List one page of the user's links (deleted links excluded).

    `q` searches the alias and destination; `tag` filters by one tag; `status` is all, active,
    expiring (active, ending within 7 days) or expired; `sort` is newest, oldest, alias or
    expiring (soonest first).
    """
    now = datetime.now(UTC)
    conditions = link_list_filters(current_user.id, now, search=q, tag=tag, status=status_filter)
    try:
        total = await db.scalar(select(func.count()).select_from(Link).where(*conditions))
        result = await db.execute(
            select(Link)
            .where(*conditions)
            .order_by(*link_list_order(sort))
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        links = result.scalars().all()
        counts = await click_counts(db, [link.id for link in links])
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "listing links", "Unable to load your links right now."
        ) from exc

    return LinkListResponse(
        items=[_to_link_response(link, now, counts.get(link.id, 0)) for link in links],
        total=total or 0,
        page=page,
        page_size=page_size,
    )


@router.get("/api/v1/links/availability", response_model=AliasAvailabilityResponse)
async def check_alias_availability(
    alias: Annotated[str, Query(max_length=100)],
    current_user: ApiReader,
    db: DbSession,
    domain_id: Annotated[int | None, Query(ge=1)] = None,
) -> AliasAvailabilityResponse:
    """Say whether a custom alias is valid and free on a domain (default: the default domain).

    Deleted links keep their alias reserved on their domain. Also open to API keys (read), so a
    program can check an alias before creating a link.
    """
    try:
        clean_alias = validate_alias(alias)
    except ValueError as exc:
        return AliasAvailabilityResponse(alias=alias, available=False, reason=str(exc))

    if domain_id is not None:
        await _require_usable_domain(db, domain_id, current_user.id)
    same_domain = Link.domain_id == domain_id if domain_id else Link.domain_id.is_(None)
    try:
        existing = await db.scalar(
            select(Link.id).where(Link.short_code == clean_alias, same_domain)
        )
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "checking alias", "Unable to check that alias right now."
        ) from exc

    if existing is not None:
        return AliasAvailabilityResponse(
            alias=clean_alias,
            available=False,
            reason="That alias is already taken. Choose another one.",
        )
    return AliasAvailabilityResponse(alias=clean_alias, available=True)


@router.get("/api/v1/links/summary", response_model=LinkSummaryResponse)
async def summarize_my_links(current_user: CurrentUser, db: DbSession) -> LinkSummaryResponse:
    """Counts for the dashboard overview: all, active, expired and expiring within 7 days."""
    try:
        row = (await db.execute(link_summary_query(current_user.id, datetime.now(UTC)))).one()
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "summarizing links", "Unable to load your link overview right now."
        ) from exc

    total, expired, expiring_soon, disabled = row
    return LinkSummaryResponse(
        total=total,
        active=total - expired - disabled,
        expired=expired,
        expiring_soon=expiring_soon,
        disabled=disabled,
    )


@router.get("/api/v1/tags", response_model=list[str])
async def list_my_tags(current_user: ApiReader, db: DbSession) -> list[str]:
    """Every tag the user has on a non-deleted link, alphabetically (for the filter menu)."""
    try:
        result = await db.execute(user_tags_query(current_user.id))
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "listing tags", "Unable to load your tags right now."
        ) from exc
    return list(result.scalars().all())


@router.get("/api/v1/links/{link_id}", response_model=LinkResponse)
async def get_my_link(
    link_id: int,
    current_user: ApiReader,
    db: DbSession,
) -> LinkResponse:
    """Return a single link only if owned by the authenticated user."""
    link = await get_owned_link(db, link_id, current_user)
    return _to_link_response(link, click_count=await single_link_click_count(db, link.id))


@router.patch("/api/v1/links/{link_id}", response_model=LinkResponse)
async def update_link(
    link_id: int,
    payload: LinkUpdateRequest,
    current_user: ApiWriter,
    db: DbSession,
) -> LinkResponse:
    """Change an owned link's destination, alias, tags or expiration.

    Renaming the alias frees the old one, so the old short URL stops working.
    """
    link = await get_owned_link(db, link_id, current_user, lock=True)
    if link.disabled_at is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This link was disabled by a moderator and can't be edited.",
        )
    changes = payload.model_fields_set
    if "url" in changes and payload.url is not None and payload.url != link.original_url:
        # Only a new destination is checked: an existing one is never re-checked (ADR-023).
        await check_destination(db, payload.url)
        link.original_url = payload.url
    if "alias" in changes and payload.alias is not None:
        link.short_code = payload.alias
    if "tags" in changes and payload.tags is not None:
        link.tags = payload.tags
    if "expires_at" in changes:
        link.expires_at = payload.expires_at

    now = datetime.now(UTC)
    link.updated_at = now
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="That alias is already taken. Choose another one.",
        ) from exc
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        raise database_unavailable(
            exc, "updating link", "Unable to save your changes right now."
        ) from exc

    await db.refresh(link)
    return _to_link_response(link, now, await single_link_click_count(db, link.id))


@router.delete("/api/v1/links/{link_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_link(link_id: int, current_user: ApiWriter, db: DbSession) -> Response:
    """Soft-delete an owned link: it leaves the dashboard and its short URL answers 410."""
    link = await get_owned_link(db, link_id, current_user, lock=True)
    now = datetime.now(UTC)
    link.deleted_at = now
    link.updated_at = now
    try:
        await db.commit()
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        raise database_unavailable(
            exc, "deleting link", "Unable to delete that link right now."
        ) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch("/api/v1/account/preferences", response_model=UserResponse)
async def update_preferences(
    payload: PreferencesUpdateRequest,
    current_user: WriteUser,
    db: DbSession,
) -> UserResponse:
    """Update account preferences, currently the default expiration for new links."""
    current_user.default_expiry_days = payload.default_expiry_days
    try:
        await db.commit()
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        raise database_unavailable(
            exc, "updating preferences", "Unable to save your preferences right now."
        ) from exc
    await db.refresh(current_user)
    return _to_user_response(current_user)


@router.post("/api/v1/account/password", response_model=PasswordChangeResponse)
async def change_password(
    payload: PasswordChangeRequest,
    session: Annotated[CurrentSession, Depends(get_current_session_for_write)],
    db: DbSession,
    limits: RateLimits,
    response: Response,
) -> PasswordChangeResponse:
    """Replace the account password. 400 when the current one doesn't match.

    Every other session ends (see `credential_fingerprint`); this one gets a new session cookie,
    which keeps an admin's 2FA check (the cookie is shared with the admin panel).
    API keys keep working unless `revoke_api_keys` is set, which revokes them all in the same
    transaction, so they fail from the very next request.
    """
    current_user = session.user
    check_admin_two_factor(session)
    await password_change_rate_limiter.enforce(
        limits,
        str(current_user.id),
        message="Too many attempts. Try again in {retry_after}s.",
    )
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect."
        )
    if payload.new_password == payload.current_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Choose a new password that differs from the current one.",
        )
    current_user.password_hash = hash_password(payload.new_password)
    revoked = 0
    try:
        if payload.revoke_api_keys:
            revoked = await revoke_all_api_keys(db, current_user.id, datetime.now(UTC))
        await db.commit()
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        raise database_unavailable(
            exc, "changing password", "Unable to change your password right now."
        ) from exc
    # Keep the session's admin 2FA claim (checked on every admin request, so a stale one is inert).
    set_access_cookie(response, create_access_token(current_user, mfa=session.claims.mfa))
    return PasswordChangeResponse(revoked_api_keys=revoked)


async def _branded_domain_for(db: AsyncSession, host: str | None) -> DomainRouting | None:
    """The live verified domain a non-default `Host` names, or None (unknown host)."""
    if host is None:
        return None
    try:
        return await routing_for_host(db, host)
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "looking up domain", "Unable to look up short link right now."
        ) from exc


def _domain_redirect(url: str) -> RedirectResponse:
    """A domain owner's root or not-found redirect. Not a link visit, so no click is recorded."""
    response = RedirectResponse(url=url, status_code=status.HTTP_302_FOUND)
    # The owner can change or turn off the redirect at any time.
    response.headers["Cache-Control"] = "no-store"
    return response


@router.get("/", include_in_schema=False, response_model=None)
async def domain_root(request: Request, db: RedirectDbSession) -> RedirectResponse:
    """`https://<branded domain>/` goes to the owner's root redirect when one is set.

    Every other case answers 404 exactly as before this route existed: default and unknown hosts,
    and verified domains without a root redirect.
    """
    host = host_from_header(request.headers.get("host"))
    if host is not None and host not in settings.default_hosts:
        domain = await _branded_domain_for(db, host)
        if domain is not None and domain.root_redirect_url:
            return _domain_redirect(domain.root_redirect_url)
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not Found")


@router.get("/{short_code}", status_code=status.HTTP_302_FOUND, response_model=None)
async def redirect_to_original(
    short_code: str,
    request: Request,
    db: RedirectDbSession,
    background_tasks: BackgroundTasks,
    record_click: Annotated[ClickRecorder, Depends(get_click_recorder)],
) -> RedirectResponse | HTMLResponse:
    """Redirect a short code to its original URL, recording the click after the response.

    The `Host` header picks the domain (ADR-018): the app's own hosts and local addresses serve
    default-domain links, a verified branded domain serves its own links, and any other host
    answers 404. Unknown codes answer 404, or on a branded domain go to its not-found redirect
    when the owner set one (no click). Deleted, disabled, owner-blocked or owner-deleted,
    and expired links answer 410, checked in that order (`effective_link_status`). Browsers get
    a readable HTML page and API clients get JSON. Only active links record a click (ADR-016).
    """
    host = host_from_header(request.headers.get("host"))
    domain: DomainRouting | None = None
    if host is None or host not in settings.default_hosts:
        domain = await _branded_domain_for(db, host)
        if domain is None:
            return _short_link_not_found(request)

    domain_id = domain.id if domain else None
    same_domain = Link.domain_id == domain_id if domain_id else Link.domain_id.is_(None)
    try:
        # One query: the owner (if any) is needed to know whether it is blocked or deleted.
        result = await db.execute(
            select(Link, User)
            .outerjoin(User, User.id == Link.user_id)
            .where(Link.short_code == short_code, same_domain)
            .options(raiseload(Link.domain))
        )
        row = result.one_or_none()
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "looking up redirect", "Unable to look up short link right now."
        ) from exc

    if row is None:
        if domain is not None and domain.not_found_redirect_url:
            return _domain_redirect(domain.not_found_redirect_url)
        return _short_link_not_found(request)

    link, owner = row
    state = effective_link_status(link, owner, datetime.now(UTC))
    if state != "active":
        title, message = UNAVAILABLE_PAGES[state]
        if _wants_html(request):
            return short_link_status_page(title, message, status.HTTP_410_GONE)
        raise HTTPException(status_code=status.HTTP_410_GONE, detail=f"{title}.")

    click = build_click(link.id, request)
    if click is not None:
        # Runs after the 302 is sent; FastAPI attaches the tasks to the returned response. The
        # app's recorder only queues the click; it is written with others in one transaction.
        background_tasks.add_task(record_click, click)

    response = RedirectResponse(url=link.original_url, status_code=status.HTTP_302_FOUND)
    # Edits, expiry and deletion must take effect on the very next visit, and every visit must
    # reach the server to be counted.
    response.headers["Cache-Control"] = "no-store"
    return response
