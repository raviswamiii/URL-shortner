"""Admin two-factor authentication (Phase 10, ADR-023)."""

import base64
import re
from datetime import UTC, datetime, timedelta

import pytest
from cryptography.fernet import Fernet
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app import two_factor
from app.admin import two_factor as two_factor_routes
from app.authorization import TWO_FACTOR_REQUIRED_MESSAGE, TWO_FACTOR_SETUP_REQUIRED_MESSAGE
from app.cli import CliError, issue_two_factor_code, reset_all_two_factor, rotate_totp_key
from app.config import settings
from app.models import AdminActivityLog, TotpRecoveryCode, User
from app.routes import password_change_rate_limiter
from app.security import ACCESS_COOKIE_NAME, create_access_token
from tests.conftest import (
    TEST_TOTP_KEY,
    ClientFactory,
    api_routes,
    current_totp,
    sign_up,
)

# Test-only sign-in values (`sign_up` registers every account with the first one).
SIGN_UP_LOGIN = "password123"
WRONG_LOGIN = "not-the-right-one"
NEW_LOGIN = "a-new-login-123"
SECOND_LOGIN = "second-login-123"
THIRD_LOGIN = "third-login-123"
FOURTH_LOGIN = "fourth-login-123"

VERIFY = "/api/v1/admin/two-factor/verify"
SETUP = "/api/v1/admin/two-factor/setup"
CONFIRM = "/api/v1/admin/two-factor/setup/confirm"
RECOVERY = "/api/v1/admin/two-factor/recovery-codes"


def totp_at(key: str, step: int) -> str:
    return two_factor.hotp(base64.b32decode(key + "=" * (-len(key) % 8)), step)


def setup_body(login: str, setup_code: str) -> dict[str, str]:
    return {"password": login, "setup_code": setup_code}


def change_body(current: str, new: str) -> dict[str, str]:
    return {"current_password": current, "new_password": new}


async def log_in(api_client: ClientFactory, email: str, login: str = SIGN_UP_LOGIN) -> AsyncClient:
    """A new browser signed in with the password only."""
    client = await api_client()
    res = await client.post("/api/v1/auth/login", json={"email": email, "password": login})
    assert res.status_code == 200, res.text
    client.headers["X-CSRF-Token"] = res.json()["csrf_token"]
    return client


async def actions(session: AsyncSession, action: str) -> list[AdminActivityLog]:
    return list(
        (
            await session.scalars(
                select(AdminActivityLog)
                .where(AdminActivityLog.action == action)
                .order_by(AdminActivityLog.id)
            )
        ).all()
    )


async def stored_key(session: AsyncSession, user_id: int) -> tuple[User, str]:
    """The account and its decrypted authenticator key."""
    user = await session.get(User, user_id)
    assert user is not None and user.totp_secret is not None
    return user, two_factor.decrypt_secret(user.totp_secret)


def wrong_totp(key: str) -> str:
    """A 6-digit code that is valid for none of the nearby steps."""
    step = two_factor.time_step(datetime.now(UTC))
    valid = {totp_at(key, step + offset) for offset in range(-2, 4)}
    return next(f"{n:06d}" for n in range(1_000_000) if f"{n:06d}" not in valid)


# TOTP and the encrypted keys ----------------------------------------------------------------------


