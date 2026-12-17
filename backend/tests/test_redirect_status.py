"""Redirect precedence: deleted, disabled, owner unavailable, expired, active (ADR-014)."""

from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Link, User
from app.shortener import effective_link_status, link_status
from tests.conftest import ClientFactory, sign_up

NOW = datetime(2026, 12, 17, 12, 0, tzinfo=UTC)
PAST = NOW - timedelta(days=1)
FUTURE = NOW + timedelta(days=1)


def _link(**fields: datetime | None) -> Link:
    return Link(
        short_code="x",
        original_url="https://example.com",
        deleted_at=fields.get("deleted"),
        disabled_at=fields.get("disabled"),
        expires_at=fields.get("expires"),
    )


def _owner(*, blocked: bool = False, deleted: bool = False) -> User:
    return User(
        name="Owner",
        email="owner@example.com",
        password_hash="x",
        blocked_at=PAST if blocked else None,
        deleted_at=PAST if deleted else None,
    )


@pytest.mark.parametrize(
    ("link", "owner", "expected"),
    [
        (_link(), _owner(), "active"),
        (_link(expires=FUTURE), _owner(), "active"),
        (_link(), None, "active"),
        (_link(expires=PAST), _owner(), "expired"),
        (_link(expires=PAST), None, "expired"),
        (_link(), _owner(blocked=True), "owner_unavailable"),
        (_link(), _owner(deleted=True), "owner_unavailable"),
        # Owner state beats expiry.
        (_link(expires=PAST), _owner(blocked=True), "owner_unavailable"),
        # Moderation beats owner state and expiry.
        (_link(disabled=PAST, expires=PAST), _owner(blocked=True), "disabled"),
        # Deletion beats everything.
        (_link(deleted=PAST, disabled=PAST, expires=PAST), _owner(deleted=True), "deleted"),
    ],
)
def test_effective_status_precedence(link: Link, owner: User | None, expected: str) -> None:
    assert effective_link_status(link, owner, NOW) == expected


def test_own_status_ignores_the_owner() -> None:
    assert link_status(_link(expires=PAST), NOW) == "expired"
    assert link_status(_link(disabled=PAST, expires=PAST), NOW) == "disabled"
    assert link_status(_link(deleted=PAST, disabled=PAST), NOW) == "deleted"


HTML = {"Accept": "text/html"}


async def test_visitors_see_the_reason_a_link_stopped(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    uma, uma_id = await sign_up(api_client, "uma")
    visitor = await api_client()
    codes = {}
    for name in ["live", "gone", "banned", "old", "both"]:
        res = await uma.post(
            "/api/v1/links", json={"url": f"https://example.com/{name}", "alias": f"{name}-x"}
        )
        codes[name] = res.json()["id"]

    async def set_link(name: str, **fields: datetime) -> None:
        link = await pg_session.get(Link, codes[name])
        assert link is not None
        for field, value in fields.items():
            setattr(link, field, value)
        await pg_session.commit()

    now = datetime.now(UTC)
    await set_link("gone", deleted_at=now, disabled_at=now)
    await set_link("banned", disabled_at=now)
    await set_link("old", expires_at=now - timedelta(hours=1))
    await set_link("both", disabled_at=now, expires_at=now - timedelta(hours=1))

    expectations = {
        "live": (302, None),
        "gone": (410, "This short link was deleted"),
        "banned": (410, "This short link has been disabled"),
        "old": (410, "This short link has expired"),
        "both": (410, "This short link has been disabled"),
    }
    for name, (status_code, title) in expectations.items():
        res = await visitor.get(f"/{name}-x", follow_redirects=False)
        assert res.status_code == status_code, name
        if title:
            assert res.json()["detail"] == f"{title}."
            page = await visitor.get(f"/{name}-x", headers=HTML)
            assert page.status_code == 410
            assert title in page.text.replace("&#x27;", "'")

    # Blocking the owner stops the live link and takes precedence over expiry.
    owner = await pg_session.get(User, uma_id)
    assert owner is not None
    owner.blocked_at = now
    await pg_session.commit()
    for name in ["live", "old"]:
        res = await visitor.get(f"/{name}-x", follow_redirects=False)
        assert res.status_code == 410
        assert res.json()["detail"] == "This short link is unavailable."
    # Disabled and deleted keep their own reason.
    banned = await visitor.get("/banned-x", follow_redirects=False)
    assert banned.json()["detail"] == "This short link has been disabled."

    owner.blocked_at = None
    owner.deleted_at = now
    await pg_session.commit()
    deleted_owner = await visitor.get("/live-x", follow_redirects=False)
    assert deleted_owner.json()["detail"] == "This short link is unavailable."


async def test_anonymous_links_have_no_owner_check(api_client: ClientFactory) -> None:
    visitor = await api_client()
    link = (await visitor.post("/api/v1/links", json={"url": "https://example.com/a"})).json()
    assert link["user_id"] is None
    res = await visitor.get(f"/{link['short_code']}", follow_redirects=False)
    assert res.status_code == 302
