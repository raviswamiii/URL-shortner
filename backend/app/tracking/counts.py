"""Total clicks per link, for the page of links an API answer returns."""

from collections.abc import Collection

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Click


async def click_counts(db: AsyncSession, link_ids: Collection[int]) -> dict[int, int]:
    """One grouped COUNT over at most a page of links (uses ix_clicks_link_id_clicked_at).

    Links without clicks are missing from the result; read it with `.get(link_id, 0)`.
    """
    if not link_ids:
        return {}
    rows = await db.execute(
        select(Click.link_id, func.count())
        .where(Click.link_id.in_(list(link_ids)))
        .group_by(Click.link_id)
    )
    return {link_id: count for link_id, count in rows.all()}
