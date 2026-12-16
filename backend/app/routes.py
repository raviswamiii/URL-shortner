import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import RedirectResponse
from sqlalchemy import select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import Link
from app.schemas import HealthResponse, LinkCreateRequest, LinkResponse
from app.shortener import ShortCodeGenerationError, build_short_url, create_short_link

logger = logging.getLogger(__name__)
DbSession = Annotated[AsyncSession, Depends(get_db)]

router = APIRouter()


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


@router.post("/api/v1/links", response_model=LinkResponse, status_code=status.HTTP_201_CREATED)
async def create_link(payload: LinkCreateRequest, db: DbSession) -> LinkResponse:
    """Validate a destination URL, generate a unique short code, and store the link."""
    try:
        link = await create_short_link(db, payload.url)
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

    return LinkResponse(
        id=link.id,
        short_code=link.short_code,
        short_url=build_short_url(link.short_code),
        url=link.original_url,
        created_at=link.created_at,
    )


@router.get("/{short_code}", status_code=status.HTTP_302_FOUND)
async def redirect_to_original(short_code: str, db: DbSession) -> RedirectResponse:
    """Redirect a short code to its original URL, or return 404 if unknown."""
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
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Short link not found.",
        )

    return RedirectResponse(url=link.original_url, status_code=status.HTTP_302_FOUND)
