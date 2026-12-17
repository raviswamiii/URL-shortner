"""Phase 4 link management against real PostgreSQL (see conftest.py; skipped without a test DB)."""

from datetime import UTC, datetime, timedelta
from typing import Any

from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Link
from tests.conftest import ClientFactory

HTML_ACCEPT = {"Accept": "text/html,application/xhtml+xml,*/*;q=0.8"}


def _in_days(days: float) -> str:
    return (datetime.now(UTC) + timedelta(days=days)).isoformat()


async def _signed_in(api_client: ClientFactory, name: str) -> AsyncClient:
    client = await api_client()
    res = await client.post(
        "/api/v1/auth/register",
        json={
            "name": name.title(),
            "email": f"{name}@example.com",
            "password": "password123",
            "terms_accepted": True,
        },
    )
    assert res.status_code == 201, res.text
    client.headers["X-CSRF-Token"] = res.json()["csrf_token"]
    return client


async def _create(client: AsyncClient, url: str, **fields: Any) -> dict[str, Any]:
    res = await client.post("/api/v1/links", json={"url": url, **fields})
    assert res.status_code == 201, res.text
    return res.json()


async def _expire_now(session: AsyncSession, link_id: int) -> None:
    """Simulate time passing: move a link's expiry into the past directly in the database."""
    link = await session.get(Link, link_id)
    assert link is not None
    link.expires_at = datetime.now(UTC) - timedelta(hours=1)
    await session.commit()


async def test_create_link_with_alias_tags_and_expiry(api_client: ClientFactory) -> None:
    ana = await _signed_in(api_client, "ana")
    expires = datetime.now(UTC) + timedelta(days=7)

    link = await _create(
        ana,
        "https://example.com/spring",
        alias="Spring-Sale",
        tags=["Marketing", " marketing ", "Q2   launch"],
        expires_at=expires.isoformat(),
    )
    assert link["short_code"] == "Spring-Sale"
    assert link["short_url"].endswith("/Spring-Sale")
    assert link["tags"] == ["marketing", "q2 launch"]
    assert link["status"] == "active"
    assert abs(datetime.fromisoformat(link["expires_at"]) - expires) < timedelta(seconds=1)

    duplicate = await ana.post(
        "/api/v1/links", json={"url": "https://example.com/x", "alias": "Spring-Sale"}
    )
    assert duplicate.status_code == 409

    # Aliases are case-sensitive, like generated codes.
    await _create(ana, "https://example.com/lower", alias="spring-sale")

    redirect = await ana.get("/Spring-Sale", follow_redirects=False)
    assert redirect.status_code == 302
    assert redirect.headers["location"] == "https://example.com/spring"
    assert redirect.headers["cache-control"] == "no-store"

    for bad_alias in ["ab", "has space", "-starts-with-hyphen", "API", "x" * 51]:
        res = await ana.post(
            "/api/v1/links", json={"url": "https://example.com/y", "alias": bad_alias}
        )
        assert res.status_code == 422, bad_alias


async def test_aliases_tags_and_expiry_need_an_account(api_client: ClientFactory) -> None:
    anonymous = await api_client()
    url = "https://example.com/anon"
    for extra in ({"alias": "anon-alias"}, {"tags": ["x"]}, {"expires_at": _in_days(3)}):
        res = await anonymous.post("/api/v1/links", json={"url": url, **extra})
        assert res.status_code == 401, extra

    plain = await _create(anonymous, url)
    assert plain["tags"] == []
    assert plain["expires_at"] is None
    assert plain["user_id"] is None


async def test_alias_availability(api_client: ClientFactory) -> None:
    ana = await _signed_in(api_client, "ana")
    await _create(ana, "https://example.com/t", alias="taken-one")

    async def check(alias: str) -> dict[str, Any]:
        res = await ana.get("/api/v1/links/availability", params={"alias": alias})
        assert res.status_code == 200
        return res.json()

    assert (await check("taken-one"))["available"] is False
    assert "taken" in (await check("taken-one"))["reason"]
    assert (await check("free-one")) == {"alias": "free-one", "available": True, "reason": None}
    assert (await check("a"))["available"] is False
    assert "reserved" in (await check("docs"))["reason"]

    anonymous = await api_client()
    res = await anonymous.get("/api/v1/links/availability", params={"alias": "free-one"})
    assert res.status_code == 401


