"""Deleting clicks older than the retention period (the privacy page promises up to 2 years).

Run once a day by the server's scheduler: `python -m app.cli purge-old-clicks` (see README).
Clicks are deleted in batches, each in its own transaction, so redirects that record new clicks
never wait behind one long delete. Not run inside the web app: with several workers every
worker would start it.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.admin.audit import record_owner_cleanup
from app.models import Click

DEFAULT_BATCH_SIZE = 10_000


@dataclass(frozen=True)
class PurgeResult:
    # Clicks from before this moment are (or, in a dry run, would be) deleted.
    cutoff: datetime
    # Deleted, or with a dry run the number that would be deleted.
    count: int


async def purge_old_clicks(
    db: AsyncSession,
    *,
    now: datetime,
    retention_days: int,
    dry_run: bool = False,
    batch_size: int = DEFAULT_BATCH_SIZE,
) -> PurgeResult:
    """Delete clicks older than `retention_days` and log the total in the activity log.

    A click exactly at the cutoff is kept. With `dry_run` nothing changes and nothing is logged.
    The log entry is committed with the last batch, and only when something was deleted, so a
    daily run on a quiet day adds nothing to the log.
    """
    if retention_days < 1:
        raise ValueError("The retention period must be at least 1 day.")
    if batch_size < 1:
        raise ValueError("The batch size must be at least 1.")
    cutoff = now - timedelta(days=retention_days)
    too_old = Click.clicked_at < cutoff

    if dry_run:
        count = await db.scalar(select(func.count()).select_from(Click).where(too_old))
        return PurgeResult(cutoff=cutoff, count=count or 0)

    deleted = 0
    while True:
        batch = select(Click.id).where(too_old).order_by(Click.id).limit(batch_size)
        result = await db.execute(
            delete(Click)
            .where(Click.id.in_(batch.scalar_subquery()))
            .execution_options(synchronize_session=False)
        )
        deleted += result.rowcount
        finished = result.rowcount < batch_size
        if finished and deleted:
            record_owner_cleanup(
                db,
                "clicks.purge",
                target_type="clicks",
                # Reads as "Deleted old clicks from before 2024-12-18" in the activity log.
                target_label=f"from before {cutoff.date().isoformat()}",
                details={
                    "deleted": deleted,
                    "cutoff": cutoff.isoformat(),
                    "retention_days": retention_days,
                },
            )
        await db.commit()
        if finished:
            return PurgeResult(cutoff=cutoff, count=deleted)
