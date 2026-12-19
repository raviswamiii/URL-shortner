"""Who may use the administration API (ADR-014). PostgreSQL integration tests (see conftest.py)."""

from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AdminActivityLog, User
from tests.conftest import ClientFactory, enable_two_factor, sign_up

ADMIN_READS = [
    "/api/v1/admin/stats",
    "/api/v1/admin/users",
    "/api/v1/admin/links",
    "/api/v1/admin/messages",
    "/api/v1/admin/activity",
]
SUPER_READS = ["/api/v1/admin/super/admins"]


async def _status_of_reads(client: AsyncClient, paths: list[str]) -> set[int]:
    return {(await client.get(path)).status_code for path in paths}


async def test_permission_matrix(api_client: ClientFactory, pg_session: AsyncSession) -> None:
    anonymous = await api_client()
    user, user_id = await sign_up(api_client, "uma")
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    owner, _ = await sign_up(api_client, "sara", role="super_admin", session=pg_session)

    everything = ADMIN_READS + SUPER_READS + ["/api/v1/admin/me"]
    assert await _status_of_reads(anonymous, everything) == {401}
    assert await _status_of_reads(user, everything) == {403}
    assert await _status_of_reads(admin, ADMIN_READS + ["/api/v1/admin/me"]) == {200}
    assert await _status_of_reads(admin, SUPER_READS) == {403}
    assert await _status_of_reads(owner, everything) == {200}

    # Writes are refused the same way, even with a valid CSRF token.
    for client, expected in [(anonymous, 401), (user, 403)]:
        res = await client.post(f"/api/v1/admin/users/{user_id}/block")
        assert res.status_code == expected
    promote = await admin.post(f"/api/v1/admin/super/users/{user_id}/role", json={"role": "admin"})
    assert promote.status_code == 403
    assert promote.json()["detail"] == "Super admin access required."
    create = await admin.post(
        "/api/v1/admin/super/admins", json={"name": "New", "email": "new@example.com"}
    )
    assert create.status_code == 403

    me = (await owner.get("/api/v1/admin/me")).json()
    assert me["role"] == "super_admin"
    assert "password_hash" not in me


