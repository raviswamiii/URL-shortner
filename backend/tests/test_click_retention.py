"""Deleting clicks older than the retention period (`python -m app.cli purge-old-clicks`).

PostgreSQL integration tests (see conftest.py).
"""

from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.cli import _parser, purge_clicks
from app.config import settings
from app.models import AdminActivityLog, Click, Link
from app.tracking.retention import purge_old_clicks

NOW = datetime(2026, 12, 18, 12, 0, tzinfo=UTC)
RETENTION_DAYS = 730
CUTOFF = NOW - timedelta(days=RETENTION_DAYS)


async def _link(session: AsyncSession) -> int:
    link = Link(short_code="retain", original_url="https://example.com/retain")
    session.add(link)
    await session.commit()
    return link.id


async def _add_clicks(session: AsyncSession, link_id: int, *times: datetime) -> None:
    session.add_all(Click(link_id=link_id, clicked_at=at, device_type="desktop") for at in times)
    await session.commit()


async def _remaining(session: AsyncSession) -> list[datetime]:
    return list((await session.scalars(select(Click.clicked_at).order_by(Click.clicked_at))).all())


async def _log_entries(session: AsyncSession) -> list[AdminActivityLog]:
    return list(
        (
            await session.scalars(
                select(AdminActivityLog)
                .where(AdminActivityLog.action == "clicks.purge")
                .order_by(AdminActivityLog.id)
            )
        ).all()
    )


async def test_old_clicks_are_deleted_and_the_rest_kept(pg_session: AsyncSession) -> None:
    link_id = await _link(pg_session)
    just_too_old = CUTOFF - timedelta(microseconds=1)
    await _add_clicks(
        pg_session,
        link_id,
        CUTOFF - timedelta(days=400),
        just_too_old,
        CUTOFF,  # exactly at the cutoff: kept
        NOW - timedelta(days=1),
    )

    result = await purge_old_clicks(pg_session, now=NOW, retention_days=RETENTION_DAYS)

    assert result.cutoff == CUTOFF
    assert result.count == 2
    assert await _remaining(pg_session) == [CUTOFF, NOW - timedelta(days=1)]
    # The link itself is untouched.
    assert await pg_session.get(Link, link_id) is not None

    [entry] = await _log_entries(pg_session)
    assert entry.admin_id is None
    assert entry.admin_role == "cli"
    assert entry.target_type == "clicks"
    assert entry.target_label == f"from before {CUTOFF.date().isoformat()}"
    assert entry.details == {
        "deleted": 2,
        "cutoff": CUTOFF.isoformat(),
        "retention_days": RETENTION_DAYS,
    }


async def test_a_dry_run_counts_without_deleting(pg_session: AsyncSession) -> None:
    link_id = await _link(pg_session)
    await _add_clicks(pg_session, link_id, CUTOFF - timedelta(days=1), NOW)

    result = await purge_old_clicks(
        pg_session, now=NOW, retention_days=RETENTION_DAYS, dry_run=True
    )

    assert result.count == 1
    assert len(await _remaining(pg_session)) == 2
    assert await _log_entries(pg_session) == []


@pytest.mark.parametrize("batch_size", [2, 5])
async def test_batches_delete_everything_and_log_once(
    pg_session: AsyncSession, batch_size: int
) -> None:
    # 5 old clicks: batches of 2 delete 2 + 2 + 1. Batches of 5 divide the count exactly, so
    # one more, empty, batch is needed to finish.
    link_id = await _link(pg_session)
    await _add_clicks(pg_session, link_id, *(CUTOFF - timedelta(days=d) for d in range(1, 6)), NOW)

    result = await purge_old_clicks(
        pg_session, now=NOW, retention_days=RETENTION_DAYS, batch_size=batch_size
    )

    assert result.count == 5
    assert await _remaining(pg_session) == [NOW]
    assert [entry.details["deleted"] for entry in await _log_entries(pg_session)] == [5]


async def test_nothing_to_delete_logs_nothing(pg_session: AsyncSession) -> None:
    link_id = await _link(pg_session)
    await _add_clicks(pg_session, link_id, NOW)

    result = await purge_old_clicks(pg_session, now=NOW, retention_days=RETENTION_DAYS)

    assert result.count == 0
    assert len(await _remaining(pg_session)) == 1
    assert await _log_entries(pg_session) == []


async def test_invalid_settings_are_refused(pg_session: AsyncSession) -> None:
    with pytest.raises(ValueError, match="at least 1 day"):
        await purge_old_clicks(pg_session, now=NOW, retention_days=0)
    with pytest.raises(ValueError, match="batch size"):
        await purge_old_clicks(pg_session, now=NOW, retention_days=1, batch_size=0)


async def test_the_cli_command_uses_the_retention_setting(
    pg_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "click_retention_days", 30)
    link_id = await _link(pg_session)
    now = datetime.now(UTC)
    await _add_clicks(pg_session, link_id, now - timedelta(days=31), now - timedelta(days=29))

    preview = await purge_clicks(pg_session, dry_run=True)
    assert preview.startswith("1 click from before ")
    assert preview.endswith("would be deleted (dry run: nothing changed).")
    assert await pg_session.scalar(select(func.count()).select_from(Click)) == 2

    done = await purge_clicks(pg_session, dry_run=False)
    assert done.startswith("Deleted 1 click from before ")
    assert await pg_session.scalar(select(func.count()).select_from(Click)) == 1


def test_the_cli_parses_every_command() -> None:
    parser = _parser()
    assert parser.parse_args(["purge-old-clicks"]).dry_run is False
    assert parser.parse_args(["purge-old-clicks", "--dry-run"]).dry_run is True
    assert parser.parse_args(["grant-super-admin", "a@example.com"]).email == "a@example.com"
    with pytest.raises(SystemExit):
        parser.parse_args(["purge-old-clicks", "extra"])
    with pytest.raises(SystemExit):
        parser.parse_args(["grant-super-admin"])
