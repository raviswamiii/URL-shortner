"""Branded domains: API, ownership checks, routing by Host, removal, certificate check (ADR-018).

DNS is never asked: each test installs a fake TXT lookup (the autouse guard in conftest refuses
real lookups).
"""

import re

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.domains import dns_check
from app.domains.routes import (
    ALREADY_YOURS,
    MAX_DOMAINS_PER_ACCOUNT,
    RECORD_NOT_FOUND,
    REDIRECT_LOOP,
    TAKEN_ELSEWHERE,
    domain_check_rate_limiter,
)
from app.models import Click, Domain, Link
from tests.conftest import ClientFactory, sign_up

BRAND = "go.brand-one.com"
OTHER_BRAND = "links.brand-two.com"


def _install_dns(monkeypatch: pytest.MonkeyPatch, records: dict[str, list[str]]) -> list[str]:
    """Fake TXT lookup answering from `records`; returns the list of names it was asked for."""
    asked: list[str] = []

    async def lookup(name: str) -> list[str]:
        asked.append(name)
        return records.get(name, [])

    monkeypatch.setattr(dns_check, "lookup_txt", lookup)
    return asked


async def _add(client: AsyncClient, hostname: str = BRAND) -> dict:
    res = await client.post("/api/v1/domains", json={"hostname": hostname})
    assert res.status_code == 201, res.text
    return res.json()


async def _verify(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch, domain: dict, value: str | None = None
):
    record = domain["verification_record"]
    _install_dns(monkeypatch, {record["name"]: [value or record["value"]]})
    return await client.post(f"/api/v1/domains/{domain['id']}/verify")


async def _connect(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch, hostname: str = BRAND
) -> dict:
    domain = await _add(client, hostname)
    res = await _verify(client, monkeypatch, domain)
    assert res.status_code == 200, res.text
    assert res.json()["status"] == "verified"
    return res.json()


async def _create_link(client: AsyncClient, url: str, alias: str, domain_id: int | None = None):
    body: dict = {"url": url, "alias": alias}
    if domain_id is not None:
        body["domain_id"] = domain_id
    return await client.post("/api/v1/links?require_auth=true", json=body)


async def _visit(client: AsyncClient, code: str, host: str | None = None):
    headers = {"Host": host} if host else {}
    return await client.get(f"/{code}", headers=headers, follow_redirects=False)


# --- Adding and listing -------------------------------------------------------------------------


async def test_added_domain_is_pending_with_both_dns_records(api_client: ClientFactory) -> None:
    ana, _ = await sign_up(api_client, "ana")
    domain = await _add(ana, "  HTTPS://Go.Brand-One.com/ ")

    assert domain["hostname"] == BRAND
    assert domain["status"] == "pending"
    assert domain["verified_at"] is None and domain["link_count"] == 0
    txt = domain["verification_record"]
    assert txt["type"] == "TXT" and txt["name"] == f"_shrto9-verify.{BRAND}"
    assert re.fullmatch(r"shrto9-verify=[0-9a-f]{32}", txt["value"])
    assert domain["routing_record"] == {
        "type": "CNAME",
        "name": BRAND,
        "value": settings.normalized_branded_domain_target,
    }

    listed = (await ana.get("/api/v1/domains")).json()
    assert listed["limit"] == MAX_DOMAINS_PER_ACCOUNT
    assert [item["id"] for item in listed["items"]] == [domain["id"]]


async def test_each_domain_gets_its_own_token(api_client: ClientFactory) -> None:
    ana, _ = await sign_up(api_client, "ana")
    first = await _add(ana, BRAND)
    second = await _add(ana, OTHER_BRAND)
    assert first["verification_record"]["value"] != second["verification_record"]["value"]


