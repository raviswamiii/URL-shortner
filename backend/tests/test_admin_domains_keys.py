"""An account's branded domains and API keys in the admin panel. PostgreSQL integration tests."""

from datetime import UTC, datetime

from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AdminActivityLog, ApiKey, Domain, Link
from tests.conftest import ClientFactory, sign_up
from tests.test_api_keys import create_key, key_client


async def _verified_domain(client: AsyncClient, session: AsyncSession, hostname: str) -> int:
    res = await client.post("/api/v1/domains", json={"hostname": hostname})
    assert res.status_code == 201, res.text
    domain_id = res.json()["id"]
    domain = await session.get(Domain, domain_id)
    assert domain is not None
    domain.verified_at = datetime.now(UTC)
    await session.commit()
    return domain_id


async def _actions(session: AsyncSession) -> list[tuple[str, str, dict]]:
    rows = await session.execute(
        select(
            AdminActivityLog.action, AdminActivityLog.target_label, AdminActivityLog.details
        ).order_by(AdminActivityLog.id)
    )
    return [(action, label, details) for action, label, details in rows.all()]


async def test_admins_see_an_accounts_domains_and_keys_without_secrets(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    uma, uma_id = await sign_up(api_client, "uma")
    other, _ = await sign_up(api_client, "otis")
    domain_id = await _verified_domain(uma, pg_session, "go.uma-brand.com")
    await uma.post("/api/v1/domains", json={"hostname": "links.uma-brand.com"})
    await _verified_domain(other, pg_session, "go.otis-brand.com")
    created = await uma.post(
        "/api/v1/links", json={"url": "https://example.com/u", "domain_id": domain_id}
    )
    assert created.status_code == 201, created.text
    secret = (await create_key(uma, "Zapier", "read"))["secret"]
    await create_key(other)

    domains = await admin.get(f"/api/v1/admin/users/{uma_id}/domains")
    assert domains.status_code == 200, domains.text
    items = domains.json()["items"]
    assert [(d["hostname"], d["status"], d["link_count"]) for d in items] == [
        ("links.uma-brand.com", "pending", 0),
        ("go.uma-brand.com", "verified", 1),
    ]
    assert "verification_record" not in items[0]
    assert "verification_token" not in domains.text

    keys = await admin.get(f"/api/v1/admin/users/{uma_id}/api-keys")
    assert keys.status_code == 200
    [key] = keys.json()["items"]
    assert (key["name"], key["access"]) == ("Zapier", "read")
    assert set(key) == {"id", "name", "prefix", "access", "created_at", "last_used_at"}
    assert secret not in keys.text
    assert secret[12:] not in keys.text

    assert (await admin.get("/api/v1/admin/users/999999/domains")).status_code == 404
    assert (await admin.get("/api/v1/admin/users/999999/api-keys")).status_code == 404
    assert (await uma.get(f"/api/v1/admin/users/{uma_id}/api-keys")).status_code == 403


async def test_removing_a_domain_deletes_its_links_and_is_logged(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    uma, uma_id = await sign_up(api_client, "uma")
    other, _ = await sign_up(api_client, "otis")
    domain_id = await _verified_domain(uma, pg_session, "go.uma-brand.com")
    other_domain_id = await _verified_domain(other, pg_session, "go.otis-brand.com")
    branded = await uma.post(
        "/api/v1/links", json={"url": "https://example.com/u", "domain_id": domain_id}
    )
    link_id = branded.json()["id"]
    plain = await uma.post("/api/v1/links", json={"url": "https://example.com/p"})
    plain_link_id = plain.json()["id"]

    # Another account's domain can't be reached through this account's address.
    wrong_owner = await admin.delete(f"/api/v1/admin/users/{uma_id}/domains/{other_domain_id}")
    assert wrong_owner.status_code == 404
    assert wrong_owner.json() == {"detail": "Domain not found."}

    path = f"/api/v1/admin/users/{uma_id}/domains/{domain_id}"
    removed = await admin.delete(path)
    assert removed.status_code == 204, removed.text
    assert (await admin.delete(path)).status_code == 404

    assert (await uma.get("/api/v1/domains")).json()["items"] == []
    assert (await uma.get(f"/api/v1/links/{link_id}")).status_code == 404
    assert (await uma.get(f"/api/v1/links/{plain_link_id}")).status_code == 200
    deleted_link = await pg_session.scalar(select(Link).where(Link.id == link_id))
    assert deleted_link is not None and deleted_link.deleted_at is not None
    assert deleted_link.updated_at is None  # the owner's last edit, untouched by moderators

    assert await _actions(pg_session) == [
        (
            "domain.remove",
            "go.uma-brand.com",
            {
                "owner_id": uma_id,
                "owner_email": "uma@example.com",
                "links_removed": 1,
                "verified": True,
            },
        )
    ]


async def test_revoking_a_key_stops_it_at_once_and_is_logged(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    uma, uma_id = await sign_up(api_client, "uma")
    other, _ = await sign_up(api_client, "otis")
    created = await create_key(uma, "Deploy bot")
    key_id, prefix = created["api_key"]["id"], created["api_key"]["prefix"]
    program = await key_client(api_client, created["secret"])
    other_key_id = (await create_key(other))["api_key"]["id"]
    assert (await program.get("/api/v1/links")).status_code == 200

    wrong_owner = await admin.delete(f"/api/v1/admin/users/{uma_id}/api-keys/{other_key_id}")
    assert wrong_owner.status_code == 404
    assert wrong_owner.json() == {"detail": "API key not found."}

    path = f"/api/v1/admin/users/{uma_id}/api-keys/{key_id}"
    revoked = await admin.delete(path)
    assert revoked.status_code == 204, revoked.text
    assert (await program.get("/api/v1/links")).status_code == 401
    assert (await admin.delete(path)).status_code == 404
    assert (await admin.get(f"/api/v1/admin/users/{uma_id}/api-keys")).json()["items"] == []
    other_key = await pg_session.scalar(select(ApiKey).where(ApiKey.id == other_key_id))
    assert other_key is not None and other_key.revoked_at is None

    assert await _actions(pg_session) == [
        (
            "api_key.revoke",
            f"Deploy bot ({prefix}…)",
            {"owner_id": uma_id, "owner_email": "uma@example.com", "access": "full"},
        )
    ]


async def test_the_same_rules_as_blocking_apply(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    admin, admin_id = await sign_up(api_client, "adam", role="admin", session=pg_session)
    other_admin, other_admin_id = await sign_up(api_client, "ada", role="admin", session=pg_session)
    owner, owner_id = await sign_up(api_client, "sara", role="super_admin", session=pg_session)
    own_key = (await create_key(admin))["api_key"]["id"]
    other_admin_key = (await create_key(other_admin))["api_key"]["id"]
    owner_key = (await create_key(owner))["api_key"]["id"]

    for path in (
        f"/api/v1/admin/users/{admin_id}/api-keys/{own_key}",
        f"/api/v1/admin/users/{other_admin_id}/api-keys/{other_admin_key}",
        f"/api/v1/admin/users/{owner_id}/api-keys/{owner_key}",
    ):
        res = await admin.delete(path)
        assert res.status_code == 403, (path, res.text)
    # Reading is allowed, so the panel can show what an admin has.
    assert (await admin.get(f"/api/v1/admin/users/{owner_id}/api-keys")).status_code == 200

    # A super admin may act on an admin's account.
    res = await owner.delete(f"/api/v1/admin/users/{other_admin_id}/api-keys/{other_admin_key}")
    assert res.status_code == 204

    # Changes need the CSRF token like every other admin change.
    del admin.headers["X-CSRF-Token"]
    uma, uma_id = await sign_up(api_client, "uma")
    uma_key = (await create_key(uma))["api_key"]["id"]
    res = await admin.delete(f"/api/v1/admin/users/{uma_id}/api-keys/{uma_key}")
    assert res.status_code == 403
    assert [action for action, _, _ in await _actions(pg_session)] == ["api_key.revoke"]
