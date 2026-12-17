"""Turn a redirect request into a click row and save it after the response (ADR-016).

The redirect handler calls `build_click` (cheap, no database) and schedules `record_click` as a
background task, so the visitor is redirected before anything is written and a failure here can
never change the redirect.
"""

import logging
from collections.abc import Callable
from contextlib import AbstractAsyncContextManager

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import async_session_factory
from app.models import Click
from app.rate_limit import get_client_ip
from app.tracking.geo import GeoLookup, geo_lookup
from app.tracking.parsing import describe_device, primary_language, referrer_host

logger = logging.getLogger(__name__)

ClickSessionFactory = Callable[[], AbstractAsyncContextManager[AsyncSession]]


def get_click_session_factory() -> ClickSessionFactory:
    """Sessions for recording clicks. A dependency, so tests can use their own transaction.

    Background tasks run after the request's own `get_db` session is closed, so recording
    needs a session of its own.
    """
    return async_session_factory


def build_click(link_id: int, request: Request, geo: GeoLookup | None = None) -> Click | None:
    """The click for this visit, or None for a bot or if the request can't be read.

    The client IP is used for the location lookup only and is not kept.
    """
    try:
        device = describe_device(request.headers.get("user-agent"))
        if device.is_bot:
            return None
        country_code, city = (geo or geo_lookup).locate(get_client_ip(request))
        return Click(
            link_id=link_id,
            referrer_host=referrer_host(request.headers.get("referer")),
            country_code=country_code,
            city=city,
            language=primary_language(request.headers.get("accept-language")),
            device_type=device.device_type,
            os=device.os,
            browser=device.browser,
        )
    except Exception as exc:  # a parsing bug must never block the redirect
        logger.error("Could not read click details: %s", type(exc).__name__)
        return None


async def record_click(session_factory: ClickSessionFactory, click: Click) -> None:
    """Insert one click in its own transaction; log (exception type only) and drop on failure."""
    try:
        async with session_factory() as session:
            session.add(click)
            await session.commit()
    except Exception as exc:  # the visitor was already redirected; nothing to report to them
        logger.error("Could not record a click: %s", type(exc).__name__)