async def test_public_endpoints_cannot_set_or_reveal_role(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    client = await api_client()
    res = await client.post(
        "/api/v1/auth/register",
        json={
            "name": "Mallory",
            "email": "mallory@example.com",
            "password": "password123",
            "terms_accepted": True,
            "role": "super_admin",
        },
    )
    assert res.status_code == 201
    assert "role" not in res.json()["user"]
    client.headers["X-CSRF-Token"] = res.json()["csrf_token"]

    prefs = await client.patch(
        "/api/v1/account/preferences", json={"default_expiry_days": 30, "role": "admin"}
    )
    assert prefs.status_code == 200
    assert "role" not in prefs.json()

    user = await pg_session.scalar(select(User).where(User.email == "mallory@example.com"))
    assert user is not None and user.role == "user"
    assert (await client.get("/api/v1/admin/me")).status_code == 403


async def test_promotion_and_demotion_apply_on_the_next_request(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, owner_id = await sign_up(api_client, "sara", role="super_admin", session=pg_session)
    uma, uma_id = await sign_up(api_client, "uma")

    assert (await uma.get("/api/v1/admin/stats")).status_code == 403

    promoted = await owner.post(f"/api/v1/admin/super/users/{uma_id}/role", json={"role": "admin"})
    assert promoted.status_code == 200, promoted.text
    assert promoted.json()["role"] == "admin"
    # The role applies at once; admin access then needs 2FA (tests/test_two_factor.py).
    pending = await uma.get("/api/v1/admin/stats")
    assert pending.status_code == 403
    assert pending.json()["detail"] == "Two-factor setup required."
    await enable_two_factor(uma, pg_session, uma_id)
    assert (await uma.get("/api/v1/admin/stats")).status_code == 200
    # An admin still can't reach super admin features.
    assert (await uma.get("/api/v1/admin/super/admins")).status_code == 403

    again = await owner.post(f"/api/v1/admin/super/users/{uma_id}/role", json={"role": "admin"})
    assert again.status_code == 409

    demoted = await owner.post(f"/api/v1/admin/super/users/{uma_id}/role", json={"role": "user"})
    assert demoted.status_code == 200
    assert (await uma.get("/api/v1/admin/stats")).status_code == 403

    # super_admin can't be assigned, and super admins can't be changed, through the API.
    as_super = await owner.post(
        f"/api/v1/admin/super/users/{uma_id}/role", json={"role": "super_admin"}
    )
    assert as_super.status_code == 422
    other_owner, other_id = await sign_up(
        api_client, "otto", role="super_admin", session=pg_session
    )
    demote_super = await owner.post(
        f"/api/v1/admin/super/users/{other_id}/role", json={"role": "user"}
    )
    assert demote_super.status_code == 403
    self_change = await owner.post(
        f"/api/v1/admin/super/users/{owner_id}/role", json={"role": "admin"}
    )
    assert self_change.status_code == 403
    assert (await other_owner.get("/api/v1/admin/super/admins")).status_code == 200

    entries = (
        await pg_session.scalars(
            select(AdminActivityLog)
            .where(AdminActivityLog.action == "user.role")
            .order_by(AdminActivityLog.id)
        )
    ).all()
    assert [entry.details for entry in entries] == [
        {"from": "user", "to": "admin"},
        {"from": "admin", "to": "user"},
    ]
    assert {entry.admin_role for entry in entries} == {"super_admin"}
    assert {entry.target_label for entry in entries} == {"uma@example.com"}


async def test_created_admin_gets_a_temporary_password_and_must_change_it(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, _ = await sign_up(api_client, "sara", role="super_admin", session=pg_session)

    res = await owner.post(
        "/api/v1/admin/super/admins", json={"name": " Nia Admin ", "email": "Nia@Example.com"}
    )
    assert res.status_code == 201, res.text
    body = res.json()
    temporary = body["temporary_password"]
    assert len(temporary) >= 20
    assert body["user"]["role"] == "admin"
    assert body["user"]["email"] == "nia@example.com"

    stored = await pg_session.scalar(select(User).where(User.email == "nia@example.com"))
    assert stored is not None
    assert stored.must_change_password is True
    assert temporary not in stored.password_hash
    log = await pg_session.scalar(
        select(AdminActivityLog).where(AdminActivityLog.action == "admin.create")
    )
    assert log is not None and temporary not in str(log.details)

    duplicate = await owner.post(
        "/api/v1/admin/super/admins", json={"name": "Nia", "email": "nia@example.com"}
    )
    assert duplicate.status_code == 409

    nia = await api_client()
    login = await nia.post(
        "/api/v1/auth/login", json={"email": "nia@example.com", "password": temporary}
    )
    assert login.status_code == 200
    nia.headers["X-CSRF-Token"] = login.json()["csrf_token"]

    me = await nia.get("/api/v1/admin/me")
    assert me.status_code == 200 and me.json()["must_change_password"] is True
    blocked = await nia.get("/api/v1/admin/stats")
    assert blocked.status_code == 403
    assert blocked.json()["detail"] == "Password change required."

    wrong = await nia.post(
        "/api/v1/admin/password",
        json={"current_password": "not-it-at-all", "new_password": "a-new-password"},
    )
    assert wrong.status_code == 400
    same = await nia.post(
        "/api/v1/admin/password",
        json={"current_password": temporary, "new_password": temporary},
    )
    assert same.status_code == 400
    short = await nia.post(
        "/api/v1/admin/password", json={"current_password": temporary, "new_password": "short"}
    )
    assert short.status_code == 422

    changed = await nia.post(
        "/api/v1/admin/password",
        json={"current_password": temporary, "new_password": "a-new-password"},
    )
    assert changed.status_code == 200, changed.text
    assert changed.json()["must_change_password"] is False
    # Next comes 2FA setup with the setup code (tests/test_two_factor.py).
    after = await nia.get("/api/v1/admin/stats")
    assert after.status_code == 403 and after.json()["detail"] == "Two-factor setup required."

    old_login = await (await api_client()).post(
        "/api/v1/auth/login", json={"email": "nia@example.com", "password": temporary}
    )
    assert old_login.status_code == 401


async def test_cookie_writes_need_an_allowed_origin(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, _ = await sign_up(api_client, "sara", role="super_admin", session=pg_session)
    _, uma_id = await sign_up(api_client, "uma")

    no_origin = await owner.post(f"/api/v1/admin/users/{uma_id}/block", headers={"Origin": ""})
    assert no_origin.status_code == 403
    assert no_origin.json()["detail"] == "Origin required."

    foreign = await owner.post(
        f"/api/v1/admin/users/{uma_id}/block", headers={"Origin": "https://evil.example"}
    )
    assert foreign.status_code == 403
    assert foreign.json()["detail"] == "Origin not allowed."

    no_token = await owner.post(f"/api/v1/admin/users/{uma_id}/block", headers={"X-CSRF-Token": ""})
    assert no_token.status_code == 403

    # The public dashboard is protected the same way.
    create = await owner.post(
        "/api/v1/links", json={"url": "https://example.com"}, headers={"Origin": ""}
    )
    assert create.status_code == 403

    assert (await owner.post(f"/api/v1/admin/users/{uma_id}/block")).status_code == 200
