import html
import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import HTMLResponse, RedirectResponse
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.models import Link, User
from app.rate_limit import SlidingWindowRateLimiter, get_client_ip
from app.schemas import (
    AuthSessionResponse,
    HealthResponse,
    LinkCreateRequest,
    LinkResponse,
    LoginRequest,
    RegisterRequest,
    UserResponse,
)
from app.security import (
    CSRF_COOKIE_NAME,
    DUMMY_PASSWORD_HASH,
    clear_auth_cookies,
    create_access_token,
    generate_csrf_token,
    get_current_user,
    get_optional_current_user,
    hash_password,
    set_auth_cookies,
    verify_csrf,
    verify_password,
)
from app.shortener import ShortCodeGenerationError, build_short_url, create_short_link

logger = logging.getLogger(__name__)
DbSession = Annotated[AsyncSession, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_user)]
OptionalAuth = Annotated[tuple[User | None, bool], Depends(get_optional_current_user)]

anon_rate_limiter = SlidingWindowRateLimiter(
    max_requests=settings.anon_rate_limit_per_minute,
    window_seconds=60,
)
# Separate buckets so failed logins do not use up a visitor's sign-up attempts, and vice versa.
login_rate_limiter = SlidingWindowRateLimiter(
    max_requests=settings.auth_rate_limit_per_minute,
    window_seconds=60,
)
register_rate_limiter = SlidingWindowRateLimiter(
    max_requests=settings.auth_rate_limit_per_minute,
    window_seconds=60,
)

router = APIRouter()


def _enforce_rate_limit(limiter: SlidingWindowRateLimiter, request: Request, message: str) -> None:
    """Raise 429 with Retry-After when the client IP is over the limiter's budget.

    `message` may contain a `{retry_after}` placeholder for the wait in seconds.
    """
    retry_after = limiter.check(get_client_ip(request))
    if retry_after is not None:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=message.format(retry_after=retry_after),
            headers={"Retry-After": str(retry_after)},
        )


def _short_link_not_found_page() -> HTMLResponse:
    """Plain HTML page for visitors who open an unknown short link in a browser."""
    home_url = html.escape(settings.normalized_frontend_url, quote=True)
    page = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Short link not found | SHRTO9</title>
