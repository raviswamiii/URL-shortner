"""Turn a redirect request into a click row and save it after the response (ADR-016).

The redirect handler calls `build_click` (cheap, no database) and hands the click to the click
recorder in a background task, so the visitor is redirected before anything is written and a
failure here can never change the redirect.

The app's recorder is a `ClickWriter`: it saves clicks in batches, one transaction for many
clicks, instead of one transaction per visit (Phase 10, measured with
`scripts/bench_redirects.py`).
"""

import asyncio
import logging
from collections.abc import Awaitable, Callable
from contextlib import AbstractAsyncContextManager
from datetime import UTC, datetime

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.client_ip import get_client_ip
from app.database import async_session_factory
from app.models import Click
from app.tracking import rollups
from app.tracking.geo import GeoLookup, geo_lookup
from app.tracking.parsing import describe_device, primary_language, referrer_host

logger = logging.getLogger(__name__)

ClickSessionFactory = Callable[[], AbstractAsyncContextManager[AsyncSession]]
ClickRecorder = Callable[[Click], Awaitable[None]]

# A batch is written when it holds this many clicks, or this long after its first click.
MAX_BATCH = 200
MAX_DELAY_SECONDS = 0.5
# Clicks waiting to be written, per worker process. Beyond this (the database is down or far
# behind) new clicks are dropped and counted rather than filling memory.
MAX_PENDING = 10_000


def get_click_session_factory() -> ClickSessionFactory:
    """Sessions for writing clicks: separate from the redirect's own session, which is already
    closed when the click is written (`RedirectDbSession`)."""
    return async_session_factory


def build_click(link_id: int, request: Request, geo: GeoLookup | None = None) -> Click | None:
    """The click for this visit, or None for a bot or if the request can't be read.

    The click is timed here, at the visit, because it is written a moment later. The client IP is
    used for the location lookup only and is not kept.
    """
    try:
        device = describe_device(request.headers.get("user-agent"))
        if device.is_bot:
            return None
        country_code, city = (geo or geo_lookup).locate(get_client_ip(request))
        return Click(
            link_id=link_id,
            clicked_at=datetime.now(UTC),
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


async def write_clicks(session_factory: ClickSessionFactory, clicks: list[Click]) -> None:
    """Insert clicks and count them into their accounts' rollups, in one transaction; log
    (exception type only) and drop them on failure."""
    try:
        async with session_factory() as session:
            session.add_all(clicks)
            await session.flush()
            await rollups.add_clicks(session, [click.id for click in clicks])
            await session.commit()
    except Exception as exc:  # the visitors were already redirected; nothing to report to them
        if len(clicks) == 1:
            logger.error("Could not record a click: %s", type(exc).__name__)
        else:
            logger.error("Could not record %d clicks: %s", len(clicks), type(exc).__name__)


async def record_click(session_factory: ClickSessionFactory, click: Click) -> None:
    """Write one click at once (used where batching isn't wanted, such as the tests)."""
    await write_clicks(session_factory, [click])


class ClickWriter:
    """Collects clicks in memory and writes them in batches, one per worker process.

    The background task starts with the first click, in the server's event loop. `close` (at
    shutdown) writes what is still waiting. Clicks waiting when a process is killed are lost,
    like clicks whose insert fails: analytics are best effort, the redirect never waits.
    """

    def __init__(
        self,
        session_factory: Callable[[], ClickSessionFactory] = get_click_session_factory,
        *,
        max_batch: int = MAX_BATCH,
        max_delay: float = MAX_DELAY_SECONDS,
        max_pending: int = MAX_PENDING,
    ) -> None:
        # The factory is looked up at each write, so a replaced session factory takes effect.
        self._session_factory = session_factory
        self._max_batch = max_batch
        self._max_delay = max_delay
        self._max_pending = max_pending
        # Unbounded so the stop marker always fits; `record` enforces `max_pending`.
        self._queue: asyncio.Queue[Click | None] = asyncio.Queue()
        self._task: asyncio.Task[None] | None = None
        self._dropped = 0

    async def record(self, click: Click) -> None:
        if self._task is None:
            self._task = asyncio.create_task(self._run())
        if self._queue.qsize() >= self._max_pending:
            self._dropped += 1
            return
        self._queue.put_nowait(click)

    async def close(self) -> None:
        """Write every waiting click, then stop the background task.

        The stop marker joins the queue behind every waiting click, so all of them are written
        before the task ends.
        """
        if self._task is None:
            return
        self._queue.put_nowait(None)
        await self._task
        self._task = None

    async def _run(self) -> None:
        loop = asyncio.get_running_loop()
        stopping = False
        while not stopping:
            first = await self._queue.get()
            if first is None:
                break
            batch = [first]
            deadline = loop.time() + self._max_delay
            while len(batch) < self._max_batch:
                remaining = deadline - loop.time()
                if remaining <= 0:
                    break
                try:
                    click = await asyncio.wait_for(self._queue.get(), remaining)
                except TimeoutError:
                    break
                if click is None:
                    stopping = True
                    break
                batch.append(click)
            await self._write(batch)

    async def _write(self, batch: list[Click]) -> None:
        if self._dropped:
            logger.warning("Dropped %d clicks: too many were waiting to be saved.", self._dropped)
            self._dropped = 0
        await write_clicks(self._session_factory(), batch)


def get_click_recorder(request: Request) -> ClickRecorder:
    """The app's click writer. A dependency, so tests can write into their own transaction."""
    writer: ClickWriter = request.app.state.click_writer
    return writer.record
