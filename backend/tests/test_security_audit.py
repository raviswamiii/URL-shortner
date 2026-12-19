"""Security audit regressions (2026-12-17). PostgreSQL integration tests (see conftest.py)."""

from datetime import UTC, datetime, timedelta

import jwt
import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncSession

from app.admin.audit import CLI_ACTOR_LABEL
from app.cli import grant_super_admin, revoke_super_admin
from app.config import settings
from app.models import AdminActivityLog, User
from app.security import ACCESS_COOKIE_NAME, CREDENTIAL_CLAIM, JWT_ALGORITHM
from tests.conftest import ClientFactory, sign_up


async def test_password_change_ends_every_earlier_session(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    """A session opened with a leaked temporary password must not outlive the change.

    Before the fix, `must_change_password` was cleared by the change and the old token stayed
    valid, so that session gained full admin access.
    """
    owner, _ = await sign_up(api_client, "sara", role="super_admin", session=pg_session)
    created = await owner.post(
        "/api/v1/admin/super/admins", json={"name": "Nia", "email": "nia@example.com"}
    )
    temporary = created.json()["temporary_password"]

    async def log_in(password: str):
        client = await api_client()
        res = await client.post(
            "/api/v1/auth/login", json={"email": "nia@example.com", "password": password}
        )
        assert res.status_code == 200, res.text
        client.headers["X-CSRF-Token"] = res.json()["csrf_token"]
        return client

    intruder = await log_in(temporary)
    nia = await log_in(temporary)

    changed = await nia.post(
        "/api/v1/admin/password",
        json={"current_password": temporary, "new_password": "a-new-password"},
    )
    assert changed.status_code == 200, changed.text
    # The admin who changed it gets a fresh cookie and carries on.
    assert ACCESS_COOKIE_NAME in changed.cookies
    # Still signed in; the next step is 2FA setup, so the panel itself stays closed for now.
    me = await nia.get("/api/v1/admin/me")
    assert me.status_code == 200, me.text
    assert me.json()["two_factor"] == "setup_required"
    stats = await nia.get("/api/v1/admin/stats")
    assert stats.status_code == 403
    assert stats.json() == {"detail": "Two-factor setup required."}

    # Every other session from before the change is over, everywhere.
    for path in ["/api/v1/admin/stats", "/api/v1/admin/me", "/api/v1/auth/me", "/api/v1/links"]:
        res = await intruder.get(path)
        assert res.status_code == 401, (path, res.text)
    assert (
        await intruder.post(
            "/api/v1/admin/password",
            json={"current_password": "a-new-password", "new_password": "another-password"},
        )
    ).status_code == 401

    # A fresh login with the new password works.
    again = await log_in("a-new-password")
    assert (await again.get("/api/v1/admin/me")).status_code == 200


async def test_forged_or_altered_tokens_are_rejected(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    _, uma_id = await sign_up(api_client, "uma")
    uma = await pg_session.get(User, uma_id)
    assert uma is not None
    now = datetime.now(UTC)
    claims = {
        "sub": str(uma_id),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=5)).timestamp()),
    }

    forged = [
        # Signed with another key.
        jwt.encode(
            {**claims, CREDENTIAL_CLAIM: "x"},
            "another-key-that-is-not-the-server-key-at-all",
            algorithm="HS256",
        ),
        # Unsigned.
        jwt.encode({**claims, CREDENTIAL_CLAIM: "x"}, "", algorithm="none"),
        # Correctly signed, but without the credential claim (old token format).
        jwt.encode(claims, settings.jwt_secret_key, algorithm=JWT_ALGORITHM),
        # Correctly signed, but for a different password.
        jwt.encode(
            {**claims, CREDENTIAL_CLAIM: "0" * 32}, settings.jwt_secret_key, algorithm=JWT_ALGORITHM
        ),
        "not-a-jwt",
    ]
    for token in forged:
        client = await api_client()
        res = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert res.status_code == 401, token


async def test_users_cannot_touch_each_others_links(api_client: ClientFactory) -> None:
    owner, _ = await sign_up(api_client, "uma")
    other, _ = await sign_up(api_client, "ula")
    created = await owner.post(
        "/api/v1/links", params={"require_auth": "true"}, json={"url": "https://example.com/a"}
    )
    link_id = created.json()["id"]

    # Another user gets 404 (not 403), so link ids reveal nothing.
    assert (await other.get(f"/api/v1/links/{link_id}")).status_code == 404
    assert (
        await other.patch(f"/api/v1/links/{link_id}", json={"url": "https://evil.example.com"})
    ).status_code == 404
    assert (await other.delete(f"/api/v1/links/{link_id}")).status_code == 404
    assert (await owner.get(f"/api/v1/links/{link_id}")).json()["url"] == "https://example.com/a"


async def test_no_http_endpoint_grants_super_admin(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, _ = await sign_up(api_client, "sara", role="super_admin", session=pg_session)
    _, uma_id = await sign_up(api_client, "uma")

    res = await owner.post(f"/api/v1/admin/super/users/{uma_id}/role", json={"role": "super_admin"})
    assert res.status_code == 422
    created = await owner.post(
        "/api/v1/admin/super/admins",
        json={"name": "Nia", "email": "nia@example.com", "role": "super_admin"},
    )
    assert created.status_code == 201
    assert created.json()["user"]["role"] == "admin"
    roles = (await pg_session.scalars(select(User.role).where(User.id == uma_id))).all()
    assert roles == ["user"]


async def test_responses_never_contain_password_hashes(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, owner_id = await sign_up(api_client, "sara", role="super_admin", session=pg_session)
    _, uma_id = await sign_up(api_client, "uma")
    stored_hash = (await pg_session.get(User, uma_id)).password_hash  # type: ignore[union-attr]

    for path in [
        "/api/v1/auth/me",
        "/api/v1/admin/me",
        "/api/v1/admin/stats",
        "/api/v1/admin/users",
        f"/api/v1/admin/users/{uma_id}",
        f"/api/v1/admin/users/{owner_id}",
        "/api/v1/admin/super/admins",
    ]:
        body = (await owner.get(path)).text
        assert "password_hash" not in body and "$argon2" not in body, path
        assert stored_hash not in body, path


async def test_cli_changes_are_in_the_activity_log(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, _ = await sign_up(api_client, "sara", role="super_admin", session=pg_session)
    await sign_up(api_client, "otto")

    await grant_super_admin(pg_session, "otto@example.com")
    await revoke_super_admin(pg_session, "otto@example.com")

    items = (await owner.get("/api/v1/admin/activity")).json()["items"]
    assert [(i["action"], i["target_label"]) for i in items] == [
        ("super_admin.revoke", "otto@example.com"),
        ("super_admin.grant", "otto@example.com"),
    ]
    for item in items:
        assert item["admin_id"] is None
        assert item["admin_email"] == CLI_ACTOR_LABEL
        assert item["admin_role"] == "cli"
    assert items[1]["details"] == {"from": "user", "to": "super_admin"}

    # Only CLI entries may lack an admin account.
    with pytest.raises(DBAPIError, match="actor_present"):
        async with pg_session.begin_nested():
            pg_session.add(
                AdminActivityLog(
                    admin_id=None,
                    admin_email="someone@example.com",
                    admin_role="admin",
                    action="user.block",
                    target_type="user",
                    target_id=1,
                    target_label="x",
                )
            )
            await pg_session.flush()

    # The CLI entries are as append-only as any other.
    with pytest.raises(DBAPIError, match="append-only"):
        async with pg_session.begin_nested():
            await pg_session.execute(text("DELETE FROM admin_activity_logs WHERE admin_id IS NULL"))
