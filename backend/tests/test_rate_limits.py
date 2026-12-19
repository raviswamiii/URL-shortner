"""Rate limits counted in PostgreSQL (ADR-023): shared counts, fixed windows, login limits,
the known-device cookie, link limits and the `clear-login-limits` command."""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi import HTTPException
from httpx import AsyncClient, Response
from sqlalchemy import func, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.requests import Request

from app import rate_limit
from app.cli import clear_login_limits
from app.config import settings
from app.models import AdminActivityLog, RateLimitCount
from app.rate_limit import PostgresRateLimitCounter, RateLimit
from app.routes import (
    account_links_rate_limiter,
    anon_daily_rate_limiter,
    anon_rate_limiter,
    login_account_ip_rate_limiter,
    login_account_rate_limiter,
)
from app.security import DEVICE_COOKIE_NAME, is_known_device
from tests.conftest import ClientFactory, sign_up

SIGN_UP_PHRASE = "password123"
WRONG_PHRASE = "not-the-password"
# Early in a 15-minute window, so a test never straddles a window boundary by accident.
START = datetime(2026, 12, 18, 10, 1, tzinfo=UTC)


@pytest.fixture
def clock(monkeypatch: pytest.MonkeyPatch) -> list[datetime]:
    """The limiter's clock, fixed at START; tests move it by replacing clock[0]."""
    now = [START]
    monkeypatch.setattr(rate_limit, "_now", lambda: now[0])
    return now


@pytest.fixture
def behind_proxy(monkeypatch: pytest.MonkeyPatch) -> None:
    """The test client (127.0.0.1) acts as a trusted proxy, so X-Forwarded-For picks the IP."""
    monkeypatch.setattr(settings, "trusted_proxy_ips", "127.0.0.1")


async def log_in(
    client: AsyncClient, email: str, phrase: str, ip: str = "198.51.100.1"
) -> Response:
    return await client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": phrase},
        headers={"X-Forwarded-For": ip},
    )


# The limiter itself


async def test_counts_are_shared_and_start_again_in_the_next_window(
    pg_session: AsyncSession, clock: list[datetime]
) -> None:
    limit = RateLimit("test-limit", 2, 60)
    # Two counters on one database stand in for two workers.
    first, second = PostgresRateLimitCounter(pg_session), PostgresRateLimitCounter(pg_session)

    assert (await limit.hit(first, "k")).remaining == 1
    assert (await limit.hit(second, "k")).remaining == 0
    refused = await limit.hit(first, "k")
    assert refused.retry_after == 60  # START is 10:01:00, the window ends at 10:02:00
    assert (await limit.hit(first, "other")).allowed

    clock[0] = START + timedelta(seconds=60)
    assert (await limit.hit(second, "k")).allowed


async def test_counter_names_hold_no_ip_or_email(pg_session: AsyncSession) -> None:
    limit = RateLimit("test-privacy", 5, 60)
    await limit.hit(PostgresRateLimitCounter(pg_session), "dana@example.com", "203.0.113.9")
    bucket = await pg_session.scalar(
        select(RateLimitCount.bucket).where(RateLimitCount.bucket.startswith("test-privacy:"))
    )
    assert bucket is not None
    assert "dana" not in bucket and "203.0.113" not in bucket


async def test_ended_windows_are_deleted_during_requests(
    pg_session: AsyncSession, clock: list[datetime], monkeypatch: pytest.MonkeyPatch
) -> None:
    limit = RateLimit("test-cleanup", 5, 60)
    counter = PostgresRateLimitCounter(pg_session)
    await limit.hit(counter, "old")
    monkeypatch.setattr(rate_limit, "CLEANUP_EVERY", 1)
    clock[0] = START + timedelta(minutes=5)
    await limit.hit(counter, "new")

    buckets = (
        await pg_session.scalars(
            select(RateLimitCount.bucket).where(RateLimitCount.bucket.startswith("test-cleanup:"))
        )
    ).all()
    assert buckets == [limit.bucket("new")]


async def test_a_database_failure_answers_503_instead_of_skipping_the_limit() -> None:
    class BrokenSession:
        rolled_back = False

        async def execute(self, *args: object, **kwargs: object) -> None:
            raise OperationalError("upsert", {}, ConnectionError("down"))

        async def rollback(self) -> None:
            self.rolled_back = True

    session = BrokenSession()
    counter = PostgresRateLimitCounter(session)  # type: ignore[arg-type]
    with pytest.raises(HTTPException) as caught:
        await RateLimit("test-broken", 5, 60).hit(counter, "k")
    assert caught.value.status_code == 503
    assert session.rolled_back


