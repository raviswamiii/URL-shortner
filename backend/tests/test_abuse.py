"""Refused destinations (`app/abuse.py`) and blocked domains managed by admins (ADR-023)."""

from datetime import UTC, datetime

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.abuse import (
    BLOCKED_DOMAIN,
    OTHER_SHORTENER,
    OWN_HOST,
    PRIVATE_ADDRESS,
    RefusedDestination,
    check_destination_host,
    destination_hostname,
)
from app.config import settings
from app.models import AdminActivityLog, Domain
from app.shortener import validate_destination_url
from tests.conftest import ClientFactory, sign_up


@pytest.mark.parametrize(
    "host",
    [
        # Private, loopback, link-local (cloud metadata), shared, reserved, multicast, unspecified.
        "127.0.0.1",
        "10.1.2.3",
        "172.16.0.1",
        "192.168.1.1",
        "169.254.169.254",
        "100.64.0.1",
        "0.0.0.0",
        "240.0.0.1",
        "224.0.0.1",
        "255.255.255.255",
        # Other spellings browsers accept for 127.0.0.1 and 169.254.169.254.
        "127.1",
        "127.0.1",
        "0x7f.0.0.1",
        "0x7f000001",
        "0177.0.0.1",
        "017700000001",
        "2130706433",
        "0xa9.0xfe.0xa9.0xfe",
        # IPv6, and IPv4 inside IPv6.
        "::1",
        "::",
        "fe80::1",
        "fc00::1",
        "::ffff:127.0.0.1",
        "::ffff:a9fe:a9fe",
        # Global in their IPv6 form: only the embedded IPv4 address shows what they are.
        "::ffff:224.0.0.1",
        "::ffff:100.64.0.1",
        "64:ff9b::a9fe:a9fe",
        "2002:7f00:1::",
        "ff02::1",
        # Names only private networks use.
        "localhost",
        "app.localhost",
        "printer.local",
        "db.internal",
        "router.home.arpa",
        "nas.lan",
        "box.test",
    ],
)
def test_private_and_local_destinations_are_refused(host: str) -> None:
    with pytest.raises(RefusedDestination, match=PRIVATE_ADDRESS):
        check_destination_host(host)


@pytest.mark.parametrize("host", ["256.0.0.1", "1.2.3.4.5", "08.0.0.1", "1.256.1", ""])
def test_broken_numeric_hosts_are_refused(host: str) -> None:
    with pytest.raises(RefusedDestination):
        check_destination_host(host)


@pytest.mark.parametrize("host", ["bit.ly", "www.bit.ly", "tinyurl.com", "t.co", "go.rebrand.ly"])
def test_other_shorteners_are_refused(host: str) -> None:
    with pytest.raises(RefusedDestination, match=OTHER_SHORTENER):
        check_destination_host(host)


def test_our_own_hosts_and_their_subdomains_are_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "short_base_url", "https://sho.rt")
    monkeypatch.setattr(settings, "frontend_url", "https://shrto9.example.com")
    for host in ("sho.rt", "www.sho.rt", "shrto9.example.com", "api.shrto9.example.com"):
        with pytest.raises(RefusedDestination, match=OWN_HOST):
            check_destination_host(host)


@pytest.mark.parametrize(
    "host",
    [
        "example.com",
        "notbit.ly",
        "bit.ly.example.com",
        "1.2.3.4.example.com",
        "1e100.net",
        "8.8.8.8",
        "2606:4700:4700::1111",
    ],
)
def test_public_destinations_are_allowed(host: str) -> None:
    check_destination_host(host)


def test_hostnames_are_compared_in_one_form() -> None:
    assert destination_hostname("https://BIT.ly./x") == "bit.ly"
    assert destination_hostname("https://bücher.example.com/") == "xn--bcher-kva.example.com"
    assert destination_hostname("http://[::FFFF:127.0.0.1]:80/") == "::ffff:127.0.0.1"


# Through the API


async def test_new_links_to_refused_destinations_answer_422(api_client: ClientFactory) -> None:
    owner, _ = await sign_up(api_client, "dana")
    visitor = await api_client()
    for client in (owner, visitor):
        for url, message in (
            ("http://127.1/admin", PRIVATE_ADDRESS),
            ("http://[::ffff:169.254.169.254]/latest", PRIVATE_ADDRESS),
            ("https://printer.local/", PRIVATE_ADDRESS),
            ("https://bit.ly/abc", OTHER_SHORTENER),
        ):
            res = await client.post("/api/v1/links", json={"url": url})
            assert res.status_code == 422, url
            assert res.json()["detail"] == message


@pytest.mark.parametrize(
    "url",
    [
        # Browsers decode or rewrite these hosts, so the rules would judge the wrong host.
        "http://127.0.0.1%2e/",
        "http://169.254.169.254%2e/x",
        "http://127.0.0.%31/",
        "http://a.localhost%2e/",
        "https://bit.ly%2e/abc",
        "https://evil%2ecom.example/",
        "http://127.0.0.1\\.example.com/",
        "https://exa$mple.com/",
    ],
)
def test_hosts_browsers_would_rewrite_are_refused(url: str) -> None:
    with pytest.raises(ValueError, match="valid domain name"):
        validate_destination_url(url)


def test_international_and_ipv6_hosts_still_pass_the_host_characters_check() -> None:
    for url in (
        "https://bücher.example.com/",
        "https://my_host.example.com/",
        "http://[::ffff:8.8.8.8]/",
    ):
        assert validate_destination_url(url) == url