async def test_account_default_expiry_and_per_link_override(api_client: ClientFactory) -> None:
    ana = await _signed_in(api_client, "ana")

    saved = await ana.patch("/api/v1/account/preferences", json={"default_expiry_days": 90})
    assert saved.status_code == 200
    assert saved.json()["default_expiry_days"] == 90
    me = await ana.get("/api/v1/auth/me")
    assert me.json()["user"]["default_expiry_days"] == 90

    defaulted = await _create(ana, "https://example.com/default")
    expected = datetime.now(UTC) + timedelta(days=90)
    assert abs(datetime.fromisoformat(defaulted["expires_at"]) - expected) < timedelta(minutes=1)

    never = await _create(ana, "https://example.com/never", expires_at=None)
    assert never["expires_at"] is None

    past = await ana.post(
        "/api/v1/links", json={"url": "https://example.com/p", "expires_at": _in_days(-1)}
    )
    assert past.status_code == 422

    for invalid in (0, 3651):
        res = await ana.patch("/api/v1/account/preferences", json={"default_expiry_days": invalid})
        assert res.status_code == 422

    no_csrf = await ana.patch(
        "/api/v1/account/preferences",
        json={"default_expiry_days": None},
        headers={"X-CSRF-Token": "wrong"},
    )
    assert no_csrf.status_code == 403

    cleared = await ana.patch("/api/v1/account/preferences", json={"default_expiry_days": None})
    assert cleared.json()["default_expiry_days"] is None