async def test_each_count_is_committed_at_once(monkeypatch: pytest.MonkeyPatch) -> None:
    """A later error in the request rolls its session back; the count must survive that."""
    monkeypatch.setattr(rate_limit, "CLEANUP_EVERY", 10**9)

    class RecordingSession:
        def __init__(self) -> None:
            self.calls: list[str] = []

        async def execute(self, *args: object, **kwargs: object) -> object:
            self.calls.append("execute")

            class Result:
                def scalar_one(self) -> int:
                    return 1

            return Result()

        async def commit(self) -> None:
            self.calls.append("commit")

    session = RecordingSession()
    counter = PostgresRateLimitCounter(session)  # type: ignore[arg-type]
    await RateLimit("test-commit", 5, 60).record(counter, "k")
    assert session.calls == ["execute", "commit"]


def test_a_window_longer_than_a_day_is_refused() -> None:
    with pytest.raises(ValueError):
        RateLimit("test-too-long", 5, 24 * 60 * 60 + 1)


# Logins


async def test_failed_logins_are_limited_per_account_and_ip(
    api_client: ClientFactory,
    behind_proxy: None,
    clock: list[datetime],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(login_account_ip_rate_limiter, "max_requests", 2)
    await sign_up(api_client, "dana")
    attacker = await api_client()

    assert (await log_in(attacker, "dana@example.com", WRONG_PHRASE)).status_code == 401
    assert (await log_in(attacker, "dana@example.com", WRONG_PHRASE)).status_code == 401
    refused = await log_in(attacker, "dana@example.com", SIGN_UP_PHRASE)
    assert refused.status_code == 429
    assert refused.headers["Retry-After"] == str(14 * 60)  # until 10:15

    # Only that address is held back for that account.
    other_ip = await log_in(attacker, "dana@example.com", SIGN_UP_PHRASE, ip="198.51.100.2")
    assert other_ip.status_code == 200
    # Unknown emails are limited exactly like real ones.
    for _ in range(2):
        assert (await log_in(attacker, "nobody@example.com", WRONG_PHRASE)).status_code == 401
    assert (await log_in(attacker, "nobody@example.com", WRONG_PHRASE)).status_code == 429

    # Never permanent: the next window starts from zero.
    clock[0] = START + timedelta(minutes=15)
    assert (await log_in(attacker, "dana@example.com", SIGN_UP_PHRASE)).status_code == 200


async def test_successful_logins_do_not_count(
    api_client: ClientFactory, behind_proxy: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(login_account_ip_rate_limiter, "max_requests", 1)
    monkeypatch.setattr(login_account_rate_limiter, "max_requests", 1)
    await sign_up(api_client, "dana")
    browser = await api_client()
    for _ in range(3):
        assert (await log_in(browser, "dana@example.com", SIGN_UP_PHRASE)).status_code == 200


async def test_a_known_browser_skips_the_account_wide_limit(
    api_client: ClientFactory,
    behind_proxy: None,
    clock: list[datetime],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(login_account_rate_limiter, "max_requests", 3)
    owner, _ = await sign_up(api_client, "dana")
    assert DEVICE_COOKIE_NAME in owner.cookies

    # An attack from many addresses fills the account-wide limit.
    attacker = await api_client()
    for index in range(3):
        res = await log_in(attacker, "dana@example.com", WRONG_PHRASE, ip=f"203.0.113.{index}")
        assert res.status_code == 401
    held = await log_in(attacker, "dana@example.com", WRONG_PHRASE, ip="203.0.113.50")
    assert held.status_code == 429

    # A new browser is held back too, even with the right password (the leftover risk that
    # `clear-login-limits` fixes)...
    new_browser = await api_client()
    assert (await log_in(new_browser, "dana@example.com", SIGN_UP_PHRASE)).status_code == 429
    # ...but the owner's browser, which signed in before, still gets in.
    assert (await log_in(owner, "dana@example.com", SIGN_UP_PHRASE)).status_code == 200

    # A device cookie for another account does not help.
    other, _ = await sign_up(api_client, "eve")
    assert (await log_in(other, "dana@example.com", SIGN_UP_PHRASE)).status_code == 429


async def test_clear_login_limits_lets_the_owner_in_again(
    api_client: ClientFactory,
    pg_session: AsyncSession,
    behind_proxy: None,
    clock: list[datetime],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(login_account_rate_limiter, "max_requests", 1)
    monkeypatch.setattr(login_account_ip_rate_limiter, "max_requests", 1)
    await sign_up(api_client, "dana")
    await sign_up(api_client, "eve")
    attacker = await api_client()
    for email in ("dana@example.com", "eve@example.com"):
        assert (await log_in(attacker, email, WRONG_PHRASE)).status_code == 401
    new_browser = await api_client()
    assert (await log_in(new_browser, "dana@example.com", SIGN_UP_PHRASE)).status_code == 429

    message = await clear_login_limits(pg_session, "DANA@example.com")
    assert "dana@example.com" in message

    assert (await log_in(new_browser, "dana@example.com", SIGN_UP_PHRASE)).status_code == 200
    # Only that account's counts were cleared.
    assert (await log_in(new_browser, "eve@example.com", SIGN_UP_PHRASE)).status_code == 429
    logged = await pg_session.scalar(
        select(func.count())
        .select_from(AdminActivityLog)
        .where(AdminActivityLog.action == "login_limits.clear")
    )
    assert logged == 1


def _request_with_cookie(value: str) -> Request:
    cookie = f"{DEVICE_COOKIE_NAME}={value}".encode()
    return Request({"type": "http", "headers": [(b"cookie", cookie)]})


async def test_a_device_cookie_must_be_signed_for_that_account_and_recent(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    owner, user_id = await sign_up(api_client, "dana")
    value = owner.cookies[DEVICE_COOKIE_NAME]
    _, issued_at, signature = value.split(".")

    assert is_known_device(_request_with_cookie(value), user_id)
    assert not is_known_device(_request_with_cookie(value), user_id + 1)
    forged = f"{user_id + 1}.{issued_at}.{signature}"
    assert not is_known_device(_request_with_cookie(forged), user_id + 1)
    tampered = f"{user_id}.{issued_at}.{'0' * 64}"
    assert not is_known_device(_request_with_cookie(tampered), user_id)
    for junk in ("", "abc", f"{user_id}..", f"{user_id}.{issued_at}", "١.٢.x"):
        assert not is_known_device(_request_with_cookie(junk), user_id)

    later = datetime.fromtimestamp(int(issued_at), UTC) + timedelta(days=91)

    class Later(datetime):
        @classmethod
        def now(cls, tz=None):  # type: ignore[no-untyped-def,override]
            return later

    monkeypatch.setattr("app.security.datetime", Later)
    assert not is_known_device(_request_with_cookie(value), user_id)


# Links


async def test_links_are_limited_per_account_for_sessions_and_keys(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(account_links_rate_limiter, "max_requests", 2)
    owner, _ = await sign_up(api_client, "dana")
    key = await owner.post(
        "/api/v1/api-keys",
        json={"name": "Script", "access": "full", "password": SIGN_UP_PHRASE},
    )
    program = await api_client()
    del program.headers["Origin"]
    program.headers["Authorization"] = f"Bearer {key.json()['secret']}"

    assert (await owner.post("/api/v1/links", json={"url": "https://example.com/1"})).is_success
    assert (await program.post("/api/v1/links", json={"url": "https://example.com/2"})).is_success
    refused = await program.post("/api/v1/links", json={"url": "https://example.com/3"})
    assert refused.status_code == 429
    assert "Retry-After" in refused.headers
    from_site = await owner.post("/api/v1/links", json={"url": "https://example.com/4"})
    assert from_site.status_code == 429


async def test_anonymous_links_are_limited_per_day(
    api_client: ClientFactory, clock: list[datetime], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(anon_rate_limiter, "max_requests", 100)
    monkeypatch.setattr(anon_daily_rate_limiter, "max_requests", 2)
    visitor = await api_client()
    for index in range(2):
        res = await visitor.post("/api/v1/links", json={"url": f"https://example.com/{index}"})
        assert res.status_code == 201

    refused = await visitor.post("/api/v1/links", json={"url": "https://example.com/x"})
    assert refused.status_code == 429
    # START is 10:01 UTC; the daily window ends at midnight UTC.
    assert refused.headers["Retry-After"] == str(14 * 60 * 60 - 60)

    clock[0] = START + timedelta(days=1)
    res = await visitor.post("/api/v1/links", json={"url": "https://example.com/y"})
    assert res.status_code == 201
