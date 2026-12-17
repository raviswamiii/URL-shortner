"""Managing API keys: list, create and revoke (ADR-020).

These endpoints take only a signed-in browser session: an API key can't list, create or revoke
keys (any `Authorization` header is refused), and creating and revoking also need the Origin and
CSRF checks. Creating a key also asks for the account password, so a session left open on a
shared computer can't quietly mint a key that outlives it.
"""

from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy import func, select, update
from sqlalchemy.exc import SQLAlchemyError

from app.api_keys.keys import generate_api_key, hash_api_key, key_prefix
from app.api_keys.schemas import (
    ApiKeyCreatedResponse,
    ApiKeyCreateRequest,
    ApiKeyListResponse,
    ApiKeyResponse,
)
from app.config import settings
from app.models import ApiKey, User
from app.rate_limit import SlidingWindowRateLimiter
from app.routes import CurrentUser, DbSession, WriteUser, database_unavailable
from app.security import verify_password

# Same for every account until subscription plans exist.
MAX_API_KEYS_PER_ACCOUNT = 10
API_KEY_NOT_FOUND = "API key not found."

# Per account: each attempt checks the password, so guessing it here is as slow as logging in.
api_key_create_rate_limiter = SlidingWindowRateLimiter(
    max_requests=settings.auth_rate_limit_per_minute, window_seconds=60
)

router = APIRouter(prefix="/api/v1/api-keys", tags=["api keys"])


def _to_response(api_key: ApiKey) -> ApiKeyResponse:
    return ApiKeyResponse(
        id=api_key.id,
        name=api_key.name,
        prefix=api_key.prefix,
        access=api_key.access,
        created_at=api_key.created_at,
        last_used_at=api_key.last_used_at,
    )


@router.get("", response_model=ApiKeyListResponse)
async def list_api_keys(current_user: CurrentUser, db: DbSession) -> ApiKeyListResponse:
    """The account's live keys, newest first. Revoked keys are not listed."""
    try:
        keys = (
            await db.scalars(
                select(ApiKey)
                .where(ApiKey.user_id == current_user.id, ApiKey.revoked_at.is_(None))
                .order_by(ApiKey.created_at.desc(), ApiKey.id.desc())
            )
        ).all()
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "listing API keys", "Unable to load your API keys right now."
        ) from exc
    return ApiKeyListResponse(
        items=[_to_response(key) for key in keys], limit=MAX_API_KEYS_PER_ACCOUNT
    )


@router.post("", response_model=ApiKeyCreatedResponse, status_code=status.HTTP_201_CREATED)
async def create_api_key(
    payload: ApiKeyCreateRequest, current_user: WriteUser, db: DbSession, response: Response
) -> ApiKeyCreatedResponse:
    """Create a key. The answer is the only time the full key is ever sent; it isn't stored."""
    retry_after = api_key_create_rate_limiter.check(f"user:{current_user.id}")
    if retry_after is not None:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many attempts. Try again in {retry_after}s.",
            headers={"Retry-After": str(retry_after)},
        )
    if not verify_password(payload.password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Your password is incorrect."
        )

    try:
        # Locks the account row, so two creates at once can't both slip under the limit.
        await db.execute(select(User.id).where(User.id == current_user.id).with_for_update())
        live_keys = await db.scalar(
            select(func.count())
            .select_from(ApiKey)
            .where(ApiKey.user_id == current_user.id, ApiKey.revoked_at.is_(None))
        )
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(
            exc, "counting API keys", "Unable to create an API key right now."
        ) from exc
    if (live_keys or 0) >= MAX_API_KEYS_PER_ACCOUNT:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"You can have up to {MAX_API_KEYS_PER_ACCOUNT} API keys. "
                "Revoke one to create another."
            ),
        )

    secret = generate_api_key()
    api_key = ApiKey(
        user_id=current_user.id,
        name=payload.name,
        prefix=key_prefix(secret),
        key_hash=hash_api_key(secret),
        access=payload.access,
    )
    db.add(api_key)
    try:
        await db.commit()
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        raise database_unavailable(
            exc, "creating API key", "Unable to create an API key right now."
        ) from exc
    await db.refresh(api_key)
    # The key must not be kept by browsers or proxies.
    response.headers["Cache-Control"] = "no-store"
    return ApiKeyCreatedResponse(api_key=_to_response(api_key), secret=secret)


@router.delete("/{key_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_api_key(key_id: int, current_user: WriteUser, db: DbSession) -> None:
    """Revoke one of the account's keys. It stops working on the very next request."""
    try:
        revoked = await db.scalar(
            update(ApiKey)
            .where(
                ApiKey.id == key_id,
                ApiKey.user_id == current_user.id,
                ApiKey.revoked_at.is_(None),
            )
            .values(revoked_at=datetime.now(UTC))
            .returning(ApiKey.id)
        )
        if revoked is not None:
            await db.commit()
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        raise database_unavailable(
            exc, "revoking API key", "Unable to revoke that API key right now."
        ) from exc
    if revoked is None:
        await db.rollback()
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=API_KEY_NOT_FOUND)
