"""Admin 2FA switched off (`ADMIN_TWO_FACTOR_ENABLED=false`, the default; ADR-023).

The rest of the suite runs with 2FA on (see `conftest._test_totp_key`); this module turns it off.
"""

import re

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.authorization import PASSWORD_CHANGE_REQUIRED_MESSAGE, TWO_FACTOR_OFF_MESSAGE
from app.cli import CliError, issue_two_factor_code
from app.config import settings
from app.models import AdminActivityLog, User
from main import create_app
from tests.conftest import ClientFactory, api_routes, sign_up

# Test-only sign-in values (`sign_up` registers every account with the first one).
SIGN_UP_LOGIN = "password123"
NEW_LOGIN = "a-new-login-123"


@pytest.fixture(autouse=True)
def _two_factor_off(_test_totp_key: None, monkeypatch: pytest.MonkeyPatch) -> None:
    """Runs after conftest switched 2FA on for the rest of the suite."""
    monkeypatch.setattr(settings, "admin_two_factor_enabled", False)


async def log_in(api_client: ClientFactory, email: str, login: str = SIGN_UP_LOGIN) -> AsyncClient:
    """A new browser signed in with the password only."""
    client = await api_client()
    res = await client.post("/api/v1/auth/login", json={"email": email, "password": login})
    assert res.status_code == 200, res.text
    client.headers["X-CSRF-Token"] = res.json()["csrf_token"]
    return client


async def test_admins_sign_in_with_their_password_only(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    await sign_up(api_client, "sven", role="super_admin", session=pg_session, with_two_factor=False)
    browser = await log_in(api_client, "sven@example.com")
    me = await browser.get("/api/v1/admin/me")
    assert me.status_code == 200, me.text
    assert me.json()["two_factor"] == "verified"
    assert me.json()["two_factor_enabled"] is False
    assert (await browser.get("/api/v1/admin/stats")).status_code == 200
    assert (await browser.get("/api/v1/admin/blocked-domains")).status_code == 200
    # The site's own password change needs no 2FA either.
    changed = await browser.post(
        "/api/v1/account/password",
        json={"current_password": SIGN_UP_LOGIN, "new_password": NEW_LOGIN},
    )
    assert changed.status_code == 200, changed.text


async def test_every_two_factor_endpoint_answers_404(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, _ = await sign_up(
        api_client, "sara", role="super_admin", session=pg_session, with_two_factor=False
    )
    _, ada_id = await sign_up(
        api_client, "ada", role="admin", session=pg_session, with_two_factor=False
    )
    paths = [
        route.path
        for route in api_routes()
        if route.path.startswith("/api/v1/admin/two-factor")
        or route.path.endswith("/two-factor/reset")
    ]
    # setup, setup/confirm, verify, recovery-codes and the super admin reset.
    assert len(paths) == 5
    for path in paths:
        res = await owner.post(re.sub(r"\{[^}]+\}", str(ada_id), path), json={})
        assert res.status_code == 404, (path, res.text)
        assert res.json() == {"detail": TWO_FACTOR_OFF_MESSAGE}
    ada = await pg_session.get(User, ada_id)
    assert ada is not None and ada.totp_setup_code_hash is None


async def test_a_new_admin_gets_no_setup_code_and_still_changes_the_temporary_password(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, _ = await sign_up(
        api_client, "sara", role="super_admin", session=pg_session, with_two_factor=False
    )
    created = await owner.post(
        "/api/v1/admin/super/admins", json={"name": "Nia", "email": "nia@example.com"}
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["setup_code"] is None and body["setup_code_expires_at"] is None
    stored = await pg_session.scalar(select(User).where(User.email == "nia@example.com"))
    assert stored is not None and stored.totp_setup_code_hash is None
    logged = (await pg_session.scalars(select(AdminActivityLog.action))).all()
    assert "admin.create" in logged and "admin.2fa_code_issued" not in logged

    temporary = body["temporary_password"]
    nia = await log_in(api_client, "nia@example.com", temporary)
    blocked = await nia.get("/api/v1/admin/stats")
    assert blocked.status_code == 403
    assert blocked.json()["detail"] == PASSWORD_CHANGE_REQUIRED_MESSAGE
    changed = await nia.post(
        "/api/v1/admin/password",
        json={"current_password": temporary, "new_password": NEW_LOGIN},
    )
    assert changed.status_code == 200, changed.text
    assert changed.json()["two_factor"] == "verified"
    assert (await nia.get("/api/v1/admin/stats")).status_code == 200


def test_the_api_starts_without_an_encryption_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "totp_encryption_key", "")
    create_app()
    # Switched on, the same configuration is refused at startup.
    monkeypatch.setattr(settings, "admin_two_factor_enabled", True)
    with pytest.raises(ValueError, match="TOTP_ENCRYPTION_KEY"):
        create_app()


async def test_the_owner_command_issues_no_setup_codes(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    _, ada_id = await sign_up(
        api_client, "ada", role="admin", session=pg_session, with_two_factor=False
    )
    with pytest.raises(CliError, match="switched off"):
        await issue_two_factor_code(pg_session, "ada@example.com")
    ada = await pg_session.get(User, ada_id)
    assert ada is not None and ada.totp_setup_code_hash is None