async def test_list_search_filter_sort_and_paging(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    ana = await _signed_in(api_client, "ana")
    bob = await _signed_in(api_client, "bob")

    await _create(ana, "https://shop.example.com/spring", alias="spring-sale", tags=["marketing"])
    await _create(ana, "https://docs.example.org/start", alias="docs-start", tags=["docs"])
    await _create(
        ana, "https://example.com/deal?off=50%", alias="half-off", tags=["marketing", "promo"]
    )
    expired = await _create(
        ana, "https://example.com/old", alias="old-promo", expires_at=_in_days(1)
    )
    gone = await _create(ana, "https://example.com/gone", alias="gone-link", tags=["archived"])
    await _create(bob, "https://example.com/bob", alias="bob-link", tags=["marketing"])

    await _expire_now(pg_session, expired["id"])
    assert (await ana.delete(f"/api/v1/links/{gone['id']}")).status_code == 204

    async def codes(**params: Any) -> tuple[list[str], int]:
        res = await ana.get("/api/v1/links", params=params)
        assert res.status_code == 200, res.text
        body = res.json()
        return [item["short_code"] for item in body["items"]], body["total"]

    # Newest first by default; deleted links and other users' links never appear.
    assert await codes() == (["old-promo", "half-off", "docs-start", "spring-sale"], 4)
    assert await codes(sort="oldest") == (["spring-sale", "docs-start", "half-off", "old-promo"], 4)
    assert (await codes(sort="alias"))[0] == ["docs-start", "half-off", "old-promo", "spring-sale"]
    assert (await codes(sort="expiring"))[0][0] == "old-promo"

    assert await codes(q="SPRING") == (["spring-sale"], 1)
    assert await codes(q="docs.example") == (["docs-start"], 1)
    # "%" is matched literally, not as a wildcard.
    assert await codes(q="%") == (["half-off"], 1)

    assert await codes(tag="Marketing") == (["half-off", "spring-sale"], 2)
    assert await codes(status="expired") == (["old-promo"], 1)
    assert (await codes(status="active"))[1] == 3

    assert await codes(sort="oldest", page=2, page_size=2) == (["half-off", "old-promo"], 4)
    assert await codes(page=3, page_size=2) == ([], 4)

    listing = await ana.get("/api/v1/links", params={"status": "expired"})
    assert listing.json()["items"][0]["status"] == "expired"

    assert (await ana.get("/api/v1/links", params={"sort": "random"})).status_code == 422
    assert (await ana.get("/api/v1/links", params={"page_size": 101})).status_code == 422

    tags = await ana.get("/api/v1/tags")
    assert tags.json() == ["docs", "marketing", "promo"]
    assert (await bob.get("/api/v1/tags")).json() == ["marketing"]


async def test_update_link_destination_alias_tags_and_expiry(api_client: ClientFactory) -> None:
    ana = await _signed_in(api_client, "ana")
    bob = await _signed_in(api_client, "bob")
    link = await _create(ana, "https://example.com/a", alias="first-name", tags=["one"])
    await _create(ana, "https://example.com/b", alias="second-name")
    path = f"/api/v1/links/{link['id']}"

    res = await ana.patch(
        path,
        json={
            "url": "https://example.com/new",
            "alias": "renamed",
            "tags": ["Two", "two"],
            "expires_at": _in_days(30),
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["url"] == "https://example.com/new"
    assert body["short_code"] == "renamed"
    assert body["tags"] == ["two"]
    assert body["expires_at"] is not None
    assert body["updated_at"] is not None

    # Renaming frees the old alias: the old short URL stops working.
    assert (await ana.get("/first-name", follow_redirects=False)).status_code == 404
    moved = await ana.get("/renamed", follow_redirects=False)
    assert moved.headers["location"] == "https://example.com/new"

    cleared = await ana.patch(path, json={"expires_at": None})
    assert cleared.json()["expires_at"] is None

    assert (await ana.patch(path, json={"alias": "second-name"})).status_code == 409
    assert (await ana.get(path)).json()["short_code"] == "renamed"

    for invalid in ({"alias": None}, {"url": None}, {"tags": [f"t{i}" for i in range(11)]}):
        assert (await ana.patch(path, json=invalid)).status_code == 422, invalid
    assert (await ana.patch(path, json={"expires_at": _in_days(-1)})).status_code == 422

    wrong_csrf = await ana.patch(path, json={"tags": []}, headers={"X-CSRF-Token": "wrong"})
    assert wrong_csrf.status_code == 403

    assert (await bob.patch(path, json={"tags": ["mine"]})).status_code == 404
    assert (await bob.delete(path)).status_code == 404


async def test_deleted_link_answers_410_and_keeps_its_alias(api_client: ClientFactory) -> None:
    ana = await _signed_in(api_client, "ana")
    link = await _create(ana, "https://example.com/bye", alias="to-delete")
    path = f"/api/v1/links/{link['id']}"

    assert (await ana.delete(path, headers={"X-CSRF-Token": "wrong"})).status_code == 403
    assert (await ana.delete(path)).status_code == 204
    assert (await ana.get(path)).status_code == 404
    assert (await ana.delete(path)).status_code == 404

    api_view = await ana.get("/to-delete", follow_redirects=False)
    assert api_view.status_code == 410
    assert api_view.json()["detail"] == "This short link was deleted."

    page = await ana.get("/to-delete", headers=HTML_ACCEPT, follow_redirects=False)
    assert page.status_code == 410
    assert "This short link was deleted" in page.text

    # The alias stays reserved so nobody can take over an old shared link.
    availability = await ana.get("/api/v1/links/availability", params={"alias": "to-delete"})
    assert availability.json()["available"] is False
    reuse = await ana.post(
        "/api/v1/links", json={"url": "https://example.com/new", "alias": "to-delete"}
    )
    assert reuse.status_code == 409


async def test_expired_link_answers_410_until_its_owner_extends_it(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    ana = await _signed_in(api_client, "ana")
    link = await _create(ana, "https://example.com/soon", alias="soon-gone", expires_at=_in_days(1))
    await _expire_now(pg_session, link["id"])

    page = await ana.get("/soon-gone", headers=HTML_ACCEPT, follow_redirects=False)
    assert page.status_code == 410
    assert "This short link has expired" in page.text

    revived = await ana.patch(f"/api/v1/links/{link['id']}", json={"expires_at": None})
    assert revived.json()["status"] == "active"
    assert (await ana.get("/soon-gone", follow_redirects=False)).status_code == 302


async def test_summary_counts_active_expired_and_expiring_soon(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    sam = await _signed_in(api_client, "sam")
    empty = await sam.get("/api/v1/links/summary")
    assert empty.status_code == 200
    assert empty.json() == {
        "total": 0,
        "active": 0,
        "expired": 0,
        "expiring_soon": 0,
        "disabled": 0,
    }

    await _create(sam, "https://example.com/forever")
    await _create(sam, "https://example.com/soon", expires_at=_in_days(3))
    await _create(sam, "https://example.com/later", expires_at=_in_days(30))
    expired = await _create(sam, "https://example.com/old", expires_at=_in_days(1))
    await _expire_now(pg_session, expired["id"])
    deleted = await _create(sam, "https://example.com/gone")
    assert (await sam.delete(f"/api/v1/links/{deleted['id']}")).status_code == 204

    # Another user's links never count.
    olga = await _signed_in(api_client, "olga")
    await _create(olga, "https://example.com/not-sams")

    summary = await sam.get("/api/v1/links/summary")
    assert summary.json() == {
        "total": 4,
        "active": 3,
        "expired": 1,
        "expiring_soon": 1,
        "disabled": 0,
    }

    # The "expiring" list filter shows exactly the links the summary counts as expiring soon.
    expiring = await sam.get("/api/v1/links", params={"status": "expiring"})
    assert [item["url"] for item in expiring.json()["items"]] == ["https://example.com/soon"]

    anonymous = await (await api_client()).get("/api/v1/links/summary")
    assert anonymous.status_code == 401