@pytest.mark.parametrize(
    ("unix_time", "expected"),
    [
        (59, "94287082"),
        (1111111109, "07081804"),
        (1111111111, "14050471"),
        (1234567890, "89005924"),
        (2000000000, "69279037"),
        (20000000000, "65353130"),
    ],
)
def test_hotp_matches_the_rfc_6238_test_vectors(unix_time: int, expected: str) -> None:
    # RFC 6238 appendix B, SHA-1 with its 20-byte ASCII seed, 8 digits.
    assert two_factor.hotp(b"12345678901234567890", unix_time // 30, 8) == expected


def test_codes_allow_one_step_of_clock_drift_and_are_never_accepted_twice() -> None:
    key = two_factor.new_secret()
    now = datetime.now(UTC)
    step = two_factor.time_step(now)

    for offset in (-1, 0, 1):
        code = totp_at(key, step + offset)
        assert two_factor.matching_step(key, code, now, None) == step + offset
    for offset in (-2, 2):
        assert two_factor.matching_step(key, totp_at(key, step + offset), now, None) is None

    code = totp_at(key, step)
    assert two_factor.matching_step(key, f"{code[:3]} {code[3:]}", now, None) == step
    # A step already used, or an older one, is refused: no replays.
    assert two_factor.matching_step(key, code, now, step) is None
    assert two_factor.matching_step(key, totp_at(key, step - 1), now, step - 1) is None
    assert two_factor.matching_step(key, totp_at(key, step + 1), now, step) == step + 1
    for bad in ("", "12345", "1234567", "abcdef", "12345a"):
        assert two_factor.matching_step(key, bad, now, None) is None


def test_otpauth_uri_names_the_issuer_and_account() -> None:
    uri = two_factor.otpauth_uri("ada@example.com", "ABCDEFGH")
    assert uri.startswith("otpauth://totp/SHRTO9%20Admin%3Aada%40example.com?")
    assert "secret=ABCDEFGH" in uri and "issuer=SHRTO9%20Admin" in uri
    assert "digits=6" in uri and "period=30" in uri and "algorithm=SHA1" in uri


def test_keys_are_encrypted_and_fail_closed_without_the_right_encryption_key(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    token = two_factor.encrypt_secret("KEYVALUE")
    assert "KEYVALUE" not in token
    assert two_factor.decrypt_secret(token) == "KEYVALUE"

    monkeypatch.setattr(settings, "totp_encryption_key", Fernet.generate_key().decode())
    with pytest.raises(two_factor.TwoFactorUnavailable):
        two_factor.decrypt_secret(token)

    monkeypatch.setattr(settings, "totp_encryption_key", "")
    with pytest.raises(two_factor.TwoFactorUnavailable):
        two_factor.encrypt_secret("KEYVALUE")
    with pytest.raises(two_factor.TwoFactorUnavailable):
        two_factor.decrypt_secret(token)


def test_old_encryption_keys_still_decrypt_until_rotation(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    token = two_factor.encrypt_secret("KEYVALUE")
    monkeypatch.setattr(settings, "totp_encryption_key", Fernet.generate_key().decode())
    monkeypatch.setattr(settings, "totp_encryption_old_keys", TEST_TOTP_KEY)
    assert two_factor.decrypt_secret(token) == "KEYVALUE"
    rotated = two_factor.reencrypt_secret(token)

    monkeypatch.setattr(settings, "totp_encryption_old_keys", "")
    assert two_factor.decrypt_secret(rotated) == "KEYVALUE"
    with pytest.raises(two_factor.TwoFactorUnavailable):
        two_factor.decrypt_secret(token)


def test_recovery_codes_are_normalized_before_matching() -> None:
    codes = two_factor.new_recovery_codes()
    assert len(codes) == two_factor.RECOVERY_CODE_COUNT == len(set(codes))
    assert all(re.fullmatch(r"[0-9a-f]{5}(-[0-9a-f]{5}){3}", code) for code in codes)
    typed = " ABCDE-12345-67890-fedcb "
    assert two_factor.normalize_recovery_code(typed) == "abcde1234567890fedcb"
    assert two_factor.normalize_recovery_code("abcde1234567890fedcb") == "abcde1234567890fedcb"
    for bad in (
        "",
        "abcde-12345",  # the old 40-bit length
        "abcde-12345-67890-fedc",
        "abcde-12345-67890-fedcb1",
        "ghijk-12345-67890-fedcb",
        "123456",
    ):
        assert two_factor.normalize_recovery_code(bad) is None


# Enrollment ---------------------------------------------------------------------------------------


async def test_a_new_admin_sets_up_two_factor_with_the_setup_code(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, _ = await sign_up(api_client, "sara", role="super_admin", session=pg_session)
    created = await owner.post(
        "/api/v1/admin/super/admins", json={"name": "Nia", "email": "nia@example.com"}
    )
    assert created.status_code == 201, created.text
    body = created.json()
    temporary, setup_code = body["temporary_password"], body["setup_code"]
    expires_at = datetime.fromisoformat(body["setup_code_expires_at"])
    assert timedelta(hours=71) < expires_at - datetime.now(UTC) <= timedelta(hours=72)
    stored = await pg_session.scalar(select(User).where(User.email == "nia@example.com"))
    assert stored is not None and stored.totp_setup_code_hash == two_factor.hash_code(setup_code)
    [issued] = await actions(pg_session, "admin.2fa_code_issued")
    assert setup_code not in str(issued.details)

    nia = await log_in(api_client, "nia@example.com", temporary)
    # The temporary password comes first, even before 2FA setup.
    early = await nia.post(SETUP, json=setup_body(temporary, setup_code))
    assert early.status_code == 403 and early.json()["detail"] == "Password change required."
    changed = await nia.post("/api/v1/admin/password", json=change_body(temporary, NEW_LOGIN))
    assert changed.status_code == 200, changed.text
    assert changed.json()["two_factor"] == "setup_required"
    blocked = await nia.get("/api/v1/admin/stats")
    assert blocked.status_code == 403
    assert blocked.json()["detail"] == TWO_FACTOR_SETUP_REQUIRED_MESSAGE

    started = await nia.post(SETUP, json=setup_body(NEW_LOGIN, setup_code))
    assert started.status_code == 200, started.text
    key = started.json()["secret"]
    assert started.json()["otpauth_uri"].startswith("otpauth://totp/")
    await pg_session.refresh(stored)
    assert stored.totp_secret is not None and key not in stored.totp_secret
    assert stored.totp_enabled_at is None  # still pending

    wrong = await nia.post(CONFIRM, json={"setup_code": setup_code, "code": wrong_totp(key)})
    assert wrong.status_code == 400
    old_cookie = nia.cookies.get(ACCESS_COOKIE_NAME)
    confirmed = await nia.post(CONFIRM, json={"setup_code": setup_code, "code": current_totp(key)})
    assert confirmed.status_code == 200, confirmed.text
    codes = confirmed.json()["recovery_codes"]
    assert len(codes) == 10
    assert nia.cookies.get(ACCESS_COOKIE_NAME) != old_cookie

    me = await nia.get("/api/v1/admin/me")
    assert me.json()["two_factor"] == "verified"
    assert (await nia.get("/api/v1/admin/stats")).status_code == 200
    await pg_session.refresh(stored)
    assert stored.totp_enabled_at is not None
    assert stored.totp_setup_code_hash is None and stored.totp_setup_code_expires_at is None
    stored_hashes = set(
        (
            await pg_session.scalars(
                select(TotpRecoveryCode.code_hash).where(TotpRecoveryCode.user_id == stored.id)
            )
        ).all()
    )
    assert stored_hashes == {two_factor.hash_code(code.replace("-", "")) for code in codes}
    assert len(await actions(pg_session, "admin.2fa_enabled")) == 1

    # The setup code is used up; setting up again is refused while 2FA is on.
    again = await nia.post(SETUP, json=setup_body(NEW_LOGIN, setup_code))
    assert again.status_code == 409


async def test_the_password_alone_cannot_enroll_an_authenticator(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    """Someone who knows an admin's password, but not the setup code, gets no key."""
    attacker, ada_id = await sign_up(
        api_client, "ada", role="admin", session=pg_session, with_two_factor=False
    )
    ada = await pg_session.get(User, ada_id)
    assert ada is not None
    real_code = two_factor.issue_setup_code(ada, datetime.now(UTC)).code
    await pg_session.commit()

    for setup_code in ("", "guess", "x" * 22, real_code + "x"):
        res = await attacker.post(SETUP, json=setup_body(SIGN_UP_LOGIN, setup_code))
        assert res.status_code in {400, 422}, (setup_code, res.text)
        assert "secret" not in res.text
    # The right setup code with a wrong password fails the same way.
    res = await attacker.post(SETUP, json=setup_body(WRONG_LOGIN, real_code))
    assert res.status_code == 400
    assert res.json()["detail"] == two_factor_routes.WRONG_SETUP_MESSAGE
    # Wrong guesses are limited too: this session has used 4 of its 5.
    attacker = await log_in(api_client, "ada@example.com")

    # Another account's setup code doesn't work.
    _, bo_id = await sign_up(
        api_client, "bo", role="admin", session=pg_session, with_two_factor=False
    )
    bo = await pg_session.get(User, bo_id)
    assert bo is not None
    bo_code = two_factor.issue_setup_code(bo, datetime.now(UTC)).code
    await pg_session.commit()
    res = await attacker.post(SETUP, json=setup_body(SIGN_UP_LOGIN, bo_code))
    assert res.status_code == 400

    # An expired setup code is refused.
    ada.totp_setup_code_expires_at = datetime.now(UTC) - timedelta(seconds=1)
    await pg_session.commit()
    res = await attacker.post(SETUP, json=setup_body(SIGN_UP_LOGIN, real_code))
    assert res.status_code == 400
    await pg_session.refresh(ada)
    assert ada.totp_secret is None and ada.totp_enabled_at is None

    # Confirming needs the setup code too, so a pending key can't be finished without it.
    ada.totp_setup_code_expires_at = datetime.now(UTC) + timedelta(hours=1)
    await pg_session.commit()
    started = await attacker.post(SETUP, json=setup_body(SIGN_UP_LOGIN, real_code))
    assert started.status_code == 200
    key = started.json()["secret"]
    res = await attacker.post(CONFIRM, json={"setup_code": "guess", "code": current_totp(key)})
    assert res.status_code == 400
    await pg_session.refresh(ada)
    assert ada.totp_enabled_at is None


# Signing in with 2FA ------------------------------------------------------------------------------


async def test_a_password_only_session_needs_a_code_and_codes_work_once(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    first, ada_id = await sign_up(api_client, "ada", role="admin", session=pg_session)
    ada, key = await stored_key(pg_session, ada_id)
    assert (await first.get("/api/v1/admin/stats")).status_code == 200
    used_step = ada.totp_last_step
    assert used_step is not None

    browser = await log_in(api_client, "ada@example.com")
    me = await browser.get("/api/v1/admin/me")
    assert me.status_code == 200 and me.json()["two_factor"] == "code_required"
    blocked = await browser.get("/api/v1/admin/stats")
    assert blocked.status_code == 403
    assert blocked.json()["detail"] == TWO_FACTOR_REQUIRED_MESSAGE
    password_only = browser.cookies.get(ACCESS_COOKIE_NAME)
    assert password_only

    # The code the first browser used can't be used again.
    replay = await browser.post(VERIFY, json={"code": totp_at(key, used_step)})
    assert replay.status_code == 400
    assert replay.json()["detail"] == two_factor_routes.WRONG_CODE_MESSAGE
    ok = await browser.post(VERIFY, json={"code": totp_at(key, used_step + 1)})
    assert ok.status_code == 200, ok.text
    assert ok.json()["two_factor"] == "verified"
    assert (await browser.get("/api/v1/admin/stats")).status_code == 200

    # The password-only session it replaced was ended, so a stolen copy of it is useless.
    stolen = await api_client()
    stolen.cookies.set(ACCESS_COOKIE_NAME, password_only)
    assert (await stolen.get("/api/v1/admin/me")).status_code == 401


async def test_a_forged_or_stale_2fa_stamp_gives_no_admin_access(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    _, ada_id = await sign_up(api_client, "ada", role="admin", session=pg_session)
    ada = await pg_session.get(User, ada_id)
    assert ada is not None and ada.totp_enabled_at is not None

    for stamp in ("", "verified", "2020-01-01T00:00:00+00:00", "x" * 200):
        client = await api_client()
        client.cookies.set(ACCESS_COOKIE_NAME, create_access_token(ada, mfa=stamp))
        res = await client.get("/api/v1/admin/stats")
        assert res.status_code == 403, stamp
        assert res.json()["detail"] == TWO_FACTOR_REQUIRED_MESSAGE
    client = await api_client()
    stamp = two_factor.mfa_stamp(ada.totp_enabled_at)
    client.cookies.set(ACCESS_COOKIE_NAME, create_access_token(ada, mfa=stamp))
    assert (await client.get("/api/v1/admin/stats")).status_code == 200


async def test_recovery_codes_work_once_and_can_be_replaced(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    ada_client, _ = await sign_up(api_client, "ada", role="admin", session=pg_session)
    wrong = await ada_client.post(RECOVERY, json={"password": WRONG_LOGIN})
    assert wrong.status_code == 400
    res = await ada_client.post(RECOVERY, json={"password": SIGN_UP_LOGIN})
    assert res.status_code == 200, res.text
    codes = res.json()["recovery_codes"]
    assert len(await actions(pg_session, "admin.2fa_recovery_codes_regenerated")) == 1

    browser = await log_in(api_client, "ada@example.com")
    used = await browser.post(VERIFY, json={"code": f"  {codes[0].upper()} "})
    assert used.status_code == 200, used.text
    assert (await browser.get("/api/v1/admin/stats")).status_code == 200
    [entry] = await actions(pg_session, "admin.2fa_recovery_code_used")
    assert entry.details == {"remaining": 9}

    again = await log_in(api_client, "ada@example.com")
    reused = await again.post(VERIFY, json={"code": codes[0]})
    assert reused.status_code == 400

    # Replacing them makes every earlier code stop working.
    replaced = await ada_client.post(RECOVERY, json={"password": SIGN_UP_LOGIN})
    assert replaced.status_code == 200
    old = await again.post(VERIFY, json={"code": codes[1]})
    assert old.status_code == 400
    new = await again.post(VERIFY, json={"code": replaced.json()["recovery_codes"][0]})
    assert new.status_code == 200


async def test_wrong_codes_are_limited_per_session_and_per_account(
    api_client: ClientFactory, pg_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    _, ada_id = await sign_up(api_client, "ada", role="admin", session=pg_session)
    ada, key = await stored_key(pg_session, ada_id)
    assert ada.totp_last_step is not None
    next_code = totp_at(key, ada.totp_last_step + 1)
    wrong_code = wrong_totp(key)

    browser = await log_in(api_client, "ada@example.com")
    for _ in range(5):
        res = await browser.post(VERIFY, json={"code": wrong_code})
        assert res.status_code == 400
    limited = await browser.post(VERIFY, json={"code": next_code})
    assert limited.status_code == 429
    assert int(limited.headers["Retry-After"]) >= 1

    # A new session isn't held back by the old one's failures (the account limit is 20).
    fresh = await log_in(api_client, "ada@example.com")
    ok = await fresh.post(VERIFY, json={"code": next_code})
    assert ok.status_code == 200, ok.text

    # Across sessions, the account limit applies.
    monkeypatch.setattr(two_factor_routes.account_failure_limiter, "max_requests", 6)
    other = await log_in(api_client, "ada@example.com")
    res = await other.post(VERIFY, json={"code": wrong_code})
    assert res.status_code == 400
    res = await other.post(VERIFY, json={"code": wrong_code})
    assert res.status_code == 429


async def test_two_factor_fails_closed_without_the_encryption_key(
    api_client: ClientFactory, pg_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    _, ada_id = await sign_up(api_client, "ada", role="admin", session=pg_session)
    ada, key = await stored_key(pg_session, ada_id)
    assert ada.totp_last_step is not None
    code = totp_at(key, ada.totp_last_step + 1)
    browser = await log_in(api_client, "ada@example.com")

    monkeypatch.setattr(settings, "totp_encryption_key", "")
    res = await browser.post(VERIFY, json={"code": code})
    assert res.status_code == 503
    assert "KEY" not in res.text
    monkeypatch.setattr(settings, "totp_encryption_key", Fernet.generate_key().decode())
    res = await browser.post(VERIFY, json={"code": code})
    assert res.status_code == 503
    assert (await browser.get("/api/v1/admin/stats")).status_code == 403


async def test_a_password_change_keeps_the_2fa_check(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    ada, _ = await sign_up(api_client, "ada", role="admin", session=pg_session)
    res = await ada.post("/api/v1/admin/password", json=change_body(SIGN_UP_LOGIN, SECOND_LOGIN))
    assert res.status_code == 200 and res.json()["two_factor"] == "verified"
    assert (await ada.get("/api/v1/admin/stats")).status_code == 200
    # The same through the site's own settings page (the cookie is shared with the panel).
    res = await ada.post("/api/v1/account/password", json=change_body(SECOND_LOGIN, THIRD_LOGIN))
    assert res.status_code == 200, res.text
    assert (await ada.get("/api/v1/admin/stats")).status_code == 200

    # Without 2FA, an admin who doesn't have to change their password can't use that endpoint.
    browser = await log_in(api_client, "ada@example.com", THIRD_LOGIN)
    res = await browser.post("/api/v1/admin/password", json=change_body(THIRD_LOGIN, FOURTH_LOGIN))
    assert res.status_code == 403 and res.json()["detail"] == TWO_FACTOR_REQUIRED_MESSAGE
    # Nor the site's own password change: the password alone can't change an admin's password.
    res = await browser.post(
        "/api/v1/account/password", json=change_body(THIRD_LOGIN, FOURTH_LOGIN)
    )
    assert res.status_code == 403 and res.json()["detail"] == TWO_FACTOR_REQUIRED_MESSAGE
    # Customer accounts are unaffected.
    uma, _ = await sign_up(api_client, "uma")
    res = await uma.post("/api/v1/account/password", json=change_body(SIGN_UP_LOGIN, SECOND_LOGIN))
    assert res.status_code == 200, res.text


async def test_admin_password_changes_are_rate_limited(
    api_client: ClientFactory, pg_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    ada, _ = await sign_up(api_client, "ada", role="admin", session=pg_session)
    monkeypatch.setattr(password_change_rate_limiter, "max_requests", 2)
    for _ in range(2):
        res = await ada.post("/api/v1/admin/password", json=change_body(WRONG_LOGIN, NEW_LOGIN))
        assert res.status_code == 400
    limited = await ada.post("/api/v1/admin/password", json=change_body(SIGN_UP_LOGIN, NEW_LOGIN))
    assert limited.status_code == 429 and "Retry-After" in limited.headers
    # One budget per account, shared with the site's own password change.
    shared = await ada.post("/api/v1/account/password", json=change_body(SIGN_UP_LOGIN, NEW_LOGIN))
    assert shared.status_code == 429


# Every admin endpoint -----------------------------------------------------------------------------


async def test_every_admin_endpoint_refuses_a_session_without_2fa(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    """Deny by default: only these admin endpoints answer a password-only session."""
    await sign_up(api_client, "sven", role="super_admin", session=pg_session)
    browser = await log_in(api_client, "sven@example.com")
    allowed = {
        ("GET", "/api/v1/admin/me"),
        ("POST", SETUP),
        ("POST", CONFIRM),
        ("POST", VERIFY),
    }
    checked = 0
    seen_allowed = set()
    for route in api_routes():
        if not route.path.startswith("/api/v1/admin"):
            continue
        path = re.sub(r"\{[^}]+\}", "1", route.path)
        for method in route.methods or ():
            if (method, route.path) in allowed:
                seen_allowed.add((method, route.path))
                continue
            res = await browser.request(method, path, json={})
            assert res.status_code == 403, (method, route.path, res.text)
            assert res.json() == {"detail": TWO_FACTOR_REQUIRED_MESSAGE}, (method, route.path)
            checked += 1
    assert seen_allowed == allowed
    # 29 routes on 2026-12-19; the floor only proves the walk found them.
    assert checked >= 25

    # Before setup, the same checks answer "setup required".
    await sign_up(api_client, "nell", role="admin", session=pg_session, with_two_factor=False)
    nell = await log_in(api_client, "nell@example.com")
    res = await nell.get("/api/v1/admin/blocked-domains")
    assert res.status_code == 403
    assert res.json() == {"detail": TWO_FACTOR_SETUP_REQUIRED_MESSAGE}


# Resets -------------------------------------------------------------------------------------------


async def test_a_super_admin_reset_ends_admin_access_and_issues_a_new_setup_code(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, owner_id = await sign_up(api_client, "sara", role="super_admin", session=pg_session)
    ada, ada_id = await sign_up(api_client, "ada", role="admin", session=pg_session)
    _, other_owner_id = await sign_up(api_client, "olaf", role="super_admin", session=pg_session)
    _, user_id = await sign_up(api_client, "uma")
    assert (await ada.get("/api/v1/admin/stats")).status_code == 200
    made = await ada.post(RECOVERY, json={"password": SIGN_UP_LOGIN})
    assert made.status_code == 200, made.text

    res = await owner.post(f"/api/v1/admin/super/users/{ada_id}/two-factor/reset")
    assert res.status_code == 200, res.text
    setup_code = res.json()["setup_code"]
    lost = await ada.get("/api/v1/admin/stats")
    assert lost.status_code == 403 and lost.json()["detail"] == TWO_FACTOR_SETUP_REQUIRED_MESSAGE
    # The old recovery codes are deleted at once, not only replaced at the next setup.
    remaining = await pg_session.scalar(
        select(func.count()).select_from(TotpRecoveryCode).where(TotpRecoveryCode.user_id == ada_id)
    )
    assert remaining == 0
    [entry] = await actions(pg_session, "admin.2fa_reset")
    assert entry.details == {"was_enabled": True} and setup_code not in str(entry.details)

    started = await ada.post(SETUP, json=setup_body(SIGN_UP_LOGIN, setup_code))
    assert started.status_code == 200, started.text
    key = started.json()["secret"]
    confirmed = await ada.post(CONFIRM, json={"setup_code": setup_code, "code": current_totp(key)})
    assert confirmed.status_code == 200, confirmed.text
    assert (await ada.get("/api/v1/admin/stats")).status_code == 200

    for target, expected in ((owner_id, 403), (other_owner_id, 403), (user_id, 409), (999999, 404)):
        res = await owner.post(f"/api/v1/admin/super/users/{target}/two-factor/reset")
        assert res.status_code == expected, (target, res.text)
    # Admins can't reset anyone.
    res = await ada.post(f"/api/v1/admin/super/users/{ada_id}/two-factor/reset")
    assert res.status_code == 403


async def test_owner_commands_issue_codes_reset_everyone_and_rotate_the_key(
    api_client: ClientFactory, pg_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    sara_client, sara_id = await sign_up(api_client, "sara", role="super_admin", session=pg_session)
    _, ada_id = await sign_up(api_client, "ada", role="admin", session=pg_session)
    await sign_up(api_client, "uma")

    with pytest.raises(CliError):
        await issue_two_factor_code(pg_session, "uma@example.com")

    # A super admin who lost their authenticator gets back in with the server command.
    output = await issue_two_factor_code(pg_session, "sara@example.com")
    setup_code = output.splitlines()[1]
    assert (await sara_client.get("/api/v1/admin/stats")).status_code == 403
    started = await sara_client.post(SETUP, json=setup_body(SIGN_UP_LOGIN, setup_code))
    assert started.status_code == 200, started.text
    key = started.json()["secret"]
    confirmed = await sara_client.post(
        CONFIRM, json={"setup_code": setup_code, "code": current_totp(key)}
    )
    assert confirmed.status_code == 200, confirmed.text
    [issued] = await actions(pg_session, "admin.2fa_code_issued")
    assert issued.admin_id is None and setup_code not in str(issued.details)

    # Rotation: afterwards everything is readable with the new key alone; nothing changes when
    # a stored key can't be read.
    monkeypatch.setattr(settings, "totp_encryption_key", Fernet.generate_key().decode())
    monkeypatch.setattr(settings, "totp_encryption_old_keys", TEST_TOTP_KEY)
    message = await rotate_totp_key(pg_session)
    assert message.startswith("Re-encrypted 2 2FA secrets")
    monkeypatch.setattr(settings, "totp_encryption_old_keys", "")
    for user_id in (sara_id, ada_id):
        await stored_key(pg_session, user_id)
    monkeypatch.setattr(settings, "totp_encryption_key", Fernet.generate_key().decode())
    with pytest.raises(CliError):
        await rotate_totp_key(pg_session)

    # After a lost key: 2FA off everywhere, and no codes handed out.
    message = await reset_all_two_factor(pg_session)
    assert message.startswith("2FA is off for 2 admin accounts")
    for user_id in (sara_id, ada_id):
        user = await pg_session.get(User, user_id)
        assert user is not None
        await pg_session.refresh(user)
        assert user.totp_secret is None and user.totp_enabled_at is None
        assert user.totp_setup_code_hash is None