<style>
  /* Colors mirror the frontend light/dark theme tokens in frontend/src/app/globals.css. */
  :root {{ --bg: #f5f2ec; --surface: #fffdf9; --line: #1f1d26; --fg: #1f1d26; --muted: #5c5869;
    --accent: #c4de6f; --accent-fg: #1f1d26; color-scheme: light dark; }}
  @media (prefers-color-scheme: dark) {{
    :root {{ --bg: #16141b; --surface: #1f1c26; --line: #c9c2da; --fg: #efebf6; --muted: #a29db1;
      --accent: #b8d36a; --accent-fg: #16141b; }}
  }}
  body {{ margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px;
    box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    background: var(--bg); color: var(--fg); }}
  main {{ max-width: 32rem; padding: 32px; border: 2px solid var(--line); border-radius: 20px;
    background: var(--surface); box-shadow: 6px 6px 0 var(--line); }}
  h1 {{ margin: 0 0 12px; font-size: 1.75rem; line-height: 1.2; }}
  p {{ margin: 0 0 24px; line-height: 1.6; color: var(--muted); }}
  a {{ display: inline-block; padding: 12px 20px; border: 2px solid var(--line);
    border-radius: 999px; background: var(--accent); color: var(--accent-fg);
    font-weight: 700; text-decoration: none; }}
  a:focus-visible {{ outline: 3px solid var(--fg); outline-offset: 3px; }}
</style>
</head>
<body>
<main>
  <h1>This short link doesn't exist</h1>
  <p>Check the address for typos, or create a new short link on SHRTO9.</p>
  <a href="{home_url}">Go to SHRTO9</a>
</main>
</body>
</html>"""
    return HTMLResponse(content=page, status_code=status.HTTP_404_NOT_FOUND)


def _to_user_response(user: User) -> UserResponse:
    return UserResponse(
        id=user.id,
        name=user.name,
        email=user.email,
        created_at=user.created_at,
    )


def _to_link_response(link: Link) -> LinkResponse:
    return LinkResponse(
        id=link.id,
        short_code=link.short_code,
        short_url=build_short_url(link.short_code),
        url=link.original_url,
        user_id=link.user_id,
        created_at=link.created_at,
    )


def _issue_session_response(response: Response, user: User) -> AuthSessionResponse:
    access_token = create_access_token(user.id)
    csrf_token = generate_csrf_token()
    set_auth_cookies(response, access_token, csrf_token)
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
) -> AuthSessionResponse:
    """Register a new user account and start an HttpOnly cookie session."""
    _enforce_rate_limit(
        register_rate_limiter,
        request,
        "Too many sign-up attempts. Try again in {retry_after}s.",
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
) -> AuthSessionResponse:
    """Authenticate an existing user and issue HttpOnly session cookies."""
    _enforce_rate_limit(
        login_rate_limiter,
        request,
        "Too many login attempts. Try again in {retry_after}s.",
    )
    try:
        result = await db.execute(select(User).where(User.email == payload.email))
        user = result.scalar_one_or_none()
    except (SQLAlchemyError, OSError) as exc:
        logger.exception("Database error during login: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to log in right now.",
        ) from exc

    # Always run one Argon2 verification so unknown emails fail as slowly as wrong passwords.
    password_hash = user.password_hash if user is not None else DUMMY_PASSWORD_HASH
    password_matches = verify_password(payload.password, password_hash)
    if user is None or not password_matches:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    return _issue_session_response(response, user)


@router.post("/api/v1/auth/logout")
async def logout_user(request: Request, response: Response) -> dict[str, str]:
    """Verify CSRF protection and clear authentication cookies."""
    verify_csrf(request)
    clear_auth_cookies(response)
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


@router.post("/api/v1/links", response_model=LinkResponse, status_code=status.HTTP_201_CREATED)
async def create_link(
    payload: LinkCreateRequest,
    request: Request,
    db: DbSession,
    auth: OptionalAuth,
    require_auth: bool = False,
) -> LinkResponse:
    """Create a short link for an authenticated user (owned) or anonymous visitor (rate-limited).

    Signed-in screens such as the dashboard pass `require_auth=true`: if their session has
    expired, the request fails with 401 instead of silently creating a link with no owner.
    """
    user, from_cookie = auth
    if user is not None:
        if from_cookie:
            verify_csrf(request)
        user_id: int | None = user.id
    elif require_auth:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please log in again.",
        )
    else:
        _enforce_rate_limit(
            anon_rate_limiter,
            request,
            "Rate limit reached for anonymous shortening. Try again in {retry_after}s or log in.",
        )
        user_id = None

    try:
        link = await create_short_link(db, payload.url, user_id=user_id)
    except ShortCodeGenerationError as exc:
        logger.error("Short code generation failed after retries.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except (SQLAlchemyError, OSError) as exc:
        logger.exception("Database error while creating link: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to save short link right now.",
        ) from exc

    return _to_link_response(link)


@router.get("/api/v1/links", response_model=list[LinkResponse])
async def list_my_links(current_user: CurrentUser, db: DbSession) -> list[LinkResponse]:
    """List short links owned by the authenticated user."""
    try:
        result = await db.execute(
            select(Link)
            .where(Link.user_id == current_user.id)
            .order_by(Link.created_at.desc(), Link.id.desc())
        )
        links = result.scalars().all()
    except (SQLAlchemyError, OSError) as exc:
        logger.exception("Database error while listing links: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to load your links right now.",
        ) from exc

    return [_to_link_response(link) for link in links]


@router.get("/api/v1/links/{link_id}", response_model=LinkResponse)
async def get_my_link(
    link_id: int,
    current_user: CurrentUser,
    db: DbSession,
) -> LinkResponse:
    """Return a single link only if owned by the authenticated user."""
    try:
        result = await db.execute(select(Link).where(Link.id == link_id))
        link = result.scalar_one_or_none()
    except (SQLAlchemyError, OSError) as exc:
        logger.exception("Database error while fetching link: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to load short link right now.",
        ) from exc

    # Another user's link answers exactly like a missing one, so IDs reveal nothing.
    if link is None or link.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Short link not found.",
        )
    return _to_link_response(link)


@router.get("/{short_code}", status_code=status.HTTP_302_FOUND, response_model=None)
async def redirect_to_original(
    short_code: str,
    request: Request,
    db: DbSession,
) -> RedirectResponse | HTMLResponse:
    """Redirect a short code to its original URL.

    Unknown codes get a readable HTML page in browsers and a JSON 404 for API clients.
    """
    try:
        result = await db.execute(select(Link).where(Link.short_code == short_code))
        link = result.scalar_one_or_none()
    except (SQLAlchemyError, OSError) as exc:
        logger.exception("Database error during redirect lookup: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to look up short link right now.",
        ) from exc

    if link is None:
        if "text/html" in request.headers.get("accept", ""):
            return _short_link_not_found_page()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Short link not found.",
        )

    return RedirectResponse(url=link.original_url, status_code=status.HTTP_302_FOUND)