async def test_a_verified_branded_domain_is_refused_as_a_destination(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, user_id = await sign_up(api_client, "dana")
    pg_session.add(
        Domain(
            user_id=user_id,
            hostname="go.brand.com",
            verification_token="t" * 32,
            verified_at=datetime.now(UTC),
        )
    )
    await pg_session.commit()

    res = await owner.post("/api/v1/links", json={"url": "https://go.brand.com/launch"})
    assert res.status_code == 422
    assert res.json()["detail"] == OWN_HOST
    # Only that exact host is ours.
    res = await owner.post("/api/v1/links", json={"url": "https://brand.com/"})
    assert res.status_code == 201


async def _admin(api_client: ClientFactory, pg_session: AsyncSession) -> AsyncClient:
    admin, _ = await sign_up(api_client, "ada", role="admin", session=pg_session)
    return admin


async def test_admins_block_domains_for_new_links_only(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, _ = await sign_up(api_client, "dana")
    existing = (await owner.post("/api/v1/links", json={"url": "https://badsite.com/old"})).json()
    admin = await _admin(api_client, pg_session)

    res = await admin.post(
        "/api/v1/admin/blocked-domains",
        json={"hostname": " https://BadSite.com/ ", "reason": "  Phishing   reports "},
    )
    assert res.status_code == 201, res.text
    blocked = res.json()
    assert blocked["hostname"] == "badsite.com"
    assert blocked["reason"] == "Phishing reports"
    assert blocked["created_by"]["name"] == "Ada"

    # The domain and its subdomains are refused for new links...
    for url in ("https://badsite.com/new", "https://login.badsite.com/"):
        res = await owner.post("/api/v1/links", json={"url": url})
        assert res.status_code == 422
        assert res.json()["detail"] == BLOCKED_DOMAIN
    # ...but not look-alikes that aren't subdomains.
    look_alike = await owner.post("/api/v1/links", json={"url": "https://badsite.com.example.org/"})
    assert look_alike.status_code == 201

    # The existing link keeps redirecting and can still be edited without changing its
    # destination; changing it to another blocked address is refused.
    visit = await (await api_client()).get(f"/{existing['short_code']}")
    assert visit.status_code == 302
    edit = await owner.patch(
        f"/api/v1/links/{existing['id']}",
        json={"url": "https://badsite.com/old", "tags": ["kept"]},
    )
    assert edit.status_code == 200, edit.text
    moved = await owner.patch(
        f"/api/v1/links/{existing['id']}", json={"url": "https://www.badsite.com/x"}
    )
    assert moved.status_code == 422

    # Unblocking allows it again; both changes are logged.
    res = await admin.delete(f"/api/v1/admin/blocked-domains/{blocked['id']}")
    assert res.status_code == 204
    again = await owner.post("/api/v1/links", json={"url": "https://badsite.com/new"})
    assert again.status_code == 201
    actions = (
        await pg_session.scalars(
            select(AdminActivityLog.action)
            .where(AdminActivityLog.target_type == "blocked_domain")
            .order_by(AdminActivityLog.id)
        )
    ).all()
    assert actions == ["blocked_domain.add", "blocked_domain.remove"]


async def test_blocked_domain_admin_api_rules(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    user, _ = await sign_up(api_client, "dana")
    body = {"hostname": "spam.example.com", "reason": "Spam"}
    assert (await user.post("/api/v1/admin/blocked-domains", json=body)).status_code == 403
    assert (await user.get("/api/v1/admin/blocked-domains")).status_code == 403

    admin = await _admin(api_client, pg_session)
    assert (await admin.post("/api/v1/admin/blocked-domains", json=body)).status_code == 201
    again = await admin.post("/api/v1/admin/blocked-domains", json=body)
    assert again.status_code == 409
    for bad in (
        {"hostname": "not a domain", "reason": "x"},
        {"hostname": "com", "reason": "x"},
        {"hostname": "ham.example.com", "reason": "   "},
    ):
        assert (await admin.post("/api/v1/admin/blocked-domains", json=bad)).status_code == 422

    listed = (await admin.get("/api/v1/admin/blocked-domains", params={"q": "spa"})).json()
    assert [item["hostname"] for item in listed["items"]] == ["spam.example.com"]
    assert listed["total"] == 1
    none = (await admin.get("/api/v1/admin/blocked-domains", params={"q": "zzz"})).json()
    assert none["total"] == 0
    assert (await admin.delete("/api/v1/admin/blocked-domains/999999")).status_code == 404
    count = await pg_session.scalar(
        select(func.count())
        .select_from(AdminActivityLog)
        .where(AdminActivityLog.action == "blocked_domain.add")
    )
    assert count == 1


async def test_domain_redirects_are_checked_like_destinations(api_client: ClientFactory) -> None:
    owner, _ = await sign_up(api_client, "dana")
    domain = (await owner.post("/api/v1/domains", json={"hostname": "go.dana.com"})).json()
    for url in ("http://10.0.0.1/", "https://tinyurl.com/x"):
        res = await owner.patch(f"/api/v1/domains/{domain['id']}", json={"root_redirect_url": url})
        assert res.status_code == 422, url
    res = await owner.patch(
        f"/api/v1/domains/{domain['id']}", json={"not_found_redirect_url": "https://dana.com/"}
    )
    assert res.status_code == 200