@pytest.mark.parametrize(
    ("hostname", "fragment"),
    [
        ("brand", "full domain"),
        ("go.brand.com/path", "without a path"),
        ("10.0.0.1", "valid domain"),
        ("intranet.local", "private networks"),
        ("go.localhost", "private networks"),
        ("localhost", "full domain"),
        ("-bad.brand.com", "hyphen"),
    ],
)
async def test_invalid_domains_are_refused(
    api_client: ClientFactory, hostname: str, fragment: str
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    res = await ana.post("/api/v1/domains", json={"hostname": hostname})
    assert res.status_code == 422
    assert fragment in res.text


async def test_the_apps_own_hosts_are_refused(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "short_base_url", "https://shrto9.com")
    ana, _ = await sign_up(api_client, "ana")
    for hostname in ("shrto9.com", "evil.shrto9.com"):
        res = await ana.post("/api/v1/domains", json={"hostname": hostname})
        assert res.status_code == 422
        assert "belongs to SHRTO9" in res.text


async def test_domain_routes_need_a_signed_in_owner_and_csrf(api_client: ClientFactory) -> None:
    visitor = await api_client()
    assert (await visitor.get("/api/v1/domains")).status_code == 401
    assert (await visitor.post("/api/v1/domains", json={"hostname": BRAND})).status_code == 401

    ana, _ = await sign_up(api_client, "ana")
    token = ana.headers.pop("X-CSRF-Token")
    assert (await ana.post("/api/v1/domains", json={"hostname": BRAND})).status_code == 403
    ana.headers["X-CSRF-Token"] = token


async def test_duplicates_in_one_account_are_refused(api_client: ClientFactory) -> None:
    ana, _ = await sign_up(api_client, "ana")
    await _add(ana, BRAND)
    res = await ana.post("/api/v1/domains", json={"hostname": "Go.Brand-One.com."})
    assert res.status_code == 409
    assert res.json()["detail"] == ALREADY_YOURS


async def test_pending_claims_never_block_the_real_owner(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    squatter, _ = await sign_up(api_client, "sam")
    owner, _ = await sign_up(api_client, "olga")
    late, _ = await sign_up(api_client, "lee")

    squatted = await _add(squatter, BRAND)
    await _connect(owner, monkeypatch, BRAND)  # verified first: the owner wins

    # The squatter can't verify it, even with a record holding their own token.
    res = await _verify(squatter, monkeypatch, squatted)
    assert res.status_code == 409 and res.json()["detail"] == TAKEN_ELSEWHERE
    # Nobody else can add it while it is connected.
    res = await late.post("/api/v1/domains", json={"hostname": BRAND})
    assert res.status_code == 409 and res.json()["detail"] == TAKEN_ELSEWHERE


async def test_the_domain_limit_counts_pending_domains(api_client: ClientFactory) -> None:
    ana, _ = await sign_up(api_client, "ana")
    added = [await _add(ana, f"go{i}.brand-one.com") for i in range(MAX_DOMAINS_PER_ACCOUNT)]

    res = await ana.post("/api/v1/domains", json={"hostname": "extra.brand-one.com"})
    assert res.status_code == 409
    assert f"up to {MAX_DOMAINS_PER_ACCOUNT} domains" in res.json()["detail"]

    assert (await ana.delete(f"/api/v1/domains/{added[0]['id']}")).status_code == 204
    await _add(ana, "extra.brand-one.com")


async def test_another_users_domain_answers_404(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    ben, _ = await sign_up(api_client, "ben")
    domain = await _add(ana)
    _install_dns(monkeypatch, {})

    assert (await ben.post(f"/api/v1/domains/{domain['id']}/verify")).status_code == 404
    assert (await ben.delete(f"/api/v1/domains/{domain['id']}")).status_code == 404
    assert (await ben.get("/api/v1/domains")).json()["items"] == []
    assert (await ana.post("/api/v1/domains/999999999/verify")).status_code == 404


# --- Verification -------------------------------------------------------------------------------


async def test_verification_needs_the_exact_token(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    domain = await _add(ana)

    res = await _verify(ana, monkeypatch, domain, value="shrto9-verify=not-the-token")
    body = res.json()
    assert res.status_code == 200 and body["status"] == "pending"
    assert body["last_check_error"] == RECORD_NOT_FOUND
    assert body["last_checked_at"] is not None

    _install_dns(monkeypatch, {})
    body = (await ana.post(f"/api/v1/domains/{domain['id']}/verify")).json()
    assert body["status"] == "pending" and body["last_check_error"] == RECORD_NOT_FOUND

    record = domain["verification_record"]
    asked = _install_dns(monkeypatch, {record["name"]: ["v=spf1 -all", f" {record['value']} "]})
    body = (await ana.post(f"/api/v1/domains/{domain['id']}/verify")).json()
    assert asked == [f"_shrto9-verify.{BRAND}"]
    assert body["status"] == "verified" and body["last_check_error"] is None
    assert body["verified_at"] is not None


async def test_unreachable_dns_keeps_the_domain_pending(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    domain = await _add(ana)

    async def unreachable(name: str) -> list[str]:
        raise dns_check.DnsLookupError(dns_check.UNREACHABLE_MESSAGE)

    monkeypatch.setattr(dns_check, "lookup_txt", unreachable)
    body = (await ana.post(f"/api/v1/domains/{domain['id']}/verify")).json()
    assert body["status"] == "pending"
    assert body["last_check_error"] == dns_check.UNREACHABLE_MESSAGE


async def test_a_verified_domain_is_not_checked_again(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    domain = await _connect(ana, monkeypatch)
    asked = _install_dns(monkeypatch, {})
    res = await ana.post(f"/api/v1/domains/{domain['id']}/verify")
    assert res.status_code == 200 and res.json()["status"] == "verified"
    assert asked == []


async def test_verification_is_rate_limited_per_account(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    ben, _ = await sign_up(api_client, "ben")
    domain = await _add(ana)
    ben_domain = await _add(ben, OTHER_BRAND)
    _install_dns(monkeypatch, {})

    for _ in range(settings.domain_verify_rate_limit_per_minute):
        assert (await ana.post(f"/api/v1/domains/{domain['id']}/verify")).status_code == 200
    limited = await ana.post(f"/api/v1/domains/{domain['id']}/verify")
    assert limited.status_code == 429 and "Retry-After" in limited.headers
    # Another account has its own budget.
    assert (await ben.post(f"/api/v1/domains/{ben_domain['id']}/verify")).status_code == 200


# --- Links on branded domains -------------------------------------------------------------------


async def test_links_on_a_verified_domain_use_its_host(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    domain = await _connect(ana, monkeypatch)

    res = await _create_link(ana, "https://brand-one.com/launch", "launch", domain["id"])
    assert res.status_code == 201, res.text
    link = res.json()
    assert link["short_url"] == f"https://{BRAND}/launch"
    assert link["domain_id"] == domain["id"]

    # Lists, single answers and edits keep the branded URL.
    listed = (await ana.get("/api/v1/links")).json()["items"]
    assert listed[0]["short_url"] == f"https://{BRAND}/launch"
    assert (await ana.get(f"/api/v1/links/{link['id']}")).json()["short_url"] == link["short_url"]
    edited = await ana.patch(f"/api/v1/links/{link['id']}", json={"alias": "launch-2"})
    assert edited.json()["short_url"] == f"https://{BRAND}/launch-2"

    domains = (await ana.get("/api/v1/domains")).json()["items"]
    assert domains[0]["link_count"] == 1


async def test_codes_are_unique_per_domain(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    ben, _ = await sign_up(api_client, "ben")
    one = await _connect(ana, monkeypatch, BRAND)
    two = await _connect(ben, monkeypatch, OTHER_BRAND)

    assert (await _create_link(ana, "https://a.example.com/", "launch")).status_code == 201
    assert (
        await _create_link(ana, "https://b.example.com/", "launch", one["id"])
    ).status_code == 201
    assert (
        await _create_link(ben, "https://c.example.com/", "launch", two["id"])
    ).status_code == 201

    again = await _create_link(ana, "https://d.example.com/", "launch", one["id"])
    assert again.status_code == 409
    # The default domain keeps its own uniqueness, as before.
    assert (await _create_link(ben, "https://e.example.com/", "launch")).status_code == 409


async def test_alias_availability_is_per_domain(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    domain = await _connect(ana, monkeypatch)
    await _create_link(ana, "https://a.example.com/", "spring")

    default = (await ana.get("/api/v1/links/availability?alias=spring")).json()
    branded = (
        await ana.get(f"/api/v1/links/availability?alias=spring&domain_id={domain['id']}")
    ).json()
    assert default["available"] is False
    assert branded["available"] is True


async def test_only_your_verified_domains_take_links(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    ben, _ = await sign_up(api_client, "ben")
    pending = await _add(ana, OTHER_BRAND)
    bens = await _connect(ben, monkeypatch, BRAND)

    for domain_id in (pending["id"], bens["id"], 999999999):
        res = await _create_link(ana, "https://a.example.com/", "nope", domain_id)
        assert res.status_code == 422
        assert res.json()["detail"] == "Choose one of your verified domains."
        availability = await ana.get(f"/api/v1/links/availability?alias=x1y&domain_id={domain_id}")
        assert availability.status_code == 422

    visitor = await api_client()
    res = await visitor.post(
        "/api/v1/links", json={"url": "https://a.example.com/", "domain_id": bens["id"]}
    )
    assert res.status_code == 401


# --- Routing by Host ----------------------------------------------------------------------------


async def test_each_host_serves_only_its_own_links(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch, pg_session: AsyncSession
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    domain = await _connect(ana, monkeypatch)
    await _create_link(ana, "https://default.example.com/", "launch")
    branded = (
        await _create_link(ana, "https://branded.example.com/", "launch", domain["id"])
    ).json()
    await _create_link(ana, "https://only-default.example.com/", "plain")

    # Default hosts (and local addresses) serve default links.
    for host in (None, "localhost", "127.0.0.1:8000", "[::1]:8000"):
        res = await _visit(ana, "launch", host)
        assert res.status_code == 302, host
        assert res.headers["location"] == "https://default.example.com/"

    # The branded host serves its own link, whatever the case, port or trailing dot.
    for host in (BRAND, "GO.Brand-One.com:443", f"{BRAND}."):
        res = await _visit(ana, "launch", host)
        assert res.status_code == 302, host
        assert res.headers["location"] == "https://branded.example.com/"

    # A default-only code isn't on the branded domain.
    assert (await _visit(ana, "plain", BRAND)).status_code == 404

    clicks = await pg_session.scalar(
        select(func.count()).select_from(Click).where(Click.link_id == branded["id"])
    )
    assert clicks == 3


async def test_unknown_and_unverified_hosts_answer_404(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    await _create_link(ana, "https://default.example.com/", "launch")
    await _add(ana, OTHER_BRAND)  # pending: serves nothing

    for host in ("evil.example-attacker.com", OTHER_BRAND, "bad host", "[zz]"):
        res = await _visit(ana, "launch", host)
        assert res.status_code == 404, host
    html = await ana.get(
        "/launch", headers={"Host": "evil.example-attacker.com", "Accept": "text/html"}
    )
    assert html.status_code == 404 and "This short link doesn't exist" in html.text


async def test_default_links_work_exactly_as_before(api_client: ClientFactory) -> None:
    ana, _ = await sign_up(api_client, "ana")
    link = (await _create_link(ana, "https://example.com/before", "before")).json()
    assert link["short_url"] == f"{settings.normalized_short_base_url}/before"
    assert link["domain_id"] is None
    res = await _visit(ana, "before")
    assert res.status_code == 302 and res.headers["location"] == "https://example.com/before"


async def test_analytics_and_admin_show_the_branded_url(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch, pg_session: AsyncSession
) -> None:
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    ana, ana_id = await sign_up(api_client, "ana")
    domain = await _connect(ana, monkeypatch)
    await _create_link(ana, "https://branded.example.com/", "launch", domain["id"])
    await _visit(ana, "launch", BRAND)

    top = (await ana.get("/api/v1/analytics")).json()["top_links"]
    assert [item["short_url"] for item in top] == [f"https://{BRAND}/launch"]
    admin_links = (await admin.get(f"/api/v1/admin/links?owner_id={ana_id}")).json()["items"]
    assert [item["short_url"] for item in admin_links] == [f"https://{BRAND}/launch"]


# --- Removal ------------------------------------------------------------------------------------


async def test_removing_a_domain_stops_its_links_and_keeps_clicks(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch, pg_session: AsyncSession
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    domain = await _connect(ana, monkeypatch)
    link = (await _create_link(ana, "https://branded.example.com/", "launch", domain["id"])).json()
    default = (await _create_link(ana, "https://default.example.com/", "keep")).json()
    await _visit(ana, "launch", BRAND)

    assert (await ana.delete(f"/api/v1/domains/{domain['id']}")).status_code == 204
    assert (await ana.delete(f"/api/v1/domains/{domain['id']}")).status_code == 404

    assert (await ana.get("/api/v1/domains")).json()["items"] == []
    assert (await _visit(ana, "launch", BRAND)).status_code == 404
    assert (await ana.get(f"/api/v1/links/{link['id']}")).status_code == 404
    listed = [item["id"] for item in (await ana.get("/api/v1/links")).json()["items"]]
    assert listed == [default["id"]]
    assert (await _visit(ana, "keep")).status_code == 302

    stored = await pg_session.get(Link, link["id"])
    assert stored is not None and stored.deleted_at is not None
    clicks = await pg_session.scalar(
        select(func.count()).select_from(Click).where(Click.link_id == link["id"])
    )
    assert clicks == 1


async def test_adding_a_removed_domain_again_never_restores_its_links(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    first = await _connect(ana, monkeypatch)
    old = (await _create_link(ana, "https://old.example.com/", "launch", first["id"])).json()
    await ana.delete(f"/api/v1/domains/{first['id']}")

    again = await _add(ana, BRAND)
    assert again["id"] != first["id"] and again["status"] == "pending"
    assert again["verification_record"]["value"] != first["verification_record"]["value"]
    assert again["link_count"] == 0
    # The old token no longer verifies anything.
    stale = await _verify(ana, monkeypatch, again, value=first["verification_record"]["value"])
    assert stale.json()["status"] == "pending"

    again = (await _verify(ana, monkeypatch, again)).json()
    assert again["status"] == "verified"
    assert (await _visit(ana, "launch", BRAND)).status_code == 404
    assert (await ana.get(f"/api/v1/links/{old['id']}")).status_code == 404
    # The code is free on the new domain.
    fresh = await _create_link(ana, "https://new.example.com/", "launch", again["id"])
    assert fresh.status_code == 201
    res = await _visit(ana, "launch", BRAND)
    assert res.headers["location"] == "https://new.example.com/"


async def test_a_removed_domain_can_be_connected_by_someone_else(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    ben, _ = await sign_up(api_client, "ben")
    domain = await _connect(ana, monkeypatch)
    await _create_link(ana, "https://ana.example.com/", "launch", domain["id"])
    await ana.delete(f"/api/v1/domains/{domain['id']}")

    bens = await _connect(ben, monkeypatch)
    await _create_link(ben, "https://ben.example.com/", "launch", bens["id"])
    res = await _visit(ben, "launch", BRAND)
    assert res.headers["location"] == "https://ben.example.com/"


async def test_deleting_an_account_releases_its_domains(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch, pg_session: AsyncSession
) -> None:
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    ana, ana_id = await sign_up(api_client, "ana")
    ben, _ = await sign_up(api_client, "ben")
    await _connect(ana, monkeypatch)

    res = await admin.request(
        "DELETE", f"/api/v1/admin/users/{ana_id}", json={"confirm_email": "ana@example.com"}
    )
    assert res.status_code == 200, res.text
    domain = await pg_session.scalar(select(Domain).where(Domain.user_id == ana_id))
    assert domain is not None and domain.deleted_at is not None

    await _connect(ben, monkeypatch)


# --- Domain redirects (root and not-found) ------------------------------------------------------

ROOT_URL = "https://www.brand-one.com/"
NOT_FOUND_URL = "https://www.brand-one.com/missing-link"


async def _set_redirects(client: AsyncClient, domain_id: int, **fields: str | None):
    return await client.patch(f"/api/v1/domains/{domain_id}", json=fields)


async def _click_total(session: AsyncSession) -> int:
    return await session.scalar(select(func.count()).select_from(Click)) or 0


async def test_redirects_are_off_until_set_and_change_one_at_a_time(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch, pg_session: AsyncSession
) -> None:
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    ana, ana_id = await sign_up(api_client, "ana")
    domain = await _connect(ana, monkeypatch)
    assert domain["root_redirect_url"] is None and domain["not_found_redirect_url"] is None

    res = await _set_redirects(ana, domain["id"], root_redirect_url=f"  {ROOT_URL} ")
    assert res.status_code == 200, res.text
    assert res.json()["root_redirect_url"] == ROOT_URL
    assert res.json()["not_found_redirect_url"] is None
    assert res.json()["link_count"] == 0 and res.json()["status"] == "verified"

    res = await _set_redirects(ana, domain["id"], not_found_redirect_url=NOT_FOUND_URL)
    assert res.json()["root_redirect_url"] == ROOT_URL  # not sent, so unchanged
    assert res.json()["not_found_redirect_url"] == NOT_FOUND_URL

    # "" and null both turn a redirect off; an empty body changes nothing.
    res = await _set_redirects(ana, domain["id"], root_redirect_url="")
    assert res.json()["root_redirect_url"] is None
    assert res.json()["not_found_redirect_url"] == NOT_FOUND_URL
    assert (await _set_redirects(ana, domain["id"])).json() == res.json()
    res = await _set_redirects(ana, domain["id"], not_found_redirect_url=None)
    assert res.json()["not_found_redirect_url"] is None

    await _set_redirects(ana, domain["id"], root_redirect_url=ROOT_URL)
    listed = (await ana.get("/api/v1/domains")).json()["items"][0]
    assert listed["root_redirect_url"] == ROOT_URL
    # Moderators see where the domain sends visitors.
    seen = (await admin.get(f"/api/v1/admin/users/{ana_id}/domains")).json()["items"][0]
    assert seen["root_redirect_url"] == ROOT_URL and seen["not_found_redirect_url"] is None


async def test_the_root_redirect_sends_the_domain_root_away_without_a_click(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch, pg_session: AsyncSession
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    domain = await _connect(ana, monkeypatch)
    other = await _connect(ana, monkeypatch, OTHER_BRAND)  # verified, no redirects

    # Before a redirect is set, the root answers 404 as it always did.
    assert (await ana.get("/", headers={"Host": BRAND})).status_code == 404

    await _set_redirects(ana, domain["id"], root_redirect_url=ROOT_URL)
    for host in (BRAND, "GO.Brand-One.com:443", f"{BRAND}."):
        res = await ana.get("/", headers={"Host": host}, follow_redirects=False)
        assert res.status_code == 302, host
        assert res.headers["location"] == ROOT_URL
        assert res.headers["Cache-Control"] == "no-store"
    assert await _click_total(pg_session) == 0

    # Every other host's root is unchanged: 404 with FastAPI's usual body.
    for other_host in (None, "localhost", other["hostname"], "unknown.example-zz.com", "bad host"):
        headers = {"Host": other_host} if other_host else {}
        res = await ana.get("/", headers=headers, follow_redirects=False)
        assert res.status_code == 404, other_host
        assert res.json() == {"detail": "Not Found"}


async def test_the_not_found_redirect_only_catches_codes_that_dont_exist(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch, pg_session: AsyncSession
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    domain = await _connect(ana, monkeypatch)
    live = (await _create_link(ana, "https://live.example.com/", "live", domain["id"])).json()
    gone = (await _create_link(ana, "https://gone.example.com/", "gone", domain["id"])).json()
    assert (await ana.delete(f"/api/v1/links/{gone['id']}")).status_code == 204
    await _create_link(ana, "https://default.example.com/", "plain")
    await _set_redirects(ana, domain["id"], not_found_redirect_url=NOT_FOUND_URL)

    # Unknown codes, and a default-domain code that isn't on this domain, go to the redirect.
    for code in ("nothing-here", "plain"):
        res = await _visit(ana, code, BRAND)
        assert res.status_code == 302, code
        assert res.headers["location"] == NOT_FOUND_URL
        assert res.headers["Cache-Control"] == "no-store"
    assert await _click_total(pg_session) == 0

    # Real links keep working and counting; a deleted link still says so (410).
    res = await _visit(ana, "live", BRAND)
    assert res.status_code == 302 and res.headers["location"] == "https://live.example.com/"
    assert await _click_total(pg_session) == 1
    assert (await _visit(ana, "gone", BRAND)).status_code == 410

    # The default domain never uses a branded domain's redirect.
    assert (await _visit(ana, "nothing-here")).status_code == 404
    assert live["domain_id"] == domain["id"]


async def test_pending_and_removed_domains_never_redirect(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    pending = await _add(ana, OTHER_BRAND)
    res = await _set_redirects(
        ana, pending["id"], root_redirect_url=ROOT_URL, not_found_redirect_url=NOT_FOUND_URL
    )
    assert res.status_code == 200 and res.json()["status"] == "pending"
    assert (await ana.get("/", headers={"Host": OTHER_BRAND})).status_code == 404
    assert (await _visit(ana, "anything", OTHER_BRAND)).status_code == 404

    # Once verified, the saved redirects apply.
    assert (await _verify(ana, monkeypatch, pending)).json()["status"] == "verified"
    res = await ana.get("/", headers={"Host": OTHER_BRAND}, follow_redirects=False)
    assert res.status_code == 302 and res.headers["location"] == ROOT_URL

    # Removing the domain stops them at once.
    assert (await ana.delete(f"/api/v1/domains/{pending['id']}")).status_code == 204
    assert (await ana.get("/", headers={"Host": OTHER_BRAND})).status_code == 404
    assert (await _visit(ana, "anything", OTHER_BRAND)).status_code == 404


@pytest.mark.parametrize(
    ("url", "fragment"),
    [
        ("javascript:alert(1)", "http:// or https://"),
        ("ftp://files.example.com/", "http:// or https://"),
        ("https://someone@www.brand-one.com/", "embedded credentials"),
        ("https://localhost/", "valid domain name"),
        ("https://www.brand-one.com/a b", "spaces"),
        ("https://www.brand-one.com/" + "a" * 2048, "2048 characters"),
    ],
)
async def test_redirect_urls_are_checked_like_link_destinations(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch, url: str, fragment: str
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    domain = await _connect(ana, monkeypatch)
    for field in ("root_redirect_url", "not_found_redirect_url"):
        res = await _set_redirects(ana, domain["id"], **{field: url})
        assert res.status_code == 422, (field, res.text)
        assert fragment in res.text
    stored = (await ana.get("/api/v1/domains")).json()["items"][0]
    assert stored["root_redirect_url"] is None and stored["not_found_redirect_url"] is None


@pytest.mark.parametrize(
    "url", [f"https://{BRAND}/", f"http://{BRAND}/somewhere", "HTTPS://GO.Brand-One.com:8443/x"]
)
async def test_a_redirect_back_to_the_same_domain_is_refused(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch, url: str
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    domain = await _connect(ana, monkeypatch)
    for field in ("root_redirect_url", "not_found_redirect_url"):
        res = await _set_redirects(ana, domain["id"], **{field: url})
        assert res.status_code == 422, (field, url)
        assert res.json()["detail"] == REDIRECT_LOOP.format(hostname=BRAND)
    stored = (await ana.get("/api/v1/domains")).json()["items"][0]
    assert stored["root_redirect_url"] is None and stored["not_found_redirect_url"] is None


async def test_only_the_signed_in_owner_with_csrf_changes_redirects(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    ben, _ = await sign_up(api_client, "ben")
    domain = await _connect(ana, monkeypatch)
    path = f"/api/v1/domains/{domain['id']}"
    body = {"root_redirect_url": "https://evil.example.com/"}

    visitor = await api_client()
    assert (await visitor.patch(path, json=body)).status_code == 401
    assert (await ben.patch(path, json=body)).status_code == 404
    token = ana.headers.pop("X-CSRF-Token")
    assert (await ana.patch(path, json=body)).status_code == 403
    ana.headers["X-CSRF-Token"] = token
    assert (await ana.patch("/api/v1/domains/999999999", json=body)).status_code == 404

    stored = (await ana.get("/api/v1/domains")).json()["items"][0]
    assert stored["root_redirect_url"] is None


# --- Certificate check --------------------------------------------------------------------------


async def test_certificate_check_allows_only_verified_domains(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    ana, _ = await sign_up(api_client, "ana")
    verified = await _connect(ana, monkeypatch)
    await _add(ana, OTHER_BRAND)
    visitor = await api_client()

    async def check(value: str | None) -> int:
        params = {} if value is None else {"domain": value}
        res = await visitor.get("/internal/domain-check", params=params)
        assert res.content == b""
        return res.status_code

    assert await check(BRAND) == 200
    assert await check("GO.BRAND-ONE.COM.") == 200
    for value in (OTHER_BRAND, "unknown.example-zz.com", "", None, "bad host", "localhost"):
        assert await check(value) == 404, value

    await ana.delete(f"/api/v1/domains/{verified['id']}")
    assert await check(BRAND) == 404


async def test_certificate_check_is_rate_limited(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(domain_check_rate_limiter, "max_requests", 2)
    visitor = await api_client()
    for _ in range(2):
        assert (await visitor.get(f"/internal/domain-check?domain={BRAND}")).status_code == 404
    assert (await visitor.get(f"/internal/domain-check?domain={BRAND}")).status_code == 429


async def test_certificate_check_is_not_in_the_api_docs(api_client: ClientFactory) -> None:
    client = await api_client()
    schema = (await client.get("/openapi.json")).json()
    assert "/internal/domain-check" not in schema["paths"]
