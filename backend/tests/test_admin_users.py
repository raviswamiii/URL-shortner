"""Blocking, unblocking and deleting accounts (ADR-014). PostgreSQL integration tests."""

from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AdminActivityLog
from tests.conftest import ClientFactory, sign_up


async def _delete(client: AsyncClient, user_id: int, confirm_email: str):
    return await client.request(
        "DELETE", f"/api/v1/admin/users/{user_id}", json={"confirm_email": confirm_email}
    )


async def _login(api_client: ClientFactory, email: str):
    client = await api_client()
    return await client.post("/api/v1/auth/login", json={"email": email, "password": "password123"})


async def test_block_and_unblock_take_effect_immediately(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    uma, uma_id = await sign_up(api_client, "uma")
    created = await uma.post("/api/v1/links", json={"url": "https://example.com/uma"})
    code = created.json()["short_code"]

    blocked = await admin.post(f"/api/v1/admin/users/{uma_id}/block")
    assert blocked.status_code == 200, blocked.text
    assert blocked.json()["state"] == "blocked"
    assert (await admin.post(f"/api/v1/admin/users/{uma_id}/block")).status_code == 409

    # Her open session stops working on the very next request.
    me = await uma.get("/api/v1/auth/me")
    assert me.status_code == 403
    assert me.json()["detail"] == "This account has been blocked."
    assert (await uma.get("/api/v1/links")).status_code == 403
    # Signing in again is refused, but only after the right password.
    assert (await _login(api_client, "uma@example.com")).status_code == 403
    wrong = await (await api_client()).post(
        "/api/v1/auth/login", json={"email": "uma@example.com", "password": "wrong-password"}
    )
    assert wrong.status_code == 401
    # Her blocked cookie doesn't stop anonymous shortening on the home page.
    anonymous_link = await uma.post("/api/v1/links", json={"url": "https://example.com/anon"})
    assert anonymous_link.status_code == 201
    assert anonymous_link.json()["user_id"] is None
    # Her links stop redirecting.
    assert (await admin.get(f"/{code}", follow_redirects=False)).status_code == 410

    unblocked = await admin.post(f"/api/v1/admin/users/{uma_id}/unblock")
    assert unblocked.status_code == 200
    assert unblocked.json()["state"] == "active"
    assert (await admin.post(f"/api/v1/admin/users/{uma_id}/unblock")).status_code == 409
    assert (await uma.get("/api/v1/auth/me")).status_code == 200
    assert (await admin.get(f"/{code}", follow_redirects=False)).status_code == 302

    actions = (
        await pg_session.scalars(select(AdminActivityLog.action).order_by(AdminActivityLog.id))
    ).all()
    assert actions == ["user.block", "user.unblock"]


async def test_delete_is_soft_and_needs_the_email(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    uma, uma_id = await sign_up(api_client, "uma")
    link = (await uma.post("/api/v1/links", json={"url": "https://example.com/u"})).json()

    mismatch = await _delete(admin, uma_id, "someone@example.com")
    assert mismatch.status_code == 400
    assert (await uma.get("/api/v1/auth/me")).status_code == 200

    deleted = await _delete(admin, uma_id, " UMA@example.com ")
    assert deleted.status_code == 200, deleted.text
    assert deleted.json()["state"] == "deleted"
    assert (await _delete(admin, uma_id, "uma@example.com")).status_code == 409
    assert (await admin.post(f"/api/v1/admin/users/{uma_id}/block")).status_code == 409

    # Deleted accounts look like they don't exist to sign-in and sessions.
    assert (await uma.get("/api/v1/auth/me")).status_code == 401
    assert (await _login(api_client, "uma@example.com")).status_code == 401
    again = await (await api_client()).post(
        "/api/v1/auth/register",
        json={
            "name": "Uma",
            "email": "uma@example.com",
            "password": "password123",
            "terms_accepted": True,
        },
    )
    assert again.status_code == 409

    # The row and its links are kept; the links stop redirecting.
    detail = await admin.get(f"/api/v1/admin/users/{uma_id}")
    assert detail.status_code == 200
    assert detail.json()["state"] == "deleted"
    assert detail.json()["links"]["total"] == 1
    owned = await admin.get(f"/api/v1/admin/users/{uma_id}/links")
    assert owned.json()["items"][0]["effective_status"] == "owner_unavailable"
    assert (await admin.get(f"/{link['short_code']}", follow_redirects=False)).status_code == 410


async def test_who_may_moderate_whom(api_client: ClientFactory, pg_session: AsyncSession) -> None:
    admin, admin_id = await sign_up(api_client, "adam", role="admin", session=pg_session)
    _, other_admin_id = await sign_up(api_client, "abby", role="admin", session=pg_session)
    owner, owner_id = await sign_up(api_client, "sara", role="super_admin", session=pg_session)
    _, other_owner_id = await sign_up(api_client, "otto", role="super_admin", session=pg_session)

    # Nobody acts on their own account.
    assert (await admin.post(f"/api/v1/admin/users/{admin_id}/block")).status_code == 403
    assert (await _delete(admin, admin_id, "adam@example.com")).status_code == 403
    assert (await owner.post(f"/api/v1/admin/users/{owner_id}/block")).status_code == 403
    assert (await _delete(owner, owner_id, "sara@example.com")).status_code == 403

    # Admins can't act on other admins or super admins.
    assert (await admin.post(f"/api/v1/admin/users/{other_admin_id}/block")).status_code == 403
    assert (await _delete(admin, other_admin_id, "abby@example.com")).status_code == 403
    assert (await admin.post(f"/api/v1/admin/users/{owner_id}/block")).status_code == 403

    # Super admins can't be blocked or deleted through the API, even by another super admin.
    protected = await owner.post(f"/api/v1/admin/users/{other_owner_id}/block")
    assert protected.status_code == 403
    assert "server command" in protected.json()["detail"]
    assert (await _delete(owner, other_owner_id, "otto@example.com")).status_code == 403

    # Super admins can block and delete admins.
    assert (await owner.post(f"/api/v1/admin/users/{other_admin_id}/block")).status_code == 200
    assert (await _delete(owner, admin_id, "adam@example.com")).status_code == 200
    # The deleted admin's session is gone at once.
    assert (await admin.get("/api/v1/admin/stats")).status_code == 401

    admins = (await owner.get("/api/v1/admin/super/admins")).json()
    assert {(item["email"], item["state"]) for item in admins} == {
        ("adam@example.com", "deleted"),
        ("abby@example.com", "blocked"),
        ("sara@example.com", "active"),
        ("otto@example.com", "active"),
    }


async def test_user_list_search_filters_and_paging(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    uma, uma_id = await sign_up(api_client, "uma")
    _, ula_id = await sign_up(api_client, "ula")
    await uma.post("/api/v1/links", json={"url": "https://example.com/1"})
    await uma.post("/api/v1/links", json={"url": "https://example.com/2"})
    await admin.post(f"/api/v1/admin/users/{ula_id}/block")

    everyone = (await admin.get("/api/v1/admin/users")).json()
    assert everyone["total"] == 3
    search = (await admin.get("/api/v1/admin/users", params={"q": "UMA@"})).json()
    assert [item["id"] for item in search["items"]] == [uma_id]
    assert search["items"][0]["link_count"] == 2
    assert "password_hash" not in search["items"][0]

    blocked = (await admin.get("/api/v1/admin/users", params={"state": "blocked"})).json()
    assert [item["id"] for item in blocked["items"]] == [ula_id]
    admins = (await admin.get("/api/v1/admin/users", params={"role": "admin"})).json()
    assert [item["email"] for item in admins["items"]] == ["adam@example.com"]

    # LIKE wildcards are matched literally.
    assert (await admin.get("/api/v1/admin/users", params={"q": "%"})).json()["total"] == 0

    page = (
        await admin.get("/api/v1/admin/users", params={"sort": "email", "page_size": 2, "page": 2})
    ).json()
    assert [item["email"] for item in page["items"]] == ["uma@example.com"]
    assert (await admin.get("/api/v1/admin/users/999999")).status_code == 404
